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
