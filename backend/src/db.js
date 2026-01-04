import pg from 'pg';
import { seedTestMerchant } from './seed.js';
import { log } from './logger.js';

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL || 'postgresql://gateway_user:gateway_pass@localhost:5432/payment_gateway';
export const pool = new Pool({ connectionString });

export async function initDb() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`
      CREATE TABLE IF NOT EXISTS merchants (
        id UUID PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        api_key VARCHAR(64) UNIQUE NOT NULL,
        api_secret VARCHAR(64) NOT NULL,
        webhook_url TEXT,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id VARCHAR(64) PRIMARY KEY,
        merchant_id UUID NOT NULL REFERENCES merchants(id),
        amount INTEGER NOT NULL CHECK (amount >= 100),
        currency CHAR(3) DEFAULT 'INR',
        receipt VARCHAR(255),
        notes JSONB,
        status VARCHAR(20) DEFAULT 'created',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS payments (
        id VARCHAR(64) PRIMARY KEY,
        order_id VARCHAR(64) NOT NULL REFERENCES orders(id),
        merchant_id UUID NOT NULL REFERENCES merchants(id),
        amount INTEGER NOT NULL,
        currency CHAR(3) DEFAULT 'INR',
        method VARCHAR(20) NOT NULL,
        status VARCHAR(20) DEFAULT 'created',
        vpa VARCHAR(255),
        card_network VARCHAR(20),
        card_last4 CHAR(4),
        error_code VARCHAR(50),
        error_description TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query('CREATE INDEX IF NOT EXISTS idx_orders_merchant_id ON orders(merchant_id);');
    await client.query('CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments(order_id);');
    await client.query('CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);');

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    log('DB init error', err);
    throw err;
  } finally {
    client.release();
  }

  await seedTestMerchant();
}

export async function healthCheck() {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch (err) {
    log('Health check failed', err);
    return false;
  }
}
