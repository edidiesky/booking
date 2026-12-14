# Backend: payouts, setup status, auth flag, legacy removal

## Migration
- src/migrations/sql/078_tenant_payout_accounts.sql (only last 4 digits stored, FORCE RLS)

## Env
- PAYSTACK_SECRET_KEY (missing key gives 503 PAYOUTS_NOT_CONFIGURED on /payouts/account writes and /payouts/banks)

## New endpoints
- GET  /api/v1/payouts/banks
- GET  /api/v1/payouts/account
- PUT  /api/v1/payouts/account   { bankCode, accountNumber }
- GET  /api/v1/tenants/me/setup-status   -> { property, payouts, team }
- GET  /api/v1/public/flags   (unauthenticated, only feature.auth-flow-v2)

## Flag
- feature.auth-flow-v2 defaults to OFF (other flags keep default ON). Enable via /api/v1/admin/feature-flags.

## BREAKING: removed endpoints (now 404)
- POST /auth/register/guest, /auth/register/host
- POST /auth/onboarding/initiate, /confirm, /resend
Replacement: /auth/code/request, /auth/code/verify, /auth/host/setup.
The frontend wizard must be deleted in the same release.

## Gateway
Add rate limits for /tenants/slug-available, /payouts/*, /public/flags.

## Tests
- unit: auth (36), payout (5) pass here against a stubbed @booking/shared
- integration (NOT run here, needs real shared pkg, Postgres, Redis): auth.code, tenant.setup, payout.routes, authentication.routes; buildApp mounts tenants and payouts
