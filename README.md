# WinWin（高齡支持照顧系統）

GitHub Pages 自動發布入口：[開啟 WinWin](https://chennn231-code.github.io/WinWin/)。已由 main 的 Actions 完成測試、建置與發布；服務時段制度及 Google 設定見[制度與搜尋設定驗收報告](docs/reports/service-boundaries/README.md)。

展示版無須登入，使用虛構資料，重整後重置；[展示範圍與部署驗收](docs/reports/public-demo/README.md)。

WinWin 是以高齡者／個案為中心的照顧資訊與責任協作平台。它讓照顧資訊有來源、責任有狀態、協作過程可追蹤，並能確認問題的後續處理結果。

現行產品邊界依 [2026-10-09 Product Boundary Decision Record](docs/winwin/WINWIN_PRODUCT_BOUNDARY_DECISION_RECORD_2026-10-09.md) 為準。最新實作與驗收以本頁「目前可操作版本」及接續報告為準。

目前提供兩個 HTTPS 入口：[正式驗收入口](https://chennn231-code.github.io/WinWin/app/) 連接真實 Supabase Auth／資料庫，僅供已建立的驗收帳號登入並使用虛構個案；[展示首頁](https://chennn231-code.github.io/WinWin/) 使用記憶體中的虛構資料，重整後重置。兩者的驗證證據分開

## 最新雲端發布狀態

原 Supabase 專案已恢復並部署全部 33 份 migration，加密備份經隔離還原驗證，既有資料保持不變。三個合成真實帳號的 V3 邀請、自願回覆、婉拒與重派、接受／開始／完成、獨立解決及撤權通過；1,172 項測試／90 檔、展示及正式兩份建置通過，Pages 共同發布成功

驗收期間暫停公開註冊，返回白名單僅保留正式 callback；既有帳號仍可登入。原 V1／V2 邀請及權限不被自動改寫，新邀請需本人明確同意 V3 才加入自願回覆能力

[完整部署與驗收證據](docs/reports/cloud-deployment-20261231/README.md)。一個測試信箱已完成密碼重設收信、重設與重新登入驗收；首次註冊驗證信、其他信箱收信與實體 iPhone Safari 完整操作仍待驗收，手機依使用者安排暫緩；目前正式入口仍只供虛構資料驗收，不等同正式營運或真實個案使用完成

[不需手機的補充驗收](docs/reports/nonphone-acceptance/README.md)已完成雲端字數邊界、回應遺失後去重及收回原因隱私；手機與需要本人配合的信件項目仍分開待驗

[選擇優先的操作優化](docs/reports/choice-first-20270102/README.md)：正式入口新增來源／提問選項及問題安排工作捷徑；正式與展示版的自訂草稿不會被選項無聲取代

## 歷史驗收快照 — 2026-12-25

以下保留當時紀錄，其中未完成項目以上方最新狀態與報告為準

Core 已整合帳號／信箱確認、個案與照顧需求、更新、問題後續、邀請及 Action 責任生命週期，使用同一套 Membership／Grant／RPC。12/25 已重跑既有 16 組本機帳號／瀏覽器驗收及 5 組照顧事實／自然到期驗收。重新指派的真實 UI、手機尺寸與鍵盤，以及失敗／重試安全的接續狀態見 [本輪報告](docs/reports/resumed-20261225/README.md)。

Claude 已複核本輪修正通過；正式補測後為 69 檔／974 項與 TypeScript 通過。最近一版 runtime 的 build、5 組真實重派與16 組帳號回歸通過，詳見[複核與補測報告](docs/reports/claude-review-20261225/README.md)。[婉拒／收回提案](docs/winwin/WINWIN_ACTION_DECLINE_WITHDRAW_PROPOSAL_2026-12-25.md)尚待決定，未變更授權或 migration。

開發工作區為 Downloads 副本；沒有同步桌面或 USB 原件。隔離前端由 `node app/integration/release.serve.mjs` 啟動在 `http://127.0.0.1:5192/winwin/core`，須先有既有本機驗收後端。外部寄信、實體手機與正式部署仍有獨立條件；不能把本機結果寫成全專案正式發布完成。

最新 UI／UX 已換回原始 logo，採工作優先、手機四項導覽、桌面兩欄與可放大字級。Codex 獨立驗收 979 項測試、build、16 組本機帳號回歸與 5 組重派／手機尺寸／鍵盤通過，見[UI／UX 驗收報告](docs/reports/uiux-logo-20261225/CODEX_REVIEW.md)。實體手機與正式上線仍未驗收。

## 專題簡介與目標使用者

家庭與專業照顧常由不同角色共同完成。資訊分散在訊息、口頭交接與個別紀錄中，使下一位照顧者難以確認資訊來源、尚未解決的問題、誰已接受工作及後續結果。

WinWin 協助長者／個案本人、家屬、家庭照顧者及專業人員在同一個 Case 中整理照顧需求、留下照顧更新、提出問題、建立行動並追蹤責任。協作管理者可管理參與關係，但管理能力不代表可以查看所有敏感內容。

## 產品邊界說明（2026-10-09 快照）

以下保留邊界凍結時的描述與後續規劃；其中「尚未實作／本輪不執行」代表原時點。新實作狀態與本輪授權範圍以頁首及最新報告為準，歷史 migration 與正式競賽文件仍保留。

### A. WinWin Core

核心能力：

- Care Update：照顧資訊更新。
- Question：問題建立與後續確認。
- Action：工作建立與責任指派。
- Responsibility Lifecycle：指派、接受、開始、完成與責任歷程。
- Case Membership：個案協作成員。
- Invitation：協作者邀請。
- Authorization：資料與操作授權。
- Record Visibility：最低必要資訊共享。
- Traceability：協作歷程追蹤。

Case 及 CareNeed／Care Structure 中照顧需求、成員與責任結構的事實資料保留於 Core。情境分析、Coverage Engine、Care Gap 與衍生計畫不屬於 Core。

核心語意：

- Assignment 不等於 Acceptance；Acceptance 不等於已開始或已完成。
- Action Completion 不等於 Question Resolution，必須保留 Question Follow-up。
- 已發布資訊與責任歷程保留作者、時間、來源及狀態變化。
- Membership 表示 Case 關係，不代表完整資料權限；正式操作須由完整且有效的 authorization path 通過。
- 撤權、到期或成員變更的責任處理仍屬 Core，不能隨情境分析一併移除。

### B. Competition Demonstration Application

已繳交計畫書明確承諾的 72 小時展示能力暫時保留為獨立且可辨識的競賽展示應用：

```text
CareNeed／Care Structure 事實
→ 指定照顧者 72 小時無法照顧
→ Occurrences → Coverage Analysis → Care Gap／衍生計畫
→ 一般 Action → 明確 Acceptance → Re-analysis
```

展示沿用 Core 的有效授權、一般 Action lifecycle 與可追溯語意，不建立第二套 Membership、Grant 或責任模型。競賽展示應用不得成為 Core 的必要依賴；目前程式仍有共享 state、型別及分析副作用，技術隔離需另行核准。

Coverage 的 `COVERED`、`UNCONFIRMED`、`UNCOVERED`、`UNKNOWN` 是分析狀態；`COVERED` 不保證實際到場或執行成功。Care Gap 與衍生計畫不形成新的 authority。現有其他時長情境本輪保留，不新增 Core 要求或擴充授權。

正式競賽 PDF／DOCX 及其 source／generator 本輪原樣保留。Care Continuity 的競賽承諾與一般資訊／責任延續能力須依用途區分，不只依名稱分類。

### C. Historical Runtime

Repository 仍有歷史獨立產品的舊路由、頁面、模型與情境流程，列為非核心歷史模組。它們尚未退役，也不能只因名稱或路徑直接刪除。未來先確認 Auth、Supabase Client、授權、帳號對應、歷史資料及稽核依賴，再逐步提出退役切片。

### D. Shared Infrastructure

Auth、登入回呼、共用 Supabase Client、必要帳號／Identity 對應、Core 授權 enforcement、責任歷程及 Timeline／Audit 基礎應保留。所有既有 Migration 保留原始內容與順序；歷史決策紀錄不改寫。

共用基礎設施的保留以實際呼叫與安全責任為依據，不代表沿用非核心歷史模組的產品定位。

### E. Future Development

先維持 Core 的完整協作流程與權限，再隔離 Core 對情境分析引擎的直接依賴、保留 72 小時競賽展示，最後分階段退役非核心歷史模組。持久化、Production enforcement、多帳號 E2E 及營運驗證另依核准切片推進。

本輪只更新產品治理文件，不開始 Phase 2、不修改 runtime、schema 或正式競賽文件。

## 核心流程

```text
Care Update → Question → Action → Assignment → Acceptance
→ Start → Completion → Question Follow-up
```

Case、CareNeed／Care Structure 事實、Membership、Invitation、Authorization、Record Visibility 與 Traceability 支持這個流程。Core 必須能在不啟用競賽展示應用或分析引擎時完整運作；目前尚未完成此技術驗收。

## Prototype 與 Production Boundary

現有 WinWin Usability Prototype v1 提供 Case、照顧協作、責任生命週期、Timeline、Care Structure、Invitation、多 Case 工作區、專業照顧紀錄與情境展示。它使用虛構資料與 React in-memory state，重新整理會重置；角色切換與 access guard 用於展示，不是 Production 安全邊界。

主要入口為 `/v2/prototype`，根路徑 `/` 也導向此入口。本輪不修改頁面、路由或展示流程。

Supabase migrations、RLS、RPC 及 Foundation tooling 提供後端設計與本機驗證基礎，尚不能據此宣稱 Prototype 與 Production 已完成整合。完整內容持久化、Production 授權、多帳號 Production E2E、cutover、部署／復原與正式使用者成效仍需各自的驗證證據。

## 系統與開發環境

- React 19、TypeScript、Vite、Vitest、React Router。
- Supabase／PostgreSQL authority foundation。
- Vercel SPA deployment baseline。

## AI、隱私與安全

目前 AI Care Draft 是 deterministic mock，展示「照顧敘述 → 結構化草稿 → 使用者檢視／修改 → 使用者確認」。它不會自動建立正式照顧紀錄、需求、問題、Action 或分析計畫，也沒有已部署的外部生成式 AI Production inference。

- 開發、測試及展示只使用虛構資料。
- 不以角色、職稱或 Case 關係直接推論資料權限。
- 專業服務存取受目的、範圍及有效期間限制。
- 摘要、列印及 AI 草稿不得突破來源資料權限。
- 不提供醫療診斷、處方、長照資格判定或緊急應變保證。
- 不以未驗證的風險或韌性分數取代具體照顧事實。

## 測試與目前狀態

Repository 保留 Frontend unit／scenario／authorization regression tests、Migration／RLS／RPC SQL tests，以及 Foundation contract／schema／safety verification。既有 662／662 PASS 等數字屬歷史 checkpoint，不是本輪重新執行的結果。

本輪完成 Product Boundary Freeze 文件更新，不宣稱程式分離、021C 驗收或 Production 完成。本輪未寫入既有未提交成果；保全比對發現至少三個 021C SQL 檔案與執行前內容不同，來源未知，詳見 [Current Status](docs/project-status/WINWIN_CURRENT_STATUS.md)。後續實作等待人工確認。

## Repository Structure

```text
README.md                     # 現行專案入口
PLAN.md                       # 現行範圍、優先順序及完成標準
docs/                         # 現行索引、治理決策與歷史證據
app/                          # Prototype、既有 runtime 及 tests
supabase/                     # 既有 Migration、RLS／RPC 與 SQL tests
tools/winwin/foundation/       # Foundation contracts 與驗證工具
competition/                  # 競賽 source／tooling 及受保護本機 artifacts
```

## 如何啟動 Prototype

從 Repository 根目錄執行：

```bash
cd app
npm install
npm run dev
```

依 Vite 顯示的本機網址開啟 `/v2/prototype`。Frontend 驗證指令：

```bash
cd app
npm test
npm run typecheck
npm run build
```

上述指令僅供既有開發流程參考，本輪文件更新未執行。工程 PASS 不等於 Production 或照護成效完成。

## 文件權威與歷史保留

現行產品範圍以 [Product Boundary Decision Record](docs/winwin/WINWIN_PRODUCT_BOUNDARY_DECISION_RECORD_2026-10-09.md) 為準；開發優先順序見 [PLAN](PLAN.md)，文件入口見 [Documentation](docs/README.md)。

2026-09-18 的兩層產品範圍解讀已由新決策取代。原決策、Frozen 文件、Migration、正式競賽文件及歷史驗證原文保留；仍適用的 Core 授權與責任語意繼續有效。目錄或技術命名不能單獨決定可移除範圍。
