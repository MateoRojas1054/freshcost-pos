# Guía de Despliegue a Producción ($0/mes) — FreshCost

Arquitectura gratuita recomendada: **Neon PostgreSQL (BD)** + **Render Docker Free (Laravel 13 API)** + **Cloudflare Pages (Angular 22 PWA + Proxy same-origin)**.

---

## 1. Subir el código a GitHub

Crea un repositorio llamado `freshcost-pos` en GitHub y sube la rama `main`:

```bash
cd freshcost-pos
gh repo create freshcost-pos --public --source=. --remote=origin --push
```

> El archivo `.gitignore` raíz excluye `backend/.env`, `backend/storage/app/private/qz/*`, `backend/vendor/`, `frontend/node_modules/`, `frontend/.wrangler/` y `frontend/dist/`.

---

## 2. Base de datos en Neon PostgreSQL (Free)

1. Crea un proyecto en **Neon** (`us-east-1` o región más cercana) llamado `freshcost-pos` con base `freshcost_db`.
2. Desde el **SQL Editor** de Neon (como propietario inicial `neondb_owner`), adapta las contraseñas en `backend/database/sql/init_least_privilege_roles.sql` y crea los 2 roles de mínimo privilegio:
   - `freshcost_migrator` (dueño de `freshcost_db`, usado **solo** por `pgsql_migrate` al ejecutar migraciones).
   - `freshcost_app` (sin `SUPERUSER`, solo `SELECT/INSERT/UPDATE/DELETE` en tablas y `USAGE/SELECT` en secuencias).

---

## 3. Backend Laravel en Render (Docker Free)

1. En **Render Dashboard → New → Blueprint**, conecta tu repositorio `freshcost-pos` (usa automáticamente `render.yaml`).
2. Completa las variables de entorno marcadas `sync: false`:
   - `DB_HOST`, `DB_DATABASE`: host y base de datos de **Neon**
   - `DB_USERNAME`: `freshcost_app` · `DB_PASSWORD`: contraseña de `freshcost_app`
   - `DB_MIGRATE_USERNAME`: `freshcost_migrator` · `DB_MIGRATE_PASSWORD`: contraseña de `freshcost_migrator`
   - `FRONTEND_URL`: `https://<tu-sitio>.pages.dev`
   - `CORS_ALLOWED_ORIGINS`: `https://<tu-sitio>.pages.dev`
   - `SANCTUM_STATEFUL_DOMAINS`: `<tu-sitio>.pages.dev`
   - **Impresión silenciosa QZ Tray (80 mm ESC/POS):** ejecuta en tu máquina local:
     ```bash
     cd backend && php artisan qz:generate-cert --show-env
     ```
     y pega los valores mostrados de `QZ_CERTIFICATE_B64` y `QZ_PRIVATE_KEY_B64` en Render.
   - **Solo en el primer arranque:** fija `SEED_ON_BOOT=true` para cargar usuarios de demostración (`admin`/`demo1234`, `operador`/`demo1234`) y el catálogo inicial; opcionalmente ejecuta `php artisan db:seed --class=DemoHistorySeeder` para poblar las 4 semanas sintéticas; luego verifica `/api/health` (`200 OK`) y cambia `SEED_ON_BOOT=false`.

> **Nota:** En Render Free el contenedor se suspende tras 15 min de inactividad (~30–50 s en despertar). El splash inicial de la app avisa automáticamente al usuario durante el arranque en frío.

---

## 4. Frontend PWA en Cloudflare Pages (Free)

1. En **Cloudflare Pages → Create application → Connect to Git**, elige `freshcost-pos`:
   - **Root directory:** `frontend`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist/frontend/browser`
2. En **Settings → Environment variables (Production)** agrega:
   - `BACKEND_URL` = `https://<tu-servicio>.onrender.com` *(sin slash final)*
3. Gracias al proxy en `frontend/functions/api/[[path]].ts` y `frontend/functions/sanctum/[[path]].ts`, todas las peticiones al API viajan bajo el mismo dominio (`*.pages.dev`), por lo que las cookies `HttpOnly` de Sanctum funcionan sin problemas de CORS ni cookies de terceros.

---

## 5. Configuración única de impresora térmica 80 mm (QZ Tray) en Windows

1. Abre la URL de producción (`https://<tu-sitio>.pages.dev`) en Chrome/Edge e inicia sesión.
2. En la barra lateral izquierda clic en **Configurar impresora** → despliega *"Configuración de 1 sola vez"* → **Descargar `override.crt`**.
3. Copia `override.crt` en `C:\Program Files\QZ Tray\override.crt` y reinicia QZ Tray desde la bandeja del sistema.
4. Haz clic en **Detectar impresoras**, elige tu impresora térmica ESC/POS (por ejemplo **3nStar RPT004**), pulsa **Imprimir ticket de prueba**, marca *"Remember this decision"* en el aviso inicial y pulsa **Guardar impresora**.
