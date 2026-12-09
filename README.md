# VELOURA — Luxury Jewellery E-Commerce Storefront

[![CI](https://github.com/prathammalkan/VELOURA/actions/workflows/ci.yml/badge.svg)](https://github.com/prathammalkan/VELOURA/actions/workflows/ci.yml)
[![Live Production](https://img.shields.io/badge/Live-Vercel-000000?style=flat-square&logo=vercel)](https://veloura-orpin-chi.vercel.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](./LICENSE)
[![Security Policy](https://img.shields.io/badge/Security-Policy-green.svg?style=flat-square)](./SECURITY.md)

> A server-rendered luxury jewellery storefront built with Next.js 16, TypeScript, Framer Motion, Zustand, and PostgreSQL/Supabase with defense-in-depth RPC & RLS hardening.

**Live Production:** https://veloura-orpin-chi.vercel.app

---

## Architecture & Security Highlights

* **SSR Storefront & SEO/AEO:** Server-rendered catalog & product routes (`/`, `/shop`, `/product/[id]`), dynamic `sitemap.ts`, `robots.ts`, and `llms.txt`.
* **Privileged Order & Coupon Boundary:**
  * Checkout, coupon computation, order tracking, newsletter management, and uploads route exclusively through Next.js API Route Handlers with Zod validation, same-origin checks, and distributed rate limiting (`@upstash/ratelimit`).
  * Hardened database migration ([`02_security_and_dpdp_hardening.sql`](./supabase/migrations/02_security_and_dpdp_hardening.sql)) revokes direct `create_secure_order` execution from `PUBLIC`, `anon`, and `authenticated`, locks `coupons`/`reviews` RLS, and restricts storage uploads.
* **Accurate Cart & Cancellation Stock Integrity:** Idempotent stock restoration on order cancellation and deterministic wishlist/cart pricing calculations.
* **DPDP Privacy & User Rights:** Dedicated `/privacy`, `/terms`, `/returns`, `/unsubscribe`, and authenticated `/api/account` management routes.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js 16 · React 19 · TypeScript 5 |
| State & Styling | Zustand · Tailwind CSS v4 · Framer Motion |
| Backend & DB | Next.js Route Handlers · Supabase (PostgreSQL + RLS + SSR) |
| Validation | Zod v4 · Upstash Redis Rate Limiting |

---

## Documentation

* [Homepage UI Spec](./docs/homepage_ui_prompt.md)
* [Sitemap](./docs/sitemap.md)
* [UI System Spec](./docs/ui_system_prompt.md)

---

## Local Setup & Verification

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

`npm test` runs Vitest unit tests against the security layer in [`src/lib/security.ts`](./src/lib/security.ts), the code that guards checkout, uploads and admin routes:

* **Request trust:** client-IP extraction prefers platform headers and rejects malformed values; same-origin (CSRF) verification.
* **Abuse controls:** rate-limiter window, per-key buckets and reset behaviour.
* **Input safety:** text sanitising, CSV formula-injection escaping, image-URL allow-listing, and DB error redaction.
* **Uploads:** magic-byte validation (a file claiming `image/png` with HTML contents is rejected).
* **Schemas:** Zod rules for orders, shipping, coupons, reviews and categories.

---

## Security & License

* Security disclosure guidelines: [SECURITY.md](./SECURITY.md)
* License: [MIT](./LICENSE)
