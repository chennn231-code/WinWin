# Pre-publish Review

日期：2026-09-18
狀態：Human Review required

Root `README.md`、`PLAN.md` 與 `docs/project-status/WINWIN_CURRENT_STATUS.md` 是 canonical authority。舊 Backup Heart root authority 已從 current root 移除並保留於 Git history。

## Required Human decisions

1. **LICENSE DECISION REQUIRED**：現有 evidence 不足以替專案選擇授權。
2. **Competition submission remains Human-controlled**：Competition release candidate 已完成 evidence synchronization、cover preservation、16-page render、metadata 與 visual QA。Canonical Markdown、generation tooling 與 repository evidence documentation 可公開；封面、formal DOCX/PDF、body-only artifacts 及 superseded files 不公開。此排除是公開資料最小化決定，不是 QA failure。
3. **Generated App output**：`app/dist/**` 與 `app/tsconfig.tsbuildinfo` 目前未 tracked 且已 ignored；`npm run build` 可重建 output，checked-in Vercel config 未要求 committed `dist`。
4. **Repository identity**：remote/local 名稱仍含 `care-continuity`，待內容 canonicalization 完成後再另案 rename。

## Canonical fictional research source

`docs/research/虛構家庭照顧案例.docx` 已由 Human confirmation 核准並以 byte-identical copy 納入，SHA-256 為 `2e2a984745438c469f7f04e4331397543c6ded88f3287c2bd2ba21d7166ab072`。它是 FICTIONAL / SYNTHETIC RESEARCH MATERIAL，只支援 Scenario／Functional Validation。來源包含三個唯一案例，Case 3 王阿姨重複一次並原樣保留；重複不是第四個案例或額外 evidence。

`SECURITY.md`、`CONTRIBUTING.md`、`CODE_OF_CONDUCT.md` 與 `.github/**` 本輪不自動新增；它們需要實際 maintainer、support、disclosure 與 community process 決策。

## Publish blockers

- Competition technical release candidate 已通過本輪 Human technical review，但不等於已提交或 release；最終 Competition submission 仍由 Human 決定。
- 尚未獨立重新驗證的官方競賽規則，仍需於提交前對照官方簡章最終確認。
- License not decided.

Local official cover、formal DOCX/PDF、body-only artifacts、superseded Competition files 與兩個尚未審查的local generation tools已以 exact paths ignored，不使用 `*.pdf`、`*.docx` 或 `competition/**` 廣泛規則。Canonical research DOCX 與 public-safe Competition source/tooling 不受這些規則影響。

這些不阻止 canonical documentation 接受 Human Review，但阻止將全部 visible untracked content 視為 publish-ready。
