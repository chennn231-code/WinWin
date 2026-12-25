# Action Responsibility UI Contract V1

## Scope

既有 `/experimental/care-updates` 加入明確重新指派與按需責任歷史。`VITE_ENABLE_WINWIN_SLICE_1H=false` 為預設；父頁仍要求 1B、1C，接受／開始／完成仍由 1D／1E／1F 各自控制。未新增 migration、RPC 或權限捷徑。

## Authority And History

只有明確結束且未完成週期可向既有候選 RPC 查詢。沒有預選協作者，候選必須是伺服器提供的具體 Identity／Membership；最終授權、版本、原週期及唯一後繼均由伺服器重驗。UI 不樂觀改寫目前協作者。

歷史由使用者展開時讀取，須通過目前獨立讀取權限。顯示協作者快照、具體 Membership、指派者 Identity／Membership 識別與伺服器階段時間、結束理由。沒有指派者姓名快照時不推測姓名。舊週期歸屬與時間不改寫。

## Retry And Isolation

sessionStorage 僅保存 `key`、`cycleId`、`expectedVersion`、`assigneeIdentityId`、`assigneeMembershipId`。範圍是 Account／選定 Identity／Case／Action，不以目前 leaf 分割。保存失敗不送出命令；同步防止重複點擊。

回應不確定時只能以原 predecessor、target、version、key 重試，不能改選另一人。重新整理即使讀到新 leaf，仍保留原嘗試，依伺服器回執取得同一結果。確定拒絕後才清除嘗試並重新讀取候選。

登出或切換帳號清除嘗試及候選／歷史／錯誤；失效 generation 的 mutation、候選或歷史回應不得回填。歷史讀取失敗清除舊列表並提供重試，不展示底層錯誤或 proof。

## Exclusions

沒有活動週期接管、自動替補、撤銷 UI、衍生 gap 自動修復、完整 Membership／Relationship／自然到期結束整合、Question resolution 或 Production rollout。
