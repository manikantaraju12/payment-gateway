# Payment Gateway

A simplified payment gateway with merchant onboarding, orders, payments (UPI + cards), dashboard, and hosted checkout page.

## Quick start

1. Copy environment template:
   ```bash
   cp .env.example .env
   ```
2. Start everything:
   ```bash
   docker-compose up -d --build
   ```
3. Services:
   - API: http://localhost:8000
   - Dashboard: http://localhost:3000
   - Checkout: http://localhost:3001
   - Postgres: localhost:5432 (user `gateway_user`, pass `gateway_pass`, db `payment_gateway`)

Test merchant is pre-seeded on startup:
- Email: test@example.com
- API Key: key_test_abc123
- API Secret: secret_test_xyz789

## API highlights
- Health: `GET /health`
- Orders: `POST /api/v1/orders`, `GET /api/v1/orders/:id`
- Payments: `POST /api/v1/payments`, `GET /api/v1/payments/:id`
- Public checkout helpers: `GET /api/v1/orders/:id/public`, `POST /api/v1/payments/public`, `GET /api/v1/payments/:id/public`
- Metrics: `GET /api/v1/metrics`
- Test merchant: `GET /api/v1/test/merchant`

## Payment simulation
- UPI success rate: 90%, Card: 95% (configurable via env)
- Processing delay random 5-10s. Deterministic test mode:
  - `TEST_MODE=true`
  - `TEST_PAYMENT_SUCCESS=true|false`
  - `TEST_PROCESSING_DELAY=1000` (ms)

## Dashboards
- Dashboard login: use test@example.com (any password). Shows API credentials and real-time stats.
- Transactions view lists all payments.

## Checkout page
- Visit `http://localhost:3001/checkout?order_id=<id>`
- Uses public endpoints to create payments and polls status until success/failed.
