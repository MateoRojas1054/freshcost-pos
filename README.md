# FreshCost — Restaurant Produce Cost Control, Weekly Reconciliation & 80mm ESC/POS Thermal Printing

> **Portfolio Showcase Edition:** Originally engineered to solve weekly supplier price volatility and invoice reconciliation for a real restaurant kitchen; sanitized here with synthetic produce prices and multi-week demo history.

**FreshCost** replaces manual paper logs and end-of-month spreadsheet guesswork with an operational cost-ledger built for kitchens whose produce suppliers change prices every week. Operators check off daily deliveries in seconds (without exposing pricing or financial totals), while administrators lock weekly tariffs, spot price spikes, reconcile supplier invoices every Sunday, and print signed 80 mm ESC/POS receipts silently.

---

## System Architecture

```mermaid
flowchart LR
  User["Admin (Mobile PWA / Desktop)<br/>Operator (Kitchen PC)"] --> Pages["Cloudflare Pages<br/>Angular 22 + Tailwind v4 + Chart.js"]
  Pages -->|"Same-origin /api/* & /sanctum/*<br/>Pages Functions Proxy"| API["Render (Docker)<br/>Laravel 13 + Sanctum SPA"]
  API -->|"DML-only role (freshcost_app)"| DB[("Neon PostgreSQL<br/>DDL: freshcost_migrator")]
  Pages -->|"WebSocket ws/wss:8181<br/>RSA SHA-512 challenge"| QZ["QZ Tray Local Bridge<br/>80mm ESC/POS Thermal Printer"]
  API -->|"GET /api/qz/certificate<br/>POST /api/qz/sign"| Pages
```

---

## Key Engineering Highlights

- **PostgreSQL Least-Privilege Role Separation:** Production configures separate `pgsql` (`freshcost_app` with `SELECT/INSERT/UPDATE/DELETE` + sequence `USAGE`) and `pgsql_migrate` (`freshcost_migrator` owning DDL/migrations) connections in [database.php](backend/config/database.php) and [init_least_privilege_roles.sql](backend/database/sql/init_least_privilege_roles.sql).
- **Same-Origin Sanctum SPA Proxy on Cloudflare Pages:** Custom Pages Functions ([_proxy.ts](frontend/functions/_proxy.ts), [api/[[path]].ts](frontend/functions/api/[[path]].ts), [sanctum/[[path]].ts](frontend/functions/sanctum/[[path]].ts)) forward `/api/*` and `/sanctum/*` upstream while rewriting `Set-Cookie` domain attributes so `HttpOnly` Sanctum session cookies work reliably across desktop Chrome, Android PWA, and iOS Safari without third-party cookie restrictions.
- **Role-Based Information Hiding:** Operators (`/entregas`) record received quantities and flag price changes without seeing historical spend analytics, weekly reconciliation dashboards, or monetary totals on kitchen delivery slips.
- **Silent 80 mm ESC/POS Thermal Printing (`qz-tray`):** Pure TypeScript ESC/POS payload builder ([esc-pos-builder.ts](frontend/src/app/core/printing/esc-pos-builder.ts)) supporting 48/42 columns, CP850/Windows-1252 Spanish accents, partial/full auto-cut, and monochrome logo printing, backed by server-side RSA-2048 + SHA-512 challenge signing ([QzSigningService.php](backend/app/Services/QzSigningService.php)).
- **Weekly Cycle Engine & Variance Detection:** Fixed accounting windows (`Wednesday → Sunday`, settled the same Sunday, with Monday–Tuesday exception flagging) automatically carry forward tariffs across cycles while flagging item-level price overrides (`has_price_override`) and supplier billing discrepancies (`CUADRADO ($ 0)` vs variance).
- **Installable PWA + Cold-Start Handling:** Custom Service Worker ([sw.js](frontend/public/sw.js)) excluding API/CSRF traffic, install prompts for Android/iOS, warm shimmer skeletons across all views, and an instant boot splash that communicates free-tier container wakeups cleanly.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Backend** | PHP 8.4, Laravel 13, Laravel Sanctum (SPA session cookies + CSRF), OpenSSL X.509/RSA-SHA512 |
| **Frontend** | Angular 22 (Standalone Components + Signals), TypeScript, Tailwind CSS v4, Chart.js |
| **Printing** | `qz-tray` 2.3 + custom ESC/POS raw command generator (80 mm, 3nStar RPT004 compatible) |
| **Database** | PostgreSQL (production/local) · SQLite `:memory:` (portable CI/PHPUnit test suite) |
| **Cloud (`$0/mo` Blueprint)** | Cloudflare Pages + Functions, Render Free Docker (`php:8.4-apache`), Neon PostgreSQL |
| **Testing** | PHPUnit 11 (30 feature/unit tests) + Vitest (`ng test`, 10 component/ESC-POS tests) |

---

## Local Development

### 1. Backend (Laravel API)

```bash
cd backend
cp .env.example .env
composer install
php artisan key:generate

# Configure DB_* credentials in .env (PostgreSQL or SQLite), then:
php artisan migrate
php artisan db:seed
php artisan db:seed --class=DemoHistorySeeder   # Seeds 4 synthetic weekly cycles
php artisan qz:generate-cert                   # Optional: generates local QZ Tray dev certificate
php artisan serve --host=127.0.0.1 --port=8000
```

### 2. Frontend (Angular 22 + Tailwind CSS v4)

```bash
cd frontend
npm install
npx ng serve --host=127.0.0.1 --port=4200
```

Open `http://localhost:4200`. Proxy rules ([proxy.conf.json](frontend/proxy.conf.json)) forward `/api` and `/sanctum` directly to `http://127.0.0.1:8000`.

### Demo Credentials (Synthetic Dataset)

| Role | Username | Password | Capabilities |
| --- | --- | --- | --- |
| **Admin** | `admin` | `demo1234` | Analytics dashboard, weekly tariffs, delivery logs, Sunday reconciliation, ESC/POS + CSV export, catalog & user management |
| **Operator** | `operador` | `demo1234` | Kitchen delivery checklist (`¿Llegó?`, quantities, arrival unit prices), price-redacted thermal slips |

---

## Automated Verification

```bash
# Backend suite (uses freshcost_db_test configured via init_least_privilege_roles.sql)
cd backend && php artisan test

# Frontend Vitest suite & production bundle
cd frontend && npx ng test --watch=false && npx ng build
```

---

## Zero-Cost Cloud Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) and [render.yaml](render.yaml) for the complete blueprint deploying **Neon PostgreSQL**, **Render Docker**, and **Cloudflare Pages + Functions**.

---

## License

MIT License — see [LICENSE](LICENSE).
