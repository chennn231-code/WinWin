# WinWin 2026 NTIN-SCIC B 組交付說明

## 提交狀態

**RELEASE CANDIDATE — HUMAN REVIEW REQUIRED**

正式 release candidate 保留既有封面 1 頁，並合併正文 15 頁，總頁數 16 頁。封面不計入正文頁數；正文頁碼為 1–15。尚需 Human Review 後才能宣告可提交。

## 正式檔案

- `WinWin_B組_創業實作營運計畫書_正文15頁.pdf`：正文恰為 15 頁。
- `WinWin_B組_創業實作營運計畫書_正文15頁.docx`：可編輯正文來源檔。

上述正文-only 檔案是較舊中間交付，本輪不建議追蹤；正式候選檔為：

- `B_馬偕醫護管理專科學校_先吃飯再解決問題.docx`
- `B_馬偕醫護管理專科學校_先吃飯再解決問題.pdf`

## 輔助檔案

- `PAGE_MAP.md`
- `SOURCES.md`
- `FACT_CHECK_REPORT.md`
- `COMPETITION_COMPLIANCE_CHECKLIST.md`
- `VISUAL_QA_REPORT.md`

## 重要限制

- WinWin v2 是使用虛構資料的 in-memory Frontend Prototype，並非正式上線產品。
- Phase 3 的 CareNeed、Care Structure、explicit Primary Caregiver、Scenario Coverage、Derived Care Backup Plan、Backup Action、Acceptance、Re-analysis、Resource Direction 與 Completion Note，只描述 repository 中可驗證的 Prototype 能力。
- AI Care Draft 現為 deterministic mock；人工確認後仍不寫入正式 Care Update。
- 2026-09-18 本輪可重跑工程證據為 App 32 個 test files、389 tests、0 failures，typecheck 與 build PASS；Foundation 662／662 PASS。Production-local 驗證為 `BLOCKED / INSUFFICIENT_EVIDENCE` (`CONFIG_RESERVATION_CARDINALITY`)，不代表 Production failure，也不等於使用者、照護、臨床、資安或 Production 成效。
- 正式檔案使用既有封面頁作為不可變的合併來源；正文為 15 頁，總頁數 16 頁。
- Care Backup Plan 為動態推導的 Prototype plan，並非 production 持久化、正式醫療／長照照護計畫或具法律效力文件。
- Resource Direction 只提供進一步了解的資訊方向，不代表即時名額、資格、額度、核准或服務可取得性。
- 商業模式、合作對象、pilot 與效益皆標示為假設或規劃中。
