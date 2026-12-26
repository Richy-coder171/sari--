# Vastraa sari storefront

A mobile-first sari storefront built with React, Vite, and a Node.js API.

## Project layout

- `frontend/` contains the React app, styles, and product imagery.
- `backend/` contains the Node.js API and production static-file server.

## Run locally

Start the PostgreSQL service and configure the local connection string first:

```bash
docker compose up -d postgres
cp .env.example .env
```

The API applies unapplied numbered SQL files from `backend/migrations/` on its first database request and inserts the original catalog and starter stock once. Keep `.env` private; `.env.example` contains local development values only.

```bash
pnpm install
pnpm dev
```

The Vite server serves the frontend and mounts the Node API at `/api`. Set `DATABASE_URL` in the deployment environment before starting the production server. To build and run it:

```bash
pnpm build
pnpm start
```

The API serves database-backed products, guest carts, and newsletter subscriptions. Current pages also have direct URLs: `/`, `/collections/all`, `/collections/kanjivaram`, `/collections/banarasi`, `/collections/organza`, `/collections/chiffon`, `/collections/bridal`, `/products/:productId`, `/favorites`, and `/about`.

Stage 1 adds the schema for accounts, products and stock, carts, addresses, orders, payments, reviews, returns, and newsletter subscribers. Authentication, checkout, admin operations, and customer order workflows are being added in later stages.
