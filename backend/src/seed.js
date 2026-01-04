import { pool } from './db.js';
import { log } from './logger.js';

const DEFAULT_TEST_MERCHANT = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  name: 'Test Merchant',
  email: process.env.TEST_MERCHANT_EMAIL || 'test@example.com',
  api_key: process.env.TEST_API_KEY || 'key_test_abc123',
  api_secret: process.env.TEST_API_SECRET || 'secret_test_xyz789'
};

export async function seedTestMerchant() {
  const merchant = DEFAULT_TEST_MERCHANT;
  const query = `
    INSERT INTO merchants (id, name, email, api_key, api_secret)
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (email) DO NOTHING
  `;
  try {
    await pool.query(query, [merchant.id, merchant.name, merchant.email, merchant.api_key, merchant.api_secret]);
    log('Seeded test merchant if missing');
  } catch (err) {
    log('Failed to seed merchant', err);
    throw err;
  }
}

export async function getTestMerchant() {
  const res = await pool.query('SELECT id, email, api_key FROM merchants WHERE email = $1 LIMIT 1', [DEFAULT_TEST_MERCHANT.email]);
  if (res.rows.length === 0) return null;
  return { ...res.rows[0], seeded: true };
}
