# Vastraa sari storefront

A mobile-first sari storefront built with React, Vite, Express, Node.js, and MongoDB (MERN).

## Project layout

- `frontend/src/App.tsx` is the storefront shell and route state.
- `frontend/src/pages/auth/` contains sign-in and account access screens.
- `frontend/src/pages/commerce/` contains customer account, checkout, admin, and policy screens.
- `frontend/src/index.css` contains the shared storefront styles; `frontend/public/vastraa/` contains product imagery.
- `backend/api.mjs` is the Express API/static server entry point; `backend/routes/` contains commerce and upload handlers.
- `backend/models.mjs` defines the Mongoose collections and seeds the starter catalog; `backend/security.mjs` contains shared session, password, CSRF, and email helpers.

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
- Checkout validates the address and cart on the server, snapshots product names/prices, atomically reduces each product's stock with a MongoDB conditional update, adds ₹99 delivery below ₹5,000, and creates a Razorpay order. Payment signatures and webhook signatures are checked server-side; webhook processing is idempotent.
- Admin users can create/edit products, update stock, upload JPG/PNG/WebP/AVIF images (8 MB max), hide products, update orders and courier tracking, and approve/reject returns or start Razorpay refunds.
- Reviews are restricted to account holders with an order item. Return requests are accepted for seven days after delivery. Privacy, Terms, Shipping, Returns and Contact pages are available in the footer.

## Configure integrations

Copy `backend/.env.example` to `backend/.env` and add credentials. The backend loads this file directly. Razorpay should use test keys until the store is ready for launch. Set the webhook URL to `/api/payments/webhook` and configure the same webhook secret in `RAZORPAY_WEBHOOK_SECRET`. Set `PUBLIC_BASE_URL` to the deployed origin so reset links point to the correct host. SMTP is needed for password reset and order emails. Twilio is optional for phone OTP; in development, OTP codes are printed by the API.

To grant the first administrator after registering that account, run this in `mongosh`:

```javascript
db.users.updateOne({ email: 'owner@example.com' }, { $set: { role: 'admin' } })
```

Uploads default to `frontend/public/vastraa/uploads` locally. On a hosted service, set `UPLOAD_DIR` to a persistent disk mount so product images survive deploys. Keep that directory backed up with the database.

## Deployment and backups

Deploy the built frontend and Express API together, provide MongoDB, set all production environment variables, and use HTTPS (the session cookie becomes Secure in production). Keep `MONGODB_URI`, Razorpay secrets, SMTP credentials, and Twilio credentials in the host's secret manager, never in Git.

Back up MongoDB with:

```bash
mongodump --uri="$MONGODB_URI" --archive="vastraa-$(date +%F).archive" --gzip
```

Restore a backup with:

```bash
mongorestore --uri="$MONGODB_URI" --archive=vastraa-YYYY-MM-DD.archive --gzip --drop
```

Back up the upload directory separately. Check a restore on a staging database before relying on a backup.
