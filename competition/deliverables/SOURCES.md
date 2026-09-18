# 使用資料來源

## 官方競賽資料

1. 國立臺南護理專科學校（2026），《2026 全國智慧健康照護創新創業競賽活動簡章（含附件版）》：https://www.ntin.edu.tw/upload_data/news/52817/2026%E5%85%A8%E5%9C%8B%E6%99%BA%E6%85%A7%E5%81%A5%E5%BA%B7%E7%85%A7%E8%AD%B7%E5%89%B5%E6%96%B0%E5%89%B5%E6%A5%AD%E7%AB%B6%E8%B3%BD%E6%B4%BB%E5%8B%95%E7%B0%A1%E7%AB%A0_%E5%90%AB%E9%99%84%E4%BB%B6%E7%89%88.pdf
2. 國立臺南護理專科學校（2026-09-01），競賽開放報名公告：https://www.ntin.edu.tw/news_detail.aspx?id=52817

## 政策與人口資料

3. 國家發展委員會（2024），《中華民國人口推估（2024年至2070年）》及發布說明：https://www.ndc.gov.tw/nc_8456_38548
4. 衛生福利部（2025），〈卓揆：2026年「長照3.0」計畫上路〉：https://www.mohw.gov.tw/cp-7177-82813-1.html
5. 衛生福利部（2026），〈出席「2026健康台灣樂齡論壇」開幕：啟動長照3.0〉：https://www.mohw.gov.tw/cp-2704-85340-1.html
6. 衛生福利部統計處，高齡及長期照顧統計專區：https://dep.mohw.gov.tw/DOS/cp-5223-62358-113.html

## Repository 核心證據

- `README.md`
- `PLAN.md`
- `docs/project-status/WINWIN_CURRENT_STATUS.md`
- `docs/project-status/WINWIN_RELEASE_READINESS.md`
- `docs/winwin/WINWIN_PRODUCT_DEFINITION_BOUNDARY_V1.0.md`
- `docs/research/evidence-map.md`
- `docs/research/existing-solutions/v2-competitor-evidence-review-2026-08-24.md`
- `docs/requirements/V2_PRODUCT_GOVERNANCE_PERMISSION_MATRIX_DRAFT.md`
- `docs/architecture/V2_DOMAIN_MODEL_DESIGN_REVIEW_DRAFT.md`
- `docs/architecture/V2_LOGICAL_DATA_MODEL_DESIGN_REVIEW_DRAFT.md`
- `app/src/v2/pages/PrototypeAICareDraftPage.tsx`
- `app/src/v2/pages/PrototypeCoverageScenarioPage.tsx`
- `app/src/v2/pages/PrototypeCareStructurePage.tsx`
- `app/src/v2/pages/PrototypeBackupPlanPage.tsx`
- `app/src/v2/pages/PrototypeSupportDirectionsPage.tsx`
- `app/src/v2/scenario/careNeedModel.ts`
- `app/src/v2/scenario/careStructure.ts`
- `app/src/v2/scenario/backupPlan.ts`
- `app/src/v2/scenario/coverageEngine.ts`
- `app/src/v2/scenario/occurrenceEngine.ts`
- `app/src/v2/scenario/temporalModel.ts`
- `app/tests/v2AICareDraft.test.ts`
- `app/tests/v2CoverageScenario.test.ts`
- `app/tests/v2CareTimeline.test.ts`
- `app/tests/v2CareStructureBackupPlan.test.ts`
- `app/tests/v2CorePhase3UX.test.ts`

## Current evidence precedence

較舊文件若仍把 CareNeed、Care Structure、Primary Caregiver、Scenario Coverage 或 Care Backup Plan 列為未來規劃，本文以 current canonical source、tests 與 2026-09-18 本輪重跑結果為準。App 32 個 test files／389 tests／0 failures、typecheck／build PASS，Foundation 662／662 PASS，Migration manifest 10／10 PASS，均只作 Prototype／foundation engineering verification。Production-local `BLOCKED / INSUFFICIENT_EVIDENCE` 不應被改寫為 Production PASS 或 Production failure。

## Fictional research source

- `docs/research/虛構家庭照顧案例.docx`：僅為 FICTIONAL / SYNTHETIC scenario source，包含三個唯一案例；重複的案例三不計為第四例。不是真實受試者、真實照顧者訪談或臨床個案。

## 競品／替代方案來源

競品功能矩陣沿用 repository 內 2026-08-24 的 evidence ledger，主要包含 Carecord、Jubo、優照護、Elite CareBridge、Connect 10、e-LCS 等官方產品頁或政府／設計研究機構案例。文件只使用公開可驗證功能，不將未公開項目推定為不存在。
