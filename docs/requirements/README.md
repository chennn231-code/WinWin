# Requirements

本目錄保存 WinWin 的需求與治理設計。產品邊界以 [2026-10-09 Product Boundary Decision](../winwin/WINWIN_PRODUCT_BOUNDARY_DECISION_RECORD_2026-10-09.md) 為準，開發範圍與優先順序見根目錄 [PLAN.md](../../PLAN.md)。歷史 draft 及已取代的兩層產品範圍不得覆蓋新決策；原文保留。

## Current requirement principles

- Assignment 不等於 Acceptance。
- Action Completion 不等於 Question Resolution。
- Core 保留九項核心能力與 CareNeed／Care Structure 事實；情境分析、Coverage Engine、Care Gap 及衍生計畫不屬於 Core。
- 72 小時 Competition Demonstration Application 暫時保留，沿用 Core 的 Membership、Authorization、普通 Action lifecycle 與 Traceability，不能成為 Core 必要依賴。
- Care Gap 與 Derived Care Backup Plan 是 derived results。
- `COVERED` 只表示目前資料有 matching accepted arrangement，不保證實際到場或執行成功。
- Prototype guard 不等於 Production authorization enforcement。
- AI Care Draft 目前是 deterministic mock，輸出需人工確認。

`V2_PRODUCT_GOVERNANCE_PERMISSION_MATRIX_DRAFT.md` 是設計審查草稿，不是已部署 Production policy。

Historical Runtime 的非核心歷史模組需先查依賴再退役；Shared Infrastructure 的 Auth、共用 Supabase Client、授權及稽核基礎保留。Future Development 優先維持 Core、解除分析直接依賴並保護競賽展示。程式分離尚未完成，本輪不開始 Phase 2，也不改寫歷史獨立產品紀錄、Migration 或正式競賽文件。
