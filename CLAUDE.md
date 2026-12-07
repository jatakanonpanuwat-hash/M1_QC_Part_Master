# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Pastmaster Web replaces the Excel workflow for the QC "Part Master" form SP-QC-295B: one form per Part, Part codes `G{group}-{run}` (e.g. `G1-5`, `G2-12`) numbered automatically per group, expiry = Start + 180 days. UI text and code comments are in Thai; keep that convention. `docs/ARCHITECTURE.md` and `README.md` (both Thai) are the team's reference: read them before larger changes.

## Commands

There is no test runner and no linter configured. Type-check the frontend with `npx tsc` (tsconfig already sets `noEmit`).

```
# backend (http://localhost:5000)
cd backend && npm install && npm run dev       # nodemon; ignores data/ uploads/ build/
npm run seed:sample                            # 2 sample Parts (backend must be running)
npm run seed -- --file <json> [--clear] [--url http://host:port]
npm run import:xlsx -- --dir "<Partmaster/data folder>"   # Python + openpyxl → scripts/part_master_seed.json

# frontend (http://localhost:5173/pastmaster/, proxies /pastmaster/api → :5000)
cd frontend && npm install && npm run dev
npm run build                                  # outputs to ../backend/build (served by backend at /pastmaster/)
```

`run-dev.bat` at the root starts only the frontend.

## Architecture

**Two storage modes, selected automatically** (`backend/src/config.js`, `USE_DB`). With `DB_USER` and `DB_NAME` set in `.env`, the backend uses MariaDB (tables are created on startup by `src/db/schema.js`). Without them, it keeps everything in RAM (`src/db/memory.js`) and flushes it to `backend/data/store.json` every 3 seconds when something changed. Every function in `src/models/` must implement both modes. A new table needs entries in both `schema.js` and `memory.js`.

**Backend wiring.** `index.js` → `src/server.js` (store → DB/schema → listen) → `src/app.js`. Each `src/routes/*.js` exports a factory that takes `{ requireAdmin, requireEditor, auth }` and returns an `express.Router`; register new ones in the `ROUTES` list in `app.js`. `src/config.js` is the only place that reads `process.env`.

**Auth** (`src/auth.js`): anyone can read. Writes need `requireEditor` (logged-in Editor/Admin) or `requireAdmin`. If there are no users and `ADMIN_SECRET` is unset, the app runs in "open mode" and anyone can edit. An `x-admin-secret` header that matches `ADMIN_SECRET` always grants admin; the seed scripts use this. The frontend mirrors this through `useAdminSecret` / `AdminSecretField` on edit forms.

**Domain invariants:**
- The DB column/key `g1_no` holds the Part code for **all** groups (a legacy name). Do not rename it: FKs and existing data depend on it. The API exposes it as `part_no` + `group_no`.
- Part status is computed from `expire_date` in **two places**: `backend/src/models/parts.js` and `frontend/src/app/lib/dates.ts`. Change both together.
- Part Name must be unique within a group (`UNIQUE(group_no, part_name)`) but may repeat across groups.
- `frontend/src/app/lib/` (dates / validation / sheet) holds spec-defined logic. Validation in `lib/validation.ts` mirrors the backend. `lib/sheet.ts` fixes the paper form at 14 rows (header + items + blanks + Part-code row).
- Deletes are soft (trash, with restore and purge via `services/trashPurge.js`). Mutations write a log entry (`models/logs.js`).

**Base path `/pastmaster/`** is hard-coded in three places that must change together: `frontend/vite.config.ts` (`base` + proxy), `frontend/src/app/routes.tsx` (`basename`), and `backend/src/config.js` (`BASE`).

**Frontend:** React 18 + react-router 7 (`createBrowserRouter` in `routes.tsx`), Tailwind 4, `motion` for animation (shared timings in `lib/motion.ts`). All API calls go through `request()` in `utils/apiClient.ts`, which prefixes the base and attaches the token. Put new endpoints there and their types in `types/part.ts`. `PartSheetForm` renders the SP-QC-295B paper as an editable form (used by `PartFormPage` for create/edit/copy via `?copy=`). `PartSheet`, `SheetPreview` and `components/print/*` render the read-only version.

**Printing** uses the browser's `window.print()` and CSS in `styles/app.css`. The page is A4 landscape (`@page`). `.no-print` hides elements when printing, `.pm-print-only` / `.pm-screen-only` switch content between paper and screen, and `.pm-print-doc` / `.pm-print-page` style the document. `PrintPage` (`/print`) builds list or forms documents and takes deep-link query params (`tab`, `select`, `layout`, `zoom`, `autoprint=1`, `view=doc`). It records each print through `logPrint()` → `/api/print-history`.
