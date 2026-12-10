# Agent instructions (Codex and other coding agents)

Read **`CLAUDE.md`** first. It is the project guide: architecture, data model, payment flow, design system and gotchas. Everything there applies to you.

Current task brief: **`docs/codex/phase-4-sale-flow-receipt-sales-link.md`**. Implement exactly that scope. (Phases 2, 2b and 3 are done.)

## Hard rules

1. **Do not edit or add SQL migrations** in `supabase/migrations/`, and do not run DDL. The schema and the DB functions for this phase already exist and are tested. If you believe the schema is wrong, stop and write the problem in `docs/codex/QUESTIONS.md`.
2. **Never write to stock directly.** Stock changes only through the `record_stock_movement`, `record_manual_sale` or `adjust_stock` RPCs. Never `update product_variants set stock = …`.
3. **Money is integer kobo** end to end. Parse user input "₦7,250" → `725000` with a single helper. Never use floats for money.
4. **Secrets stay on the server.** Code using `getSupabaseAdmin()` lives in `src/server/`. Server functions in `src/lib/**` import server modules with `await import("@/server/…")` **inside** the handler (see `src/lib/admin/orders.ts`).
5. **Every admin server function uses `adminMiddleware`** and checks a permission with `can(context.admin.role, "<perm>")` (or `requireAdmin(..., perm)`). Hiding a button is not security.
6. **Preserve the design system.** Use the tokens (`ink`, `brand`, `cream`, `sand`, `hairline`, `subtle`, `font-display`, `font-serif`) and the admin primitives in `src/components/admin/` (`AdminShell`, `PageHeader`, `Panel`, `StatusBadge`, `Spinner`, `PageSkeleton`, `AdminError`). No new UI libraries.
7. **Don't invent business content** (prices, products, claims, reviews).
8. Don't touch the Paystack flow (`src/server/paystack.ts`, `src/server/orders.ts` settle logic, `src/routes/api/paystack/*`) except where the brief says so.

## Commands

```bash
npm run dev            # http://localhost:8080 (regenerates src/routeTree.gen.ts)
npx tsc --noEmit       # must be clean except the known vite.config.ts error
npx eslint <changed files>
```

`DATABASE_URL` is in `.env.local` (pooler). You may run **read-only** `psql` queries and the acceptance SQL in the brief, which runs inside `begin … rollback`.

## Done means

- Type-check and lint are clean on the files you changed.
- Every acceptance check in the brief passes.
- `CLAUDE.md` directory map and roadmap are updated for what you added.
- You give a short summary listing the files changed, anything skipped, and any open questions.
