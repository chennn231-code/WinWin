# WinWin V2 邀請與既有協作者升級契約

狀態：設計審查稿，未實作、未套用資料庫；不代表授與任何帳號新權限。依據 `WINWIN_ACTION_DECLINE_WITHDRAW_PROPOSAL_2026-12-25.md` 末段決定整理。既有 29 個 migration 不改寫。

## 固定能力與相容性

| 條款 | 精確 capability／scope tuples |
| --- | --- |
| BASIC_COLLABORATOR／1 | ACTION_ACCEPT、ACTION_COMPLETE、ACTION_START、RECORD_VIEW；全部 RECORD |
| BASIC_COLLABORATOR／2 | 上述四項加 ACTION_DECLINE；全部 RECORD |

V2 仍是 CASE_SHARED 紀錄與工作協作，並非只讀自己的工作。不增加發布、提問、邀請、重派或成員管理能力。ACTION_DECLINE 只允許精確承接 Identity／Membership 婉拒自己的尚未接受週期，不構成管理權。

V1 profile 函式、定義、expansion hash、canonical terms 與既有 proposal／formation／Grant 內容保持原值。新增 V2 固定 profile 與依版本分派的驗證器；拒絕未知版本、混用版本與 expansion hash、額外欄位、重複／缺少／額外 tuple 及錯誤 scope。V1 tuple 排序與時間正規化結果須逐筆等同升級前結果。既有 V1 待接受邀請維持原條款、有效期及接受流程；不得轉成 V2。邀請檢查條件只允許兩個明列版本，不能放寬為任意正整數。

## 邀請、同意與重試

Core 將「新協作者邀請」與「為既有協作者新增婉拒能力」明確區分；既有舊呼叫未明示版本時仍走 V1，新增 V2 操作必須明示版本與完整條款。收件者畫面列出五項能力、個案識別、起訖、邀請到期、既有共享紀錄可讀的範圍，以及「接受後才新增婉拒能力」。不得以更新頁面、登入、收到邀請或管理者點升級代替收件者接受。

沿用不可變 proposal、精確收件 Identity 與 terms_hash／proposal_hash 綁定、目前帳號及 Identity 綁定驗證、原子 acceptance／formation 流程。提案只建立邀請證據，接受才建立 Relationship／Grant。不得提供繞過公開接受流程的 service-role 補權端點。不同條款使用新邀請；不能覆寫已展示或已接受條款。

提案 idempotency 仍綁定帳號連結世代、提出者 Identity、Case、精確收件者與 canonical terms；換版本即不同內容，重用同 key 必須衝突。接受同邀請重試只回傳原 formation，不新增第二份權限或延長期限；依現有授權歷史收據規則處理，不能把歷史收據當成目前有效權限證明。收回邀請與收回工作使用不同操作名稱。

## 既有 Membership 升級

只對同 Case、同 Identity 的目前有效 Membership 就地新增 V2 Relationship／Grant。必須沿用同一 membership_id，保留 V1 Grant 與原工作精確承接鍵；不能建立第二個 Membership 讓舊工作改指向新人次，也不能更新舊事實或期限。

期限預覽與最終提交分兩步：預覽在目前 ACCESS_INVITE／CASE 完整路徑下計算建議期限，使用者看到並明確送出不可變條款。接受時重新鎖定及檢查；若期間已不再相容則拒絕並要求新邀請，不能偷偷縮短已同意條款。

對 Core 的有限期限建議值：

- 起點取伺服器現在時間、所選提出者完整路徑的最新下界、既有 Membership 下界的最大值；本切片不建立未來起始的升級邀請。
- 終點取起點加九十天、所選提出者 Membership／Relationship／Grant 的所有有限上界、收件者既有 Membership 有限上界的最小值。
- 邀請到期取現在加七天與條款終點的最小值；必須晚於現在，且終點大於起點。
- 起訖全部使用半開區間；無可用區間就不產生邀請。提案、接受兩端都重新驗證完整路徑，不拼接不同 Grant 的 capability 與 scope。

預覽不保留鎖、不代表可接受承諾；提交不以目前固定「現在加九十天」覆蓋預覽。若提出者路徑有界，選定路徑不足就保守拒絕，不自動改選更寬的授權。若 Membership 在接受前失效、撤銷或被替換，不把邀請改用新 Membership；升級必須綁定預覽時的目標 membership_id，且此鍵須納入不可變證據與請求雜湊。這需要新增版本化升級證據，不可只靠前端記住目標。

若收件者沒有目前有效 Membership，應另走「新協作者」流程，不將升級邀請降級為建立成員；也不以新成員流程規避婉拒後排除同一精確承接者的規則。新協作者 V2 邀請須另明示選擇；不可把原 V1 請求靜默換版。

既有等價且重疊的 V2 formation 不重複建立；V1 與 V2 的版本差異容許同 Membership 升級，但仍依原 relationship_type／purpose 的衝突規則，非邀請來源的重疊 Relationship 不可默認放行。個案建立者不自動補權；本切片先維持既有建立者 Grant，取得管理路徑者可收回未接受工作。建立者自我升級不在此契約內，Core 原本禁止邀請自己的規則保留。

## 婉拒與收回的後續介面

這份契約不直接新增工作 mutation。後續實作採用提案已列的接受前限制、精確承接者、管理者完整重派與閱讀路徑、不可變結束事實與原子稽核。

婉拒分類必選：時間無法配合、超出能力範圍、身體或私人因素、其他、不便透露；詳細說明選填，若填寫限 1–1000 字，空白正規化為未提供。收回原因必填 1–1000 字。分類與全文都由後端依目前閱讀與管理路徑投影，不能洩漏到一般時間軸、活動、收據或錯誤訊息。一般讀者只見結束類型、操作者與時間。稽核的原始原因亦不得經一般紀錄 API 間接取得。

WITHDRAWN 後可明選同人並重新接受；DECLINED 後候選名單與直接 API 都排除上一個精確 Identity／Membership。不自動選人、不解決 Question、不改其他工作或成員存取。保留草稿另作安全狀態設計與驗收。

## 實作順序與必要證據

先審查本契約，再以新增 migration 實作固定 profile、版本化驗證／升級證據與雙版本 proposal／acceptance，接 adapter 與明示同意 UI，最後才新增婉拒／收回。每階段通過驗證後再接下一階段，不將設計稿標為功能完成。

| 驗收 | 必須證明 |
| --- | --- |
| V1 相容 | 升級前後 profile／terms／歷史資料相同；待接受 V1 正常接受；V1 仍無 ACTION_DECLINE |
| V2 嚴格驗證 | 五個精確 tuples；未知版本、重複、額外能力、錯 scope／hash 全拒絕 |
| 明示接受 | 提案／預覽不產生能力；只有精確收件者接受後生效；跨帳號與跨 Case 拒絕 |
| 有界成員 | 以少於九十天的 Membership 測試升級；membership_id、原工作、V1 Grant 與期限不變；V2 期限被限制 |
| 世代競爭 | 預覽後 Membership 結束／替換，或提出者撤權／縮短路徑，接受拒絕；不得改綁新世代 |
| 去重及原子性 | 同 key 同內容／同邀請接受重試只一筆；換版本衝突；接受競爭只一個 formation；稽核失敗全部回滾 |
| 保守衝突 | 原有非邀請 Relationship 衝突不放行；重疊 V2 不重複建立；自我邀請拒絕 |
| 存取限制 | RLS、RPC ACL、固定 search_path、應用角色禁止直接寫入；受限原因不出現在一般讀取或收據 |
| UI | V1／V2 標示、五項能力及期限、錯誤與成功焦點、純鍵盤、手機寬度；不把瀏覽器模擬當實體 Safari 驗收 |

SQL 與真實多帳號測試均使用隔離本機與虛構資料。正式部署、寄信與實體手機 HTTPS 驗收仍各自待完成。
