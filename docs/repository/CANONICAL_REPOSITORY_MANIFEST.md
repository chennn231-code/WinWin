# Canonical Repository Manifest

日期：2026-09-18
基準：`0e9925735ac08cc2efdfcea6c971e18dbcb87493`

本 manifest 以 dependency 與 publish purpose 分類 current tracked tree 與 local-only artifact 類別。逐檔 machine inventory 可由 `git ls-files`、`git ls-files --others --exclude-standard` 與 `git ls-files --others -i --exclude-standard` 重建；下表以同一角色、依賴與處置的 bounded path group 記錄。

| Path / bounded group | State | Classification | Canonical role / dependency | Action | Publish decision / evidence |
|---|---|---|---|---|---|
| `README.md` | tracked | current | public entry / Root Authority | keep current | publish |
| `PLAN.md` | tracked | current | canonical plan / Root Authority | keep current | publish |
| `docs/project-status/WINWIN_CURRENT_STATUS.md` | tracked | current | current snapshot / Root Authority | keep current | publish |
| `PROJECT.md` | tracked at baseline | legacy | old Backup Heart authority; no references found | remove from root; retain in Git history | exclude current tree |
| `MVP_SPEC.md` | tracked at baseline | legacy | old Backup Heart MVP authority; no references found | remove from root; retain in Git history | exclude current tree |
| `.gitignore` | tracked | current | precise generated/cache boundary | keep | publish |
| `docs/README.md` and section indexes | added/current | current | canonical navigation and evidence boundaries | add/rewrite | publish |
| `docs/winwin/WINWIN_PRODUCT_DECISION_RECORD_*` and amendment | tracked | current governance | approved Layer 1/Layer 2 interpretation | keep current | publish |
| `docs/winwin/WINWIN_PRODUCT_DEFINITION_BOUNDARY_V1.0.md` | tracked | frozen historical governance | clarified by approved amendment | keep with historical interpretation | publish with amendment |
| Other `docs/winwin/WINWIN_*` | tracked | current or dated evidence | design reviews, plans and closure reports | keep with status labels; not root navigation | publish; not all are current truth |
| `docs/architecture/V2_*` | tracked | historical technical design | migration/runtime/design dependency | keep with historical namespace note | publish |
| `docs/requirements/V2_*` | tracked | design draft | permission/governance review | keep with draft label | publish |
| `docs/research/*.md` | tracked | research/design evidence | supports Prototype; not clinical proof | keep; use research index | publish |
| `docs/research/虛構家庭照顧案例.docx` | tracked | canonical fictional source | Human-confirmed fictional Scenario／Functional Validation material; SHA-256 `2e2a984745438c469f7f04e4331397543c6ded88f3287c2bd2ba21d7166ab072` | preserve byte-identical; Case 3 duplication remains unchanged | publish; not usability, clinical or Production evidence |
| `docs/research/existing-solutions/**` | tracked | historical research | public-source comparison, not exhaustive validation | keep with boundary | publish |
| `docs/ux/**` | tracked | current/historical design | user flow and design drafts | keep with UX index | publish |
| `docs/usability/README.md` | added | current | Freeze and evidence boundary | add | publish |
| `docs/verification/**` | tracked | dated evidence | scoped engineering reports | keep with verification index | publish |
| `docs/project-status/2026-08-23-*`, `WINWIN_RELEASE_READINESS.md`, `WINWIN_TECHNICAL_HANDOFF.md`, `WINWIN_CORE_PHASE_4_*` | tracked | historical status/evidence | dated checkpoints; not current status | keep, interpret through current status | publish outside primary navigation |
| `docs/schema-history/**`, `docs/sql-drafts/**` | tracked | explicit history/draft | schema provenance and reproducibility | keep historical | publish |
| `docs/specs/**` | tracked | historical product specs | earlier model, not current authority | keep with historical interpretation | future archive candidate |
| `prototype/README.md` | tracked | historical prototype note | prototype provenance | keep pending dependency review | historical label review |
| `app/src/v2/**`, `app/tests/v2*.test.ts` | tracked | current Prototype | WinWin Prototype implementation/tests | keep; do not global rename | publish |
| Legacy routes/components, early pages and non-v2 contracts/tests | tracked | legacy runtime with dependency | routing, compatibility and tests | keep; runtime migration review required | publish as technical debt |
| `app/engine/coverageEngine.ts` | tracked | contract dependency | earlier Coverage Engine/tests | keep pending migration review | publish |
| `app/dist/**`, `app/tsconfig.tsbuildinfo` | local ignored | generated | `npm run build` regenerates `dist`; TypeScript regenerates build metadata; package scripts and `app/vercel.json` do not require committed copies | remain ignored | exclude generated output |
| `app/.env.example` | tracked | current | public variable names only | keep | publish |
| `app/.env.local` | ignored | secret-capable local config | local runtime only | remain ignored | exclude |
| `supabase/migrations/*` (001–010) | tracked | migration history | immutable ordered schema history | keep unchanged | publish |
| `supabase/tests/**`, `scripts/verification/**` | tracked | verification | structural/invariant evidence and runners | keep | publish |
| `supabase/.temp/**`, `.branches/**` | ignored/local | cache/local metadata | Supabase CLI state | remain ignored | exclude |
| `supabase/seed.sql` | tracked | frozen legacy fixture | historical fixture, not current authority | keep with warning | publish |
| `tools/winwin/foundation/**` | tracked | current Foundation | contracts, schemas, tests, read-only verifier | keep | publish |
| Canonical Competition Markdown (8) | tracked | current source/reports | narrative/evidence synchronized; technical release-candidate documentation | keep current | publish |
| Canonical Competition Python (2) | tracked | current tooling | deterministic generation/assembly; generator preserves fixed local cover and uses runtime temp | keep current | publish |
| `competition/fontconfig-winwin.xml` | tracked | tooling config | render cache config | XDG cache; no bundled font binary | publish |
| `tools/generate_winwin_*.py` (2) | local ignored | unreviewed tooling | audience/formal generation | retain locally; review input/output contracts before any forced add | exclude pending separate review |
| Competition DOCX/PDF (4) | local ignored | formal deliverables | cover+body release candidate passed technical QA; body-only pair superseded | preserve locally; final submission remains Human-controlled | precisely ignored; excluded from public repository by data-minimization decision, not QA failure |
| `competition/source/official-cover.pdf` | local ignored | immutable cover source | extracted from pre-existing formal artifact first page; exact raster match verified | preserve locally for submission generation | precisely ignored because it contains Competition identity data |
| Superseded Competition reports/tooling (6) | local ignored | historical/intermediate | replaced by canonical reports and generation path | preserve until separately approved cleanup | precisely ignored; exclude |
| Competition QA/render/tmp/LibreOffice/font-test paths | ignored | generated/temp/cache | local QA and copied fonts | remain ignored | exclude |
| `/tmp/`, `/output/`, `__pycache__/`, `.DS_Store` | ignored | generated/temp/cache | local output | remain ignored | exclude |

## Safety conclusions

- No runtime or migration file is deleted or renamed in this pass.
- Root legacy authorities are removed only because repository search found no reference and Git history preserves exact content.
- App build output and TypeScript build metadata are not tracked, are reproducible from package scripts, and are not required by the checked-in Vercel rewrite configuration.
- Canonical public-safe Competition source/tooling has Human approval for the public repository. The formal cover and DOCX/PDF passed technical QA but are intentionally excluded to minimize public identity data. Final Competition submission approval remains Human-controlled.
- Official-rule compliance claims that were not independently reverified still require final confirmation against the official Competition material.
- The canonical fictional source contains three unique cases; duplicated Case 3 is provenance-preserved duplication, not a fourth case or additional evidence.
