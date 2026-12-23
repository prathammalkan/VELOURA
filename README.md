# VELOURA — Luxury Jewellery E-Commerce Storefront

[![CI](https://github.com/prathammalkan/VELOURA/actions/workflows/ci.yml/badge.svg)](https://github.com/prathammalkan/VELOURA/actions/workflows/ci.yml)
[![Live Production](https://img.shields.io/badge/Live-Vercel-000000?style=flat-square&logo=vercel)](https://veloura-orpin-chi.vercel.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](./LICENSE)
[![Security Policy](https://img.shields.io/badge/Security-Policy-green.svg?style=flat-square)](./SECURITY.md)

> A server-rendered luxury jewellery storefront built with Next.js 16, TypeScript, Framer Motion, Zustand, and PostgreSQL/Supabase with defense-in-depth RPC, coupon, inventory, and RLS hardening.

**Live Production:** https://veloura-orpin-chi.vercel.app

---

## Motive

Client-side e-commerce carts often expose pricing, promo-code calculations, and stock decrements to tampering or race conditions under concurrent checkouts.  
**VELOURA** combines an editorial, motion-rich luxury shopping experience with a **strictly server-enforced checkout and inventory architecture** where totals, discounts, stock locking, cancellations, and admin controls execute inside hardened API Route Handlers and restricted Supabase RPCs.

---

## What It Contains

* **Storefront & Discovery Routes:** Home (`/`), Filterable Catalog (`/shop`), Product Detail SSR (`/product/[id]`), Persistent Cart (`/cart`), Checkout (`/checkout`), Public Order Tracking (`/track`), Customer Account (`/account`), Login (`/login`).
* **Support, Legal & SEO/AEO Routes:** `/help`, `/returns`, `/privacy`, `/terms`, `/unsubscribe`, `robots.txt`, `sitemap.xml`, `llms.txt`.
* **Admin Operations Portal (`/admin`):** Manage categories, products, users, order statuses, site settings, and media uploads.
* **Server API Handlers (`src/app/api/`):** `products`, `categories`, `coupons`, `orders`, `orders/track`, `reviews`, `newsletter`, `newsletter/unsubscribe`, `account`, `settings`, `upload`, plus `admin/categories`, `admin/overview`, `admin/users`.
* **Database Hardening (`supabase/migrations/02_security_and_dpdp_hardening.sql`):** Service-role privilege isolation for checkout RPCs and tightened RLS policies.

---

## Core Use Cases

1. **Luxury Catalog Browsing:** Explore curated fine jewellery collections with SSR metadata, category filters, and smooth transitions.
2. **Tamper-Proof Transactional Checkout:** Apply coupons and place orders where final totals and inventory reservations are verified server-side.
3. **Self-Service Order Tracking & Cancellations:** Track order fulfillment status without privilege leaks and restore stock idempotently upon cancellation.
4. **Store Administration:** Add products/categories, upload media securely, moderate customer reviews, and oversee store KPIs.
5. **DPDP Compliance:** Manage account privacy preferences and unsubscribe from newsletters with dedicated workflows.

---

## How It Works — Procedures & Workflows

### 1. Checkout & Privileged Order RPC Flow
1. Shopper builds cart state locally via `Zustand` and proceeds to `/checkout`.
2. `POST /api/orders` validates input schemas with `Zod`, checks same-origin headers, and applies distributed rate limiting (Upstash Redis over its REST API, with a bounded in-memory fallback).
3. Prices and coupon eligibility are recalculated from authoritative Supabase tables rather than trusting client payload totals.
4. Order creation executes via the `create_secure_order` RPC using privileged server credentials — direct `EXECUTE` on `create_secure_order` is explicitly revoked from `PUBLIC`, `anon`, and `authenticated`.

### 2. Order Cancellation & Stock Integrity Procedure
1. Authorized cancellation requests transition order state through validated handlers.
2. Stock quantities are restored idempotently so duplicate requests cannot inflate inventory counts.

### 3. Media Upload, Review & Privacy Procedure
1. Admin media uploads pass through `/api/upload` and restricted Supabase Storage policies.
2. `coupons` and `reviews` enforce RLS scoping to prevent unauthorized reads/writes.
3. Users exercise DPDP account controls via `/api/account`, `/privacy`, and `/unsubscribe`.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js 16 · React 19 · TypeScript 5 |
| State & Styling | Zustand · Tailwind CSS v4 · Framer Motion |
| Backend & DB | Next.js Route Handlers · Supabase (PostgreSQL + RLS + SSR) |
| Validation & Protection | Zod v4 · Upstash Redis Rate Limiting · Same-Origin Checks |
| Verification | Vitest (security and checkout pricing tests) · Next.js Production Build (`32` routes) |

---

## Documentation

* [Homepage UI Spec](./docs/homepage_ui_prompt.md)
* [Sitemap](./docs/sitemap.md)
* [UI System Spec](./docs/ui_system_prompt.md)

---

## Local Setup & Verification Steps

```bash
git clone https://github.com/prathammalkan/VELOURA.git
cd VELOURA
npm ci
```

Copy `.env.example` to `.env.local` and fill in your Supabase keys (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`), `NEXT_PUBLIC_SITE_URL`, and optional Upstash Redis keys before running checkout routes.

```bash
npm run dev

# Verification checks
npm run lint
npx tsc --noEmit
npm test          # Vitest unit tests
npm run build
```

### Test coverage

`npm test` runs storefront pricing regressions and unit tests against the security layer in [`src/lib/security.ts`](./src/lib/security.ts), the code that guards checkout, uploads and admin routes:

* **Request trust:** client-IP extraction prefers platform headers and rejects malformed values; same-origin (CSRF) verification.
* **Abuse controls:** rate-limiter window, per-key buckets and reset behaviour.
* **Input safety:** text sanitising, CSV formula-injection escaping, image-URL allow-listing, and DB error redaction.
* **Uploads:** magic-byte validation (a file claiming `image/png` with HTML contents is rejected).
* **Schemas:** Zod rules for orders, shipping, coupons, reviews and categories.
* **Cart and checkout pricing:** shared estimates honor configured zero shipping amounts and apply the shipping threshold after coupon discounts. Run `npm test -- test/checkout-pricing.test.ts` without database or payment credentials. For example, a ₹1,019 subtotal minus a ₹20 coupon qualifies for free shipping at ₹999; a ₹21 coupon leaves ₹998 and adds the default ₹79 shipping fee. The database still determines the final order total.

---

## Security & License

* Disclosure Policy: [SECURITY.md](./SECURITY.md)
* License: [MIT](./LICENSE)

### Security migration 03 and deployment gate
Apply `supabase/migrations/03_checkout_write_boundary.sql` after migrations 00–02, then deploy the updated app together. The migration blocks direct browser order/newsletter inserts; both go through rate-limited server routes. Newsletter signup requires explicit consent and records its timestamp. Checkout requires explicit consent; an optional screenshot (up to 4 MiB) is sent in the same request and stored privately only after a successful order RPC, under that order's ID. The old standalone payment-upload path is disabled. If screenshot storage fails, the order still exists as unpaid; the UI gives a warning instead of asking users to place a second order. The Supabase service role remains required on the server. Do not use the old app with migration 03: existing clients must refresh. Verify effective grants, anonymous and authenticated direct insert rejection, valid checkout (including proof attachment), storage ACLs, and notification behavior against a disposable Supabase project before production. Existing orphaned objects require authorized retention review; no production files are deleted by this migration.
