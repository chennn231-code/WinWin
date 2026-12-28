# WinWin App

對外唯一展示入口：[WinWin](https://chennn231-code.github.io/WinWin/)。推送 main 後由 GitHub Actions 測試、建置並發布。

本目錄包含 WinWin（高齡支持照顧系統）的 React／Vite／TypeScript Prototype，以及為 migration history 與相容性保留的 legacy runtime。

## Canonical Prototype

目前主要展示路徑位於 `app/src/v2/`。`v2` 是技術演進 namespace，不是另一個產品；其產品語意以根目錄 `README.md`、`PLAN.md` 與 Product Decision Record 為準。

- Layer 1 — Collaboration Core：Case、Membership／Authorization、CareNeed、Care Structure、Care Update、Question、Action、Assignment、Acceptance、Completion 與 Timeline。
- Layer 2 — Care Continuity Application：Interruption Scenario、Occurrence、Coverage、Care Gap、Derived Care Backup Plan、Backup Action 與 Re-analysis。

Layer 2 沿用 Layer 1 authority semantics。Care Gap 與 Derived Care Backup Plan 是 derived results。`COVERED` 只表示目前資料有 matching accepted arrangement，不保證人員到場或服務成功。

Frozen WinWin Usability Prototype v1 的基準 commit 是 `145b0c8b7c2e887e76ab946f313e315728f6eb34`。目前可描述為 moderated usability testing ready，不是 Production ready、臨床驗證或正式長照資格判定工具。

## AI boundary

AI Care Draft 是 deterministic mock：整理照顧敘述並產生可編輯草稿，必須經使用者確認。目前沒有外部生成式 AI inference Production deployment，也不由 AI 自主判斷風險或做醫療決策。

## Legacy runtime

`app/src/auth/LegacyRoutes.tsx`、`app/src/components/LegacyBoundary.tsx` 與未置於 `src/v2/` 的早期頁面仍由 routing/tests 或歷史相容性使用。本輪未證明它們 unreachable，因此不得因名稱或舊品牌敘事而刪除。`app/engine/coverageEngine.ts` 與相關 tests 同樣保留為既有 runtime contract。

## Prototype / Production boundary

- Prototype 主要使用虛構、in-memory 資料；前端 guard 不是 Production security boundary。
- Supabase migrations 001–010 保留完整歷史鏈；009／010 提供 WinWin authority foundation direction。
- 正式 content persistence、完整 Production RLS／RPC enforcement、真實 multi-account E2E 與 formal cutover 尚未完成或未正式證實。
- `.env.local` 不得進 Git；前端不得使用 service-role key、資料庫密碼或其他 secret。

## Commands

```bash
npm install
npm run dev
npm run typecheck
npm test
npm run build
```

開發伺服器預設為 `http://localhost:3000`。環境變數範例見 `.env.example`。

## Historical deployment note

Repository 內的舊部署 URL、舊 Production branch 敘述與早期 Supabase 遠端驗證紀錄，只能視為歷史 evidence；不得據此宣稱目前 Production cutover、完整安全 enforcement 或正式照護服務已完成。

## 本機真實瀏覽器驗收

執行 `integration/release.acceptance.mjs`、`integration/release.reassignment.mjs` 或 `integration/coreCollaboration.local.mjs` 前，請先設定 `WINWIN_PLAYWRIGHT_MODULE` 為已安裝 Playwright 的 `index.mjs` 絕對路徑。未設定時腳本會在建立測試資料前停止。瀏覽器可由 `WINWIN_BROWSER_EXECUTABLE` 指定。驗收僅適用於獨立的本機虛構資料環境，輸出須指定新的證據目錄。
