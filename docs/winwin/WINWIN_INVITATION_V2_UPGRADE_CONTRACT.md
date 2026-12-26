# WinWin V2 邀請與既有協作者升級契約

狀態：Claude 已複核五項設計阻擋關閉；第一輪 V2 邀請資料庫已實作並通過隔離本機驗收，見 `docs/reports/invitation-v2-local/README.md`。尚未正式部署，未接 UI／工作婉拒；既有使用者不自動補權。依據 `WINWIN_ACTION_DECLINE_WITHDRAW_PROPOSAL_2026-12-25.md` 末段決定整理。既有 29 個 migration 不改寫。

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

## Claude 審查後的必要補充

本節優先於前文概略描述；資料庫層的實作與本機驗收結果另見交付報告，工作婉拒與 UI 仍未實作。Claude 在拋棄式 PostgreSQL 16 套用既有 migration 的相容調整版（移除該版本不支援的 MAINTAIN 權限），以臨時 V2 替身驗證既有接受邏輯；這些是設計風險實驗，不是 V2 正式 SQL 或本機驗收證據。

### 後端分流與不可變證據

V2 以新 RPC 處理預覽、提案與接受。不可變證據明列 `intent`：`NEW_COLLABORATOR` 或 `UPGRADE`。UPGRADE 必填 `target_membership_id`、來源 V1 `invitation_id`／formation 與其精確 Grant／Relationship；來源須確為該 Identity、Case、Membership 的已接受 BASIC_COLLABORATOR／1，且提交與接受時仍有有效完整來源路徑。沒有這類來源的人（包括既有建立者）不能走升級。

UPGRADE 接受時必須仍是同一目前有效 Membership；不得新建成員、改綁世代或轉為新協作者邀請。NEW_COLLABORATOR 則不得攜帶升級來源，接受時若已有目前有效 Membership 就拒絕，不自動當成升級或加入既有成員。兩種 intent 都納入 V2 請求與證據雜湊，前端不能靠改 payload 切換。

舊 `winwin_propose_invitation` 維持只收 V1；舊接受 RPC 遇到 V2 必須拒絕或導向同一個 V2 核心驗證器，不能保留泛用新建 Membership 的旁路。V1 驗證器仍只接受版本 1；V2 使用獨立 profile／驗證器及 terms_hash、request_hash、proposal_hash 公式。V1 三種雜湊的欄位集合與計算方式完全凍結，不加入即使為 null 的新欄位。

### 預覽與提出者路徑

後端產生不可變預覽證據與 preview_id，綁定登入帳號連結世代、提出者、精確收件者、Case、intent、目標 Membership／來源 formation、完整條款及所選 authority_grant_id／Relationship／Membership。預覽有效十五分鐘；不產生邀請、接受或權限。前端逐字傳回原始時間字串，不經 JavaScript Date 轉換或裁切微秒。

送出必須在十五分鐘內，按該預覽的 server time 驗證九十天參與上限、七天邀請上限及所有授權／成員上界。以上限制由新 V2 RPC 強制執行，不只是 Core 的預設。送出及接受都重新驗證同一份完整提出者 Grant 路徑；若失效、換世代或期間不相容就拒絕，不改選 resolver 的另一條路徑、不調整已展示的時間。接受仍受邀請原 expires_at 約束，十五分鐘只限制預覽到提案的時間，不另縮短已送出的邀請期限。

### 有效 V2 去重與撤銷

UPGRADE 的 relationship_type 與 purpose 只能從來源 V1 formation 帶入，前端不可指定。每個精確 Membership 同時最多一份目前有效 V2，去重不可只看 purpose。已撤銷或結束的 V2 不因舊期間重疊永久阻擋新的明示同意；新操作仍須有目前有效來源 V1、同一 Membership 及目前提出者路徑。非邀請來源 Relationship 衝突繼續保守拒絕，V1 的衝突規則不在本次變更。

單獨撤銷 V1 或 V2 Grant 不會順帶撤銷另一份；「停止協作」仍走整個 Membership 撤銷，不能讓 UI 誤稱只撤一份 Grant 已終止全部存取。接受去重、Grant 撤銷和成員結束在既有 Case-first 穩定鎖順序下串行驗證，避免並行建立兩份目前有效 V2。

### 原因的資料隔離與啟用順序

原因分類與說明另存獨立 private 表，只由專用授權投影函式取得；不要把原因加入會被 `to_jsonb(h)`／`to_jsonb(a)` 整列輸出的歷史或工作欄位。一般事件、活動、稽核、收據與 mutation 回傳只含結束類型與識別碼，不保存原始原因或「是否填寫說明」旗標。原因存取另有受限稽核，不透過一般個案 API 開放。

V2 邀請畫面須等婉拒後端、受限讀取與 UI 全部完成並通過驗收後才啟用；先建 schema 不等於先向使用者開放。RECORD 範圍收件者的邀請個案識別沿用不透明 Case ID，不額外洩漏個案名稱。

### 增補驗收與既有限制

| 情境 | 預期 |
| --- | --- |
| 升級提案後撤銷／替換目標 Membership | 接受拒絕，絕不新建或改綁 Membership |
| 沒有有效 V1 formation 升級；NEW 接受時已有成員 | 都拒絕；兩種 intent 不互轉 |
| 直接以舊 propose／accept RPC 送 V2 | 不能繞過新版驗證；直接 V2 超九十天／七天亦拒絕 |
| 預覽逾十五分鐘，或時間被截掉微秒 | 提案拒絕；要求重新預覽，不默默正規化成另一條款 |
| 提出者多條 Grant，預覽所選路徑後來失效 | 不改用另一條仍有效路徑，提交／接受拒絕 |
| V1 凍結 | 保存升級前 V1 三種雜湊樣本並逐一重算相等，待接受邀請仍成功 |
| 變更 purpose 嘗試第二份 V2；並行接受兩份 V2 | purpose 由後端固定；每 Membership 只一份目前有效 V2 |
| V2 Grant 單獨撤銷而 V1 仍有效 | 可新提案與明示接受，舊 formation 不覆寫；V1／Membership 期限不變 |
| 原因側漏 | 一般讀者擷取完整個案、歷史、活動及收據 API 回應，測試分類、原因字串與有無說明旗標均不存在 |

Claude 另指出 V1 的既有限制：撤銷協作者後，在舊關係原期間內重新邀請，可能提案成功而接受被舊重疊 Relationship 擋下。先列為已知限制，修正需另案決定，不在 V2 靜默放寬 V1。婉拒後是否改以 Identity 而非精確 Identity／Membership 排除同人，也屬另一項產品規則；本契約維持既有已決定的精確鍵，不將審查建議當作使用者新授權。

## 複核完成與第一輪實作邊界

Claude 已唯讀複核契約修訂與腳本修正，五項設計阻擋關閉；沒有另行重跑本機測試。另補下列實作必要條件，並納入邀請層驗收：

1. 沒有 V1 來源、直接以 V2 加入的人，在 V2 Grant 單獨撤銷後，須先停止整個 Membership，再以 NEW_COLLABORATOR 明示重新邀請；已撤銷 Membership 的舊 V2 關係不得阻擋這條新版流程。不可因此變更 V1 舊接受規則。
2. 提案成功但回應遺失時，同 key 同內容即使超過十五分鐘，也應在目前身分及授權檢查通過後先回傳原收據，再對真正新提案檢查預覽到期；每個 preview_id 最多產生一份提案。不同 key 不得重複消耗同預覽，換內容須衝突。
3. V2 的收回邀請、收件清單與接受前收回檢查必須完整接線。收回與接受使用同一鎖順序，競爭只有一方成功；已收回的邀請不可形成授權。不得沿用只查 V1 表的舊實作。

第一輪僅實作資料庫 V2 預覽、提案、接受、收回與隔離本機驗證，先不接 UI、不開放婉拒。交付包含新增 migration 雜湊與原 29 檔不變證據、V1 三種雜湊比對、所有邀請層驗收及三類並行紀錄：兩份 V2 同時接受、接受同步撤權、接受同步收回。原因側漏留待工作結束功能實作時驗收。上述資料庫範圍已完成本機驗收，詳見交付報告；工作婉拒、原因側漏與 UI 仍是後續範圍，不能由資料庫驗收推定通過。
