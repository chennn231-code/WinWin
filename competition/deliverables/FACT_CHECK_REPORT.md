# Fact Check Report

## 核心結論

- 未加入不存在的使用者人數、測試回饋、訪談、合作、營收、付費客戶、市占、醫療成效、AI 準確率、政府認證或正式部署。
- 正文將 WinWin v2 定位為使用虛構資料的 in-memory Frontend Prototype。
- Phase 3 的 CareNeed、Care Structure、Primary Caregiver、Scenario Coverage、Derived Care Backup Plan、Backup Action、Acceptance、Re-analysis、Resource Direction 與 Completion Note，以目前 source 與 tests 為準，不再列為純未來規劃。
- CareNeed 與 Action 明確分離；CareNeed 是持續照顧需求，Action 是協作／備援任務。
- Coverage 正式 Prototype 狀態維持 `COVERED`、`UNCONFIRMED`、`UNCOVERED`、`UNKNOWN`，並另行處理 temporal uncertainty；未創造 risk／resilience score。
- Care Backup Plan 是由 Scenario、Visible CareNeeds、Occurrences、Coverage results 與 Current Backup Actions 動態推導的 Prototype plan；未宣稱正式持久化或具醫療、長照、法律效力。
- Resource Direction 僅是資訊方向，未推論資格、名額、額度、核准或即時可取得性。
- AI Care Draft 正確描述為 deterministic mock 草稿流程；需人工修改與確認，且目前不寫入正式 Care Update。
- Supabase／authority 僅描述為已有 migration 與本機驗證基礎；未描述為 v2 已部署 Production。
- 商業模式、pilot、合作與預期效益均明示為假設、規劃中或待驗證。

## 本次重跑證據

- 日期：2026-09-16（Asia/Taipei）。
- App regression：32 個 test files、389 tests、0 failures。
- Foundation default suite：662／662 PASS，0 failed，0 skipped。
- TypeScript typecheck、Vite production build、security／authorization regression：PASS。
- AI boundary：13/13 PASS；`app/src/v2/ai/**` 未因 Phase 3 改動。
- Migration 001–010 unchanged。
- 限制：工程測試不等於真實使用者可用性、照護成效、臨床有效性、Production 安全或法規符合性。

## Claims requiring caution

1. 「照顧連續性」與「家庭韌性」是產品價值方向，不是已證實成效。
2. 「中斷情境＋時間化需求＋Coverage＋責任確認」是組合差異假設，不是臺灣第一或唯一。
3. 人口與政策資料支持需求背景，不可直接換算成可取得市場規模。
4. 長照3.0 只作政策方向對照；WinWin 未取得政策認證、補助或正式合作。
5. Repository 同時保留 WinWin v2 與「備份心」歷史資產；正文以現行 WinWin Prototype 為主，僅將歷史 Coverage／Scenario 基線作技術脈絡，不將兩者混為同一正式產品版本。

## Older-document reconciliation

- 較舊計畫書與狀態文件曾將 Care Structure、CareNeed、Care Backup Plan 或 re-analysis 描述為未來能力；Phase 3 source 與 tests 證明它們已在 in-memory Prototype 實作，因此正文改為「Prototype 已實作／可展示」。
- 較舊工程數字 28 files／362 tests 與 30 files／376 tests 均為歷史證據；目前本輪驗證為 App 32 files／389 tests／0 failures與 Foundation 662／662 PASS。
- 仍保留限制：refresh resets flow、無 production persistence、無真實 multi-account／backend authority integration、無 provider directory／live availability／eligibility／capacity、CareNeed editor 非 general-purpose、recurrence 僅 ONE_TIME／DAILY、跨午夜 F06 未決、LONG_TERM 有限、無 individual Backup Actions 之外的 fallback chain。

## Identity and remaining Human checks

- 封面中團隊、學校／系科、指導老師、組別與日期來自既有正式封面，本輪不重畫或改寫。
- 正文團隊成員與分工沿用已納入的 Human-reviewed Competition source。
- 作品曾參賽／獲獎情形仍應於報名表據實填寫，本文不作推論。
