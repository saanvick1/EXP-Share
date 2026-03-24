# EXP Share - AI Collectibles Intelligence Platform

## Overview

EXP Share is a full-stack AI-powered collectibles intelligence platform — a "Bloomberg Terminal for trading cards." It provides real-time market data, AI-driven price analysis, portfolio tracking, card scanning, and vendor tools.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Frontend**: React + Vite + Tailwind CSS
- **Charts**: Recharts
- **Forms**: React Hook Form + Zod
- **Animations**: Framer Motion

## Structure

```text
artifacts-monorepo/
├── artifacts/
│   ├── api-server/         # Express 5 API server (all /api/* routes)
│   └── exp-share/          # React + Vite frontend (served at /)
├── lib/
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
└── scripts/
    └── src/seed.ts         # DB seed script (20 Pokemon cards)
```

## Features

1. **Dashboard** — Market summary stats, top gainers/fallers, sentiment indicator
2. **Market Movers** — Full list of rising/falling cards with momentum and AI signals
3. **Card Catalog** — Searchable/filterable table of all tracked cards with prices, trends, AI signals
4. **Card Detail** — 90-day price history chart with target/stop-loss reference lines, rich AI analysis (signals, confidence score, target price, stop loss, reasoning), eBay listings
5. **Portfolio Tracker** — Add cards, track P&L, get buy/sell/hold recommendations per card
6. **Card Scanner** — Identify cards by name, get instant pricing and recommendations + eBay listings
7. **Vendor Station** — Inventory management with AI pricing suggestions (competitive/undercut/premium)
8. **Profile Page** — Authenticated user profile with avatar, sign-in/sign-out, portfolio quick-links; sign-in prompt with feature overview for unauthenticated users

## Database Schema

- `cards` — Card catalog with pricing, momentum, volatility, recommendation
- `price_history` — 90-day price history (sold price, listed price, moving average, volume)
- `portfolio` — User portfolio items (card, quantity, purchase price, condition)
- `vendor_inventory` — Vendor inventory (cost basis, listed price, pricing strategy)

## API Routes

All routes under `/api`:
- `GET /api/healthz` — Health check
- `GET /api/cards` — List cards (search, rarity, limit, offset)
- `GET /api/cards/:id` — Card detail with history + eBay listings + AI analysis
- `GET /api/prices/:cardId/history` — Price history with metrics
- `GET /api/market/movers` — Top rising/falling cards
- `GET /api/market/summary` — Market summary stats
- `GET/POST /api/portfolio` — Portfolio management
- `PUT/DELETE /api/portfolio/:id` — Update/remove portfolio item
- `POST /api/scanner/identify` — Card identification by name
- `GET/POST /api/vendor/inventory` — Vendor inventory
- `PUT/DELETE /api/vendor/inventory/:id` — Update/remove inventory item
- `GET /api/vendor/pricing-suggestions` — AI pricing suggestions

## Card Database (1M+ Target)

The admin import (`POST /api/admin/import`) imports real card data from public APIs + generated sports cards:
- **Pokemon TCG**: ~20K real cards from pokemontcg.io API (all sets, all rarities, real images)
- **Magic: The Gathering**: ~102K real cards from scryfall.com API (paginated, all sets)
- **Yu-Gi-Oh!**: ~14K real cards from ygoprodeck.com API
- **Sports Cards**: Generated cards (7 sports × sets × years × players × 12 variants) to fill gap to 1,000,000 total

Import status: `GET /api/admin/import/status` returns phase, count, totalInDb, running state.

DB indexes for performance:
- `cards_name_set_unique` (unique constraint, prevents duplicates)
- `idx_cards_momentum DESC` (market movers queries)
- `idx_cards_name` GIN tsvector (fast text search)
- `idx_cards_recommendation` (filter by BUY/HOLD/SELL)

**batchInsert bug fix**: `.returning({ id })` is used after `onConflictDoNothing()` so the actual inserted row count is tracked (not the attempted count). This ensures the 1M target loop terminates correctly.

## Commands

```bash
# Start API server
pnpm --filter @workspace/api-server run dev

# Start frontend
pnpm --filter @workspace/exp-share run dev

# Re-seed database
pnpm --filter @workspace/scripts run seed

# Run codegen after OpenAPI changes
pnpm --filter @workspace/api-spec run codegen

# Push DB schema changes
pnpm --filter @workspace/db run push
```
