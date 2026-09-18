# Pre-publish Review

日期：2026-09-18
狀態：Human Review required

Root `README.md`、`PLAN.md` 與 `docs/project-status/WINWIN_CURRENT_STATUS.md` 是 canonical authority。舊 Backup Heart root authority 已從 current root 移除並保留於 Git history。

## Required Human decisions

1. **LICENSE DECISION REQUIRED**：現有 evidence 不足以替專案選擇授權。
2. **Research source required**：提供 `docs/research/虛構家庭照顧案例.docx` 的 canonical fictional source，先完成 metadata/privacy review。
3. **Competition approval required**：23 個 visible untracked files 不可整批加入；formal artifacts 含 placeholder author metadata或過時工程數字，需同步後進行 visual/metadata review。
4. **Tracked generated App output**：`app/dist/**` 與 `app/tsconfig.tsbuildinfo` 是否保留需由部署/reproducibility需求決定。
5. **Repository identity**：remote/local 名稱仍含 `care-continuity`，待內容 canonicalization 完成後再另案 rename。

`SECURITY.md`、`CONTRIBUTING.md`、`CODE_OF_CONDUCT.md` 與 `.github/**` 本輪不自動新增；它們需要實際 maintainer、support、disclosure 與 community process 決策。

## Publish blockers

- Missing canonical fictional research source.
- Competition artifacts not approved and contain stale/placeholder metadata or claims.
- License not decided.

這些不阻止 canonical documentation 接受 Human Review，但阻止將全部 visible untracked content 視為 publish-ready。
