# Historical Material

本目錄隔離仍具治理、migration、runtime 或 reproducibility 價值的歷史資訊。歷史資料不是目前 WinWin 的產品 authority。

## Backup Heart legacy

舊「備份心」是 separate historical product。Root 曾包含 `PROJECT.md` 與 `MVP_SPEC.md`，兩者在 Root Authority 建立後已無 current navigation 或 runtime dependency，並於本次 canonicalization 自 root 移除。其原文仍可由 Git history 查閱：

```bash
git show 086d191abf9027d48c05e7e6b391b6adb35564a7:PROJECT.md
git show 086d191abf9027d48c05e7e6b391b6adb35564a7:MVP_SPEC.md
```

這不表示所有 Care Continuity 內容都是 legacy。Care Continuity 現為 WinWin Layer 2 application，必須沿用 Layer 1 authority semantics。

## Runtime and migration preservation

- 早期 runtime routes/components 仍可能被 routing、tests 或 Frozen Prototype 使用；未完成 dependency proof 前保留。
- Supabase migrations 001–008 是歷史鏈，009／010 是 WinWin authority foundation direction；001–010 均不得因文件 cleanup 重寫、排序或刪除。
- `docs/schema-history/` 與 `docs/sql-drafts/` 是明確的歷史／草稿區，不是 Production schema authority。
