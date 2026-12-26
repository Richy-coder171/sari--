# Vastraa sari storefront

A mobile-first sari storefront built with React, Vite, and a Node.js API.

## Project layout

- `frontend/` contains the React app, styles, and product imagery.
- `backend/` contains the Node.js API and production static-file server.

## Run locally

```bash
pnpm install
pnpm dev
```

The Vite server serves the frontend and mounts the Node API at `/api`. To build and run the production server:

```bash
pnpm build
pnpm start
```

The API serves products and session-keyed cart operations. Cart data is currently held in server memory and resets when the Node process restarts. Favorites are stored in the browser. Checkout is a frontend placeholder until a payment provider and order database are connected.
