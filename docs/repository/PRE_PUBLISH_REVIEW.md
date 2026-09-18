# Pre-publish Review

日期：2026-09-18
狀態：Human Review required

Root `README.md`、`PLAN.md` 與 `docs/project-status/WINWIN_CURRENT_STATUS.md` 是 canonical authority。舊 Backup Heart root authority 已從 current root 移除並保留於 Git history。

## Required Human decisions

1. **LICENSE DECISION REQUIRED**：現有 evidence 不足以替專案選擇授權。
2. **Competition approval required**：23 個 visible untracked files 不可整批加入；formal artifacts 含 placeholder author metadata或過時工程數字，需同步後進行 visual/metadata review。
3. **Tracked generated App output**：`app/dist/**` 與 `app/tsconfig.tsbuildinfo` 是否保留需由部署/reproducibility需求決定。
4. **Repository identity**：remote/local 名稱仍含 `care-continuity`，待內容 canonicalization 完成後再另案 rename。

## Canonical fictional research source

`docs/research/虛構家庭照顧案例.docx` 已由 Human confirmation 核准並以 byte-identical copy 納入，SHA-256 為 `2e2a984745438c469f7f04e4331397543c6ded88f3287c2bd2ba21d7166ab072`。它是 FICTIONAL / SYNTHETIC RESEARCH MATERIAL，只支援 Scenario／Functional Validation。來源包含三個唯一案例，Case 3 王阿姨重複一次並原樣保留；重複不是第四個案例或額外 evidence。

`SECURITY.md`、`CONTRIBUTING.md`、`CODE_OF_CONDUCT.md` 與 `.github/**` 本輪不自動新增；它們需要實際 maintainer、support、disclosure 與 community process 決策。

## Publish blockers

- Competition artifacts not approved and contain stale/placeholder metadata or claims.
- License not decided.

這些不阻止 canonical documentation 接受 Human Review，但阻止將全部 visible untracked content 視為 publish-ready。
