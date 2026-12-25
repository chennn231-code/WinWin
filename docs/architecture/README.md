# Architecture

本目錄保存 WinWin 架構設計與歷史設計審查。現行產品邊界以 [2026-10-09 Product Boundary Decision](../winwin/WINWIN_PRODUCT_BOUNDARY_DECISION_RECORD_2026-10-09.md) 為準：

- A. WinWin Core：九項核心能力、Case 及 CareNeed／Care Structure 的照顧需求、成員與責任結構事實。
- B. Competition Demonstration Application：保留 72 小時展示及其分析／衍生結果，沿用 Core 授權與普通 Action，不作為 Core 必要依賴。
- C. Historical Runtime：非核心歷史模組先查依賴，再分階段退役。
- D. Shared Infrastructure：Auth、共用 Supabase Client、帳號對應、Core 授權、責任／稽核及既有 Migration 基礎保留。
- E. Future Development：隔離分析 model／engine、state、event 及副作用；本輪尚未開始技術隔離。

上述為產品邊界與目標，不代表現有 import、路由或共享 state 已完成分離。歷史獨立產品與競賽展示應用須依用途分別判定。

## 閱讀順序

1. [Current Product Boundary Decision](../winwin/WINWIN_PRODUCT_BOUNDARY_DECISION_RECORD_2026-10-09.md)
2. [Logical Data Model](../winwin/WINWIN_LOGICAL_DATA_MODEL_DESIGN_REVIEW_DRAFT.md)
3. [Physical Data Model](../winwin/WINWIN_PHYSICAL_DATA_MODEL_ERD_DESIGN_REVIEW_DRAFT.md)
4. [Product Authorization Domain Contract](../winwin/WINWIN_PRODUCT_AUTHORIZATION_DOMAIN_CONTRACT_V1.md)

## Historical technical namespace

`V2_*` 文件與 `app/src/v2/` 是既有技術演進名稱，目錄名稱不決定功能歸屬。相關文件記錄當時設計狀態；[2026-09-18 amendment](../winwin/WINWIN_PRODUCT_DEFINITION_BOUNDARY_V1.0_CARE_CONTINUITY_AMENDMENT_2026-09-18.md) 的兩層產品範圍解讀已被新決策取代，原文不修改。所有既有 Migration 保留，不限於 001–010；Prototype 與本機驗證不能證明 Production cutover 已完成。
