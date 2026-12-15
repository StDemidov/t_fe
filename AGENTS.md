# AGENTS.md

## Repo layout

- Git repo root is `t_fe/` (the parent directory `/Users/stepandemidov/tishka-frontend` is just a wrapper — do all work here).
- React 18 + Vite 6. No TypeScript, no tests, no CI, no lint/typecheck scripts (`package.json` only has `start`/`build`/`preview`). Don't invent test/lint commands.
- Comments, slice names, and UI text are in **Russian**. Match that in new code/comments.

## Commands

- `npm start` — dev server on `http://localhost:3000` (`strictPort`, `host: true`).
- `npm run build` — outputs to `build/` (gitignored).
- `npm run preview` — serves the build.
- Backend is `http://localhost:8000` (see `src/utils/host.js`; prod URL `https://t-prjct.ru` is commented out). The app needs a running backend to work. Login is phone+password then TOTP/2FA.

## Architecture: FSD (migration nearly complete)

The app follows FSD: `src/app`, `src/api`, `src/entities`, `src/features`, `src/pages`, `src/shared`, `src/widgets` (untracked in git — the migration is still being committed).

- All routes live in `src/app/router/newAppRoutes.jsx` (`NewAppRoutes()` is wired into `App.jsx` under `MainLayout`). `App.jsx` only wires providers, the login branch, `Error` and `TooltipManager` — do not add routes there.
- What remains in `src/components/**`: only dormant legacy tools awaiting their own migration — `prints_base/` (База принтов) and `regroup_tool/` (Перераспределение карточек), plus their shared deps `confirm_modal/` and `dropdown_filter/`. Don't wire them into routes without asking.
- Convention files: `_STRUCTURE.js` in `entities/features/widgets`; copy `src/pages/_template/NewFeaturePage` for new pages.
- New feature imports `../../app/styles/global.css` (utility classes `.page`, `.card`, `.pageTitle`) and uses CSS Modules (`*.module.css`).
- Follow the FSD flow when adding a feature: `pages/` (thin route entry) → `widgets/` (UI blocks) → `features/` (user actions) → `entities/` (slice + api normalize).
- To surface a page in the UI, add a card in `src/pages/ToolsPage` (the dormant `regroup` card is commented out there — uncomment to re-enable). Permission-gate the card the same way the page itself does.
- Layout: `src/shared/layouts/MainLayout` (uses `widgets/AppMenu`). Login page: `src/pages/LoginPage` (rendered when there is no auth token).

## State & API

- Single store: `src/redux/store.js` with redux-persist. New `src/app/store/index.js` just re-exports it — keep it that way.
- Persist `whitelist`s matter: large server data (e.g. `ordersToProcessors.items`) must NOT be persisted (too large → `QuotaExceededError`); persist only user inputs. Respect existing whitelists.
- API client: legacy `src/utils/host.js`; new `src/api/client.js` re-exports `hostName` from it. Both inject `Authorization: Bearer <token>` from `auth.user?.token`, dispatch `clearCredentials` on 401, redirect to `/forbidden` on 403.
- Slices live in `src/redux/slices/` (app-wide legacy: `auth`, `error`, `notification`, `system`, plus `basePrints`/`regroup` for the dormant tools) and in `src/entities/*/model/` (new features). Store imports both — match whichever side you're editing.
- Daily metrics shape: legacy endpoints return comma-strings or plain arrays; rewritten endpoints return time-series objects `{'YYYY-MM-DD': number | null}`. FSD entities keep the object shape — merge/sum by date key, `null` counts as 0 (`sumDaily` in `entities/sku-metrics`, `mergeDaily` in `entities/product-card`). Don't convert them back to arrays. Date labels for charts: reformat the key (`'YYYY-MM-DD'` → `'дд.мм'`, see `AbcHeatmap`), never re-derive dates locally.
- Product page links: the product page is `/skus/:sku` (`SkuDetailPage`, param is the WB article number, not the DB id). The legacy `/vendorcodes/:id` page no longer exists — point all UI at `/skus/${sku}`.

## Styling

- Design tokens are CSS variables in `src/tokens/colors.css` (`--color-*`); `src/app/styles/tokens/index.css` re-imports it as the single source of truth.
- Legacy components use plain CSS; new FSD components use CSS Modules. Don't mix.

## HTML

- `index.html` has a `#tooltip-root` sibling of `#root` — rendered by `src/TooltipManager/TooltipManager.jsx`, required app-wide.
