# Sumitra Collection — Traditional Sari Shop

A mobile-first traditional sari storefront built with React, Vite, Express, Node.js, and MongoDB (MERN). The warm, editorial storefront showcases handpicked Banarasi, Kanjivaram, Organza, Chiffon, Bridal, and handloom collections.

## Brand configuration

Shop contact details, the promo code, and delivery thresholds live in one place:

- `frontend/src/config/brand.ts`

Before launch, replace the four placeholder values in that file with the shop's real details:

- `[Store Address]`
- `[WhatsApp Number]`
- `[Support Email]`
- `[Instagram Handle]`

The same file controls the Sumitra Collection wordmark, tagline, free-delivery threshold (₹5,000), delivery charge (₹99), and the `SUMITRA10` promo code (10% off). Keep `promoCode` and `promoPercent` aligned with `PROMO_CODE` and `PROMO_PERCENT` in `backend/routes/commerce.mjs`.

## Project layout

- `frontend/src/App.tsx` is the storefront shell, route state, catalog, product detail, and cart drawer; `frontend/src/types.ts` holds shared frontend types.
- `frontend/src/config/brand.ts` centralizes Sumitra Collection brand details, contact placeholders, WhatsApp/Instagram/email links, and promo helpers.
- `frontend/src/lib/api.ts` is the shared API client with CSRF and cart-session handling; `frontend/src/lib/images.ts` resolves product imagery; `frontend/src/lib/motion.ts` holds shared Framer Motion variants.
- `frontend/src/main.tsx` mounts React with global `MotionConfig reducedMotion="user"`.
- `frontend/src/pages/auth/LoginPage.tsx` contains the sign-in screen with mobile OTP, email/password, password visibility toggle, and WhatsApp/Google/Apple social options.
- `frontend/src/pages/account/` contains the customer account, create-account, and password-reset pages.
- `frontend/src/pages/admin/AdminPage.tsx` contains the store owner's catalog, order, and return management screens, including valid order-status transitions.
- `frontend/src/pages/checkout/CheckoutPage.tsx` contains checkout; `frontend/src/pages/policies/PolicyPage.tsx` contains the customer care policies.
- `frontend/src/pages/PageFrame.tsx` holds the shared page shell and form styles.
- `frontend/src/index.css` contains the shared alabaster, maroon, gold, and charcoal storefront styles; `frontend/public/sumitra/` contains product imagery.
- `backend/api.mjs` is the Express API/static server entry point; `backend/routes/` contains commerce and upload handlers.
- `backend/models.mjs` defines the Mongoose collections, database connection, and starter catalog seed.
- `backend/services/` contains order-lifecycle helpers (`order-lifecycle.mjs`) and session, password, CSRF, and email helpers (`security.mjs`).
- `tests/` contains the order lifecycle unit tests and the COD checkout integration test.

## Run locally

Start MongoDB and configure the local connection string first:

```bash
docker compose up -d mongodb
cp backend/.env.example backend/.env
```

The API loads `backend/.env`, connects to MongoDB on its first request, creates the Mongoose indexes, and inserts the starter product catalog and stock once. Keep `backend/.env` private; `backend/.env.example` contains local development values only.

This MongoDB setup seeds the starter catalog; it does not import records from a previous PostgreSQL database. Existing production data should be exported and mapped before switching a deployed store to this backend.

```bash
pnpm install
pnpm dev
```

The Vite server serves the frontend and mounts the Express API at `/api`. Set `MONGODB_URI` in the deployment environment before starting the production server. To build and run it:

```bash
pnpm build
pnpm start
```

The API serves database-backed products, guest carts, and newsletter subscriptions. Direct pages include the catalog, product detail, sign in, create account, password reset, customer account, checkout, admin, and customer care policies.

## Store workflows

- Customer accounts use bcrypt password hashes, HTTP-only session cookies, CSRF checks, login/reset rate limits, Indian phone OTP, saved addresses, wishlists, and order history. Configure SMTP and Twilio for delivery outside local development.
- Checkout validates the address and cart on the server, snapshots product names/prices, atomically reduces each product's stock with a MongoDB conditional update, adds ₹99 delivery below ₹5,000, applies the `SUMITRA10` promo, and creates a Razorpay order when online payments are enabled. Payment signatures and webhook signatures are checked server-side; webhook processing is idempotent.
- Checkout reads `/api/checkout/config`: with online payments enabled, guests can pay online without an OTP step; with Cash on Delivery, guest checkout requires verified mobile OTP.
- Admin users can create/edit products with fabric, colour, occasion, care, and blouse details, update stock, upload JPG/PNG/WebP/AVIF images (8 MB max), hide products, update orders through valid lifecycle transitions with courier tracking, and approve/reject/refund returns.
- Reviews are restricted to account holders with an order item. Return requests are accepted for seven days after delivery. Privacy, Terms, Shipping, Returns and Contact pages are available in the footer.

## Configure integrations

Copy `backend/.env.example` to `backend/.env` and add credentials. The backend loads this file directly. Razorpay should use test keys until the store is ready for launch. Set the webhook URL to `/api/payments/webhook` and configure the same webhook secret in `RAZORPAY_WEBHOOK_SECRET`. Set `PUBLIC_BASE_URL` to the deployed origin so reset links point to the correct host. SMTP is needed for password reset and order emails. Twilio is optional for phone OTP; in development, OTP codes are printed by the API.

To grant the first administrator after registering that account, run this in `mongosh`:

```javascript
db.users.updateOne({ email: 'owner@example.com' }, { $set: { role: 'admin' } })
```

Uploads default to `frontend/public/sumitra/uploads` locally. On a hosted service, set `UPLOAD_DIR` to a persistent disk mount so product images survive deploys. Keep that directory backed up with the database.

## Verification

```bash
npx tsc --noEmit
npx vite build
node --test
```

## Deployment and backups

### Render and MongoDB Atlas

The root [render.yaml](render.yaml) describes the existing `sumitra-collection-test` Node web service. Keep the repository root as the working directory. Express serves the Vite output from `frontend/dist`, handles direct storefront links and provides the same-origin `/api` endpoints.

1. Set `MONGODB_URI` in the Render service environment using the Atlas connection string for the intended database. Allow the service's outbound IP ranges in Atlas. For an existing service, keep its current database name. The Blueprint prompts for this value only during initial creation.
2. Leave `API_PORT` unset so Express uses Render's `PORT`. The start command derives `PUBLIC_BASE_URL` from `RENDER_EXTERNAL_URL`. Keep `PAYMENTS_ENABLED=false` for cash on delivery. Configure SMTP and Twilio through Render for email and SMS delivery.
3. Automatic deployment is off. For the existing service, deploy the desired commit from `main` manually. The Blueprint takes effect only when linked and synced. Avoid creating a duplicate service.
4. Check `/api/health` for a connected database, `/api/checkout/config` for disabled online payments, and reload a product URL directly. The local development admin is separate from Atlas. Use the administrator instructions above for an account registered on the deployed site.

The free service has no persistent upload disk. Files uploaded through the admin panel can disappear on restart or redeploy. Use durable storage before relying on those uploads.

Back up MongoDB with:

```bash
mongodump --uri="$MONGODB_URI" --archive="sumitra-$(date +%F).archive" --gzip
```

Restore a backup with:

```bash
mongorestore --uri="$MONGODB_URI" --archive=sumitra-YYYY-MM-DD.archive --gzip --drop
```

Back up the upload directory separately. Check a restore on a staging database before relying on a backup.
