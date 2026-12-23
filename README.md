# Stocking – מלאי הבית

Stocking is an open-source home inventory app (PWA) for families: inventory, shopping lists, recipes and household management, shared between household members. The UI is in Hebrew (RTL).

## Stack

- Next.js (App Router) + TypeScript + Tailwind CSS 4
- Turso (libSQL) + Drizzle ORM — falls back to a local `./local.db` file when `TURSO_DATABASE_URL` is not set
- Better Auth with Google sign-in
- PWA: web manifest, install icons, service worker with a basic offline read cache

## Getting started

```bash
pnpm install
cp .env.example .env.local   # optional for local development
pnpm db:migrate              # creates/updates ./local.db (or Turso when configured)
pnpm dev
```

Open http://localhost:3000 — the app redirects to `/inventory`. Until Google sign-in is configured the main screens run in demo mode with sample data.

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Development server |
| `pnpm build` / `pnpm start` | Production build / server |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | Route type generation + TypeScript |
| `pnpm test` | Vitest unit tests |
| `pnpm db:generate` | Generate Drizzle migrations from `src/db/schema.ts` |
| `pnpm db:migrate` | Apply migrations to the configured database |
| `pnpm icons` | Regenerate PWA icons |

## Environment variables

See [`.env.example`](.env.example): `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.

## Appearance

Each user can choose light / dark / auto mode, one of four color palettes (sage, ocean, terracotta, lavender) and a font size (small / regular / large) in **הגדרות הבית**. Preferences are stored locally until accounts sync them. Palettes are defined as CSS variables in `src/styles/palettes.css`.

## License

MIT

## Catalog, stock and shopping (milestones 4, 5, 7)

When signed in, the inventory, product, catalog, stock count, movement log, scan and shopping screens read and write the active household's data. Signed-out visitors still see the demo screens with sample data.

- **Catalog** (`/catalog`): products (with image upload, gallery, image URL or emoji), locations, categories, units and conversions, parent products, stores and prices, and quick add of basics and spices.
- **Stock**: batches with expiry ("best before" or "expires"), opening with days-after-opening, moving between locations, stock count, freeze/thaw, and a movement log (`/stock/log`) with undo.
- **Shopping** (`/shopping`): several shared lists, paste or dictate items, grouping by supermarket department, auto-fill from low stock and expiring products, shopping mode with partial collection, and finishing a purchase moves collected items into stock.
- **Barcodes** (`/scan`): camera scanning (BarcodeDetector), scanning from a photo, or manual entry. Looks up the household's barcodes, then the shared barcode table, then Open Food Facts.

### Development sign-in

Google OAuth credentials are not required for local development. In `pnpm dev`, the login page shows **כניסת פיתוח** buttons that sign in local development users (the first one gets a development household). This is disabled in production builds (`next build` / `next start`), and can also be turned off in development with `STOCKING_DEV_LOGIN=off`.

Run `pnpm db:migrate` after pulling schema changes.

### Receipts, commands, recipes and household management

- **Receipts** (`/receipts`, SHL-112..114): upload a PDF / JPG / PNG / text file, paste a receipt link, or paste receipt text. Digital receipts are parsed deterministically; every receipt opens a review screen where items can be matched to catalog products, marked as household goods, given an expiry and location, and only then confirmed into stock (bought items are removed from the shopping lists). Photos and scanned PDFs need an AI provider: the provider interface is in `src/lib/receipt-providers.ts`, and no provider is configured, so those receipts open an empty review for manual entry.
- **Hebrew commands** (`/scan` → פקודה קולית, SHL-115): text or speech (Web Speech API, `he-IL`). Updates are previewed and applied only after confirmation.
- **Israeli barcodes** (SHL-111): `pnpm barcodes:import` downloads public Shufersal PriceFull files and fills the shared barcode table (about 13,500 barcodes from 5 stores).
- **Recipes and weekly menu** (`/recipes`, SHL-121..127): recipe book, stock match percentage, "what to cook today", import from a link (schema.org) or pasted text, kitchen mode with wake lock and read-aloud, weekly menu with one-click shopping fill, kosher / vegetarian / allergen preferences. Shopping auto-fill also adds ingredients missing for the week's planned recipes (SHL-117).
- **Household management** (`/household`, SHL-128..133): recurring chores, tasks, equipment, batteries, calendar with Hebrew dates, custom lists and custom fields.
- **Sync** (SHL-93): signed-in clients poll `/api/sync` every 5 seconds and refresh when household data changed.
