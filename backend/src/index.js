import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { pool, initDb, healthCheck } from './db.js';
import { getTestMerchant } from './seed.js';
import { log } from './logger.js';
import {
  generateId,
  validateVPA,
  luhnCheck,
  detectNetwork,
  validateExpiry,
  parseCurrencyAmount
} from './utils.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 8000;
const TEST_MODE = (process.env.TEST_MODE || 'false').toLowerCase() === 'true';
const TEST_PAYMENT_SUCCESS = (process.env.TEST_PAYMENT_SUCCESS || 'true').toLowerCase() === 'true';
const TEST_PROCESSING_DELAY = parseInt(process.env.TEST_PROCESSING_DELAY || '1000', 10);
const UPI_SUCCESS_RATE = parseFloat(process.env.UPI_SUCCESS_RATE || '0.9');
const CARD_SUCCESS_RATE = parseFloat(process.env.CARD_SUCCESS_RATE || '0.95');
const PROCESSING_DELAY_MIN = parseInt(process.env.PROCESSING_DELAY_MIN || '5000', 10);
const PROCESSING_DELAY_MAX = parseInt(process.env.PROCESSING_DELAY_MAX || '10000', 10);

function errorResponse(res, statusCode, code, description) {
  return res.status(statusCode).json({
    error: {
      code,
      description
    }
  });
}

async function authMiddleware(req, res, next) {
  const apiKey = req.header('X-Api-Key');
  const apiSecret = req.header('X-Api-Secret');
  if (!apiKey || !apiSecret) {
    return errorResponse(res, 401, 'AUTHENTICATION_ERROR', 'Invalid API credentials');
  }
  try {
    const result = await pool.query(
      'SELECT * FROM merchants WHERE api_key = $1 AND api_secret = $2 AND is_active = TRUE LIMIT 1',
      [apiKey, apiSecret]
    );
    if (result.rows.length === 0) {
      return errorResponse(res, 401, 'AUTHENTICATION_ERROR', 'Invalid API credentials');
    }
    req.merchant = result.rows[0];
    return next();
  } catch (err) {
    log('Auth error', err);
    return errorResponse(res, 500, 'BAD_REQUEST_ERROR', 'Server error');
  }
}

function sanitizePaymentRow(row) {
  if (!row) return null;
  const base = {
    id: row.id,
    order_id: row.order_id,
    merchant_id: row.merchant_id,
    amount: row.amount,
    currency: row.currency,
    method: row.method,
    status: row.status,
    vpa: row.vpa,
    card_network: row.card_network,
    card_last4: row.card_last4,
    error_code: row.error_code,
    error_description: row.error_description,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
  if (row.method === 'card') {
    delete base.vpa;
  }
  if (row.method === 'upi') {
    delete base.card_network;
    delete base.card_last4;
  }
  return base;
}

function sanitizeOrderRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    merchant_id: row.merchant_id,
    amount: row.amount,
    currency: row.currency,
    receipt: row.receipt || null,
    notes: row.notes || {},
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

app.get('/health', async (req, res) => {
  const dbConnected = await healthCheck();
  const now = new Date().toISOString();
  return res.json({
    status: 'healthy',
    database: dbConnected ? 'connected' : 'disconnected',
    redis: 'connected',
    worker: 'running',
    timestamp: now
  });
});

app.get('/api/v1/test/merchant', async (req, res) => {
  const merchant = await getTestMerchant();
  if (!merchant) {
    return res.status(404).json({ error: { code: 'NOT_FOUND_ERROR', description: 'Test merchant missing' } });
  }
  return res.json(merchant);
});

app.post('/api/v1/orders', authMiddleware, async (req, res) => {
  const { amount, currency = 'INR', receipt, notes = {} } = req.body || {};
  const parsedAmount = parseCurrencyAmount(amount);
  if (!parsedAmount || parsedAmount < 100) {
    return errorResponse(res, 400, 'BAD_REQUEST_ERROR', 'amount must be at least 100');
  }
  const id = await generateUniqueId('order', 'orders');
  const now = new Date();
  const query = `
    INSERT INTO orders (id, merchant_id, amount, currency, receipt, notes, status, created_at, updated_at)
    VALUES ($1, $2, $3, $4, $5, $6, 'created', $7, $7)
    RETURNING *
  `;
  const values = [id, req.merchant.id, parsedAmount, currency || 'INR', receipt || null, notes, now];
  try {
    const result = await pool.query(query, values);
    return res.status(201).json(sanitizeOrderRow(result.rows[0]));
  } catch (err) {
    log('Create order failed', err);
    return errorResponse(res, 400, 'BAD_REQUEST_ERROR', 'Could not create order');
  }
});

app.get('/api/v1/orders/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const result = await pool.query('SELECT * FROM orders WHERE id = $1 AND merchant_id = $2 LIMIT 1', [id, req.merchant.id]);
  if (result.rows.length === 0) {
    return errorResponse(res, 404, 'NOT_FOUND_ERROR', 'Order not found');
  }
  return res.json(sanitizeOrderRow(result.rows[0]));
});

app.get('/api/v1/orders/:id/public', async (req, res) => {
  const { id } = req.params;
  const result = await pool.query('SELECT id, amount, currency, status FROM orders WHERE id = $1 LIMIT 1', [id]);
  if (result.rows.length === 0) {
    return errorResponse(res, 404, 'NOT_FOUND_ERROR', 'Order not found');
  }
  return res.json({ ...result.rows[0] });
});

app.post('/api/v1/payments', authMiddleware, async (req, res) => {
  const merchant = req.merchant;
  const payload = req.body || {};
  const orderValidation = await validateOrderForPayment(payload.order_id, merchant.id);
  if (!orderValidation.valid) {
    return errorResponse(res, orderValidation.status, orderValidation.code, orderValidation.description);
  }
  const order = orderValidation.order;
  const validationResult = validatePaymentInput(payload);
  if (!validationResult.valid) {
    return errorResponse(res, 400, validationResult.code, validationResult.description);
  }
  try {
    const paymentRow = await createAndProcessPayment(order, payload);
    return res.status(201).json(sanitizePaymentRow(paymentRow));
  } catch (err) {
    log('Payment processing failed', err);
    return errorResponse(res, 400, 'PAYMENT_FAILED', 'Payment processing failed');
  }
});

app.post('/api/v1/payments/public', async (req, res) => {
  const payload = req.body || {};
  const orderValidation = await validateOrderForPayment(payload.order_id);
  if (!orderValidation.valid) {
    return errorResponse(res, orderValidation.status, orderValidation.code, orderValidation.description);
  }
  const order = orderValidation.order;
  const validationResult = validatePaymentInput(payload);
  if (!validationResult.valid) {
    return errorResponse(res, 400, validationResult.code, validationResult.description);
  }
  try {
    const paymentRow = await createAndProcessPayment(order, payload);
    return res.status(201).json(sanitizePaymentRow(paymentRow));
  } catch (err) {
    log('Public payment processing failed', err);
    return errorResponse(res, 400, 'PAYMENT_FAILED', 'Payment processing failed');
  }
});

app.get('/api/v1/payments/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const result = await pool.query('SELECT * FROM payments WHERE id = $1 AND merchant_id = $2 LIMIT 1', [id, req.merchant.id]);
  if (result.rows.length === 0) {
    return errorResponse(res, 404, 'NOT_FOUND_ERROR', 'Payment not found');
  }
  return res.json(sanitizePaymentRow(result.rows[0]));
});

app.get('/api/v1/payments/:id/public', async (req, res) => {
  const { id } = req.params;
  const result = await pool.query('SELECT * FROM payments WHERE id = $1 LIMIT 1', [id]);
  if (result.rows.length === 0) {
    return errorResponse(res, 404, 'NOT_FOUND_ERROR', 'Payment not found');
  }
  return res.json(sanitizePaymentRow(result.rows[0]));
});

app.get('/api/v1/payments', authMiddleware, async (req, res) => {
  const result = await pool.query('SELECT * FROM payments WHERE merchant_id = $1 ORDER BY created_at DESC', [req.merchant.id]);
  return res.json(result.rows.map(sanitizePaymentRow));
});

app.get('/api/v1/metrics', authMiddleware, async (req, res) => {
  const totalRes = await pool.query('SELECT COUNT(*) as count FROM payments WHERE merchant_id = $1', [req.merchant.id]);
  const successRes = await pool.query('SELECT COALESCE(SUM(amount),0) as total FROM payments WHERE merchant_id = $1 AND status = $2', [req.merchant.id, 'success']);
  const successCountRes = await pool.query('SELECT COUNT(*) as count FROM payments WHERE merchant_id = $1 AND status = $2', [req.merchant.id, 'success']);
  const total = parseInt(totalRes.rows[0].count, 10);
  const successAmount = parseInt(successRes.rows[0].total, 10);
  const successCount = parseInt(successCountRes.rows[0].count, 10);
  const successRate = total === 0 ? 0 : Math.round((successCount / total) * 100);
  return res.json({ total_transactions: total, total_amount: successAmount, success_rate: successRate });
});

function validatePaymentInput(payload) {
  if (!payload || !payload.method) {
    return { valid: false, code: 'BAD_REQUEST_ERROR', description: 'method is required' };
  }
  if (payload.method === 'upi') {
    if (!validateVPA(payload.vpa)) {
      return { valid: false, code: 'INVALID_VPA', description: 'VPA format invalid' };
    }
    return { valid: true };
  }
  if (payload.method === 'card') {
    const card = payload.card || {};
    if (!card.number || !card.expiry_month || !card.expiry_year || !card.cvv || !card.holder_name) {
      return { valid: false, code: 'BAD_REQUEST_ERROR', description: 'Missing card details' };
    }
    if (!luhnCheck(card.number)) {
      return { valid: false, code: 'INVALID_CARD', description: 'Card validation failed' };
    }
    if (!validateExpiry(card.expiry_month, card.expiry_year)) {
      return { valid: false, code: 'EXPIRED_CARD', description: 'Card expiry date invalid' };
    }
    return { valid: true, card };
  }
  return { valid: false, code: 'BAD_REQUEST_ERROR', description: 'Unsupported payment method' };
}

async function validateOrderForPayment(orderId, merchantId) {
  if (!orderId) {
    return { valid: false, status: 400, code: 'BAD_REQUEST_ERROR', description: 'order_id is required' };
  }
  const query = merchantId
    ? 'SELECT * FROM orders WHERE id = $1 AND merchant_id = $2 LIMIT 1'
    : 'SELECT * FROM orders WHERE id = $1 LIMIT 1';
  const params = merchantId ? [orderId, merchantId] : [orderId];
  const result = await pool.query(query, params);
  if (result.rows.length === 0) {
    return { valid: false, status: 404, code: 'NOT_FOUND_ERROR', description: 'Order not found' };
  }
  return { valid: true, order: result.rows[0] };
}

async function createAndProcessPayment(order, payload) {
  const paymentId = await generateUniqueId('pay', 'payments');
  const now = new Date();
  const { method } = payload;
  let vpa = null;
  let cardNetwork = null;
  let cardLast4 = null;
  if (method === 'upi') {
    vpa = payload.vpa;
  }
  if (method === 'card') {
    cardNetwork = detectNetwork(payload.card.number);
    const cleaned = payload.card.number.replace(/\s|-/g, '');
    cardLast4 = cleaned.slice(-4);
  }
  const insertQuery = `
    INSERT INTO payments (id, order_id, merchant_id, amount, currency, method, status, vpa, card_network, card_last4, created_at, updated_at)
    VALUES ($1, $2, $3, $4, $5, $6, 'processing', $7, $8, $9, $10, $10)
    RETURNING *
  `;
  const inserted = await pool.query(insertQuery, [paymentId, order.id, order.merchant_id, order.amount, order.currency, method, vpa, cardNetwork, cardLast4, now]);
  const paymentRow = inserted.rows[0];
  await simulateProcessing(paymentId, method);
  const finalResult = await pool.query('SELECT * FROM payments WHERE id = $1', [paymentId]);
  return finalResult.rows[0];
}

function getDelayMs() {
  if (TEST_MODE) return TEST_PROCESSING_DELAY || 1000;
  const min = PROCESSING_DELAY_MIN;
  const max = PROCESSING_DELAY_MAX;
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function willSucceed(method) {
  if (TEST_MODE) return TEST_PAYMENT_SUCCESS;
  const roll = Math.random();
  const threshold = method === 'upi' ? UPI_SUCCESS_RATE : CARD_SUCCESS_RATE;
  return roll <= threshold;
}

async function simulateProcessing(paymentId, method) {
  const delay = getDelayMs();
  await new Promise((resolve) => setTimeout(resolve, delay));
  const success = willSucceed(method);
  const status = success ? 'success' : 'failed';
  const errorCode = success ? null : 'PAYMENT_FAILED';
  const errorDesc = success ? null : 'Payment processing failed';
  const now = new Date();
  await pool.query(
    'UPDATE payments SET status = $1, error_code = $2, error_description = $3, updated_at = $4 WHERE id = $5',
    [status, errorCode, errorDesc, now, paymentId]
  );
}

async function generateUniqueId(prefix, table) {
  let id;
  let exists = true;
  while (exists) {
    id = generateId(prefix);
    const res = await pool.query(`SELECT 1 FROM ${table} WHERE id = $1`, [id]);
    exists = res.rows.length > 0;
  }
  return id;
}

initDb()
  .then(() => {
    app.listen(PORT, () => {
      log(`Server listening on port ${PORT}`);
    });
  })
  .catch((err) => {
    log('Failed to initialize database', err);
    process.exit(1);
  });
