# Architecture

本目錄保存 WinWin 架構設計與歷史設計審查。現行產品架構以兩層模型解讀：

- Layer 1 — Collaboration Core：Case、Membership／Authorization、CareNeed、Care Structure、Care Update、Question、Action、Assignment、Acceptance、Completion 與 Timeline。
- Layer 2 — Care Continuity Application：Interruption Scenario、Occurrence、Coverage、Care Gap、Derived Care Backup Plan、Backup Action 與 Re-analysis；沿用 Layer 1 authority semantics。

## 閱讀順序

1. [Product Definition amendment](../winwin/WINWIN_PRODUCT_DEFINITION_BOUNDARY_V1.0_CARE_CONTINUITY_AMENDMENT_2026-09-18.md)
2. [Logical Data Model](../winwin/WINWIN_LOGICAL_DATA_MODEL_DESIGN_REVIEW_DRAFT.md)
3. [Physical Data Model](../winwin/WINWIN_PHYSICAL_DATA_MODEL_ERD_DESIGN_REVIEW_DRAFT.md)
4. [Product Authorization Domain Contract](../winwin/WINWIN_PRODUCT_AUTHORIZATION_DOMAIN_CONTRACT_V1.md)

## Historical technical namespace

`V2_*` 文件與 `app/src/v2/` 是既有技術演進名稱，不是第二個現行產品。相關文件可能記錄當時設計狀態，應與目前 Product Decision Record 及 amendment 一併解讀。Migration 001–010 是不可任意改寫的歷史鏈；Production cutover 尚未完成。
