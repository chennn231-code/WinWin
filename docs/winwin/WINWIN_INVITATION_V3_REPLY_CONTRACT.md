# 自願問題回覆的 V3 明示同意契約（共同確認，實作驗收中）

使用者已明確同意新版邀請可在本人接受後取得自願回覆權限，保留舊邀請與既有權限不變。Claude已確認以下方向；此文件不代表新資料庫已通過驗收或已上線

- BASIC_COLLABORATOR/3 固定六項 RECORD 能力：ACTION_ACCEPT、ACTION_COMPLETE、ACTION_DECLINE、ACTION_START、QUESTION_ANSWER、RECORD_VIEW
- 新邀請最終只提供V3，V1/V2既有待接受邀請仍使用各自版本API及原條款；不批次升級、不改既有terms/hash/profile或Grant
- NEW_COLLABORATOR 需要沒有當前有效Membership，預覽日起最多90天，且不超過邀請者權限期限；邀請最多7天，預覽15分鐘
- UPGRADE 明確記錄來源版本1或2、原invitation formation、membership、relationship與grant；同意後只在該精確Membership新增Relationship/Grant，不換Membership，不改原有行。結束時間沿用原有效來源期限，不從升級日重算；原權限已失效不可升級
- 每個Membership最多一份仍有效或暫停中的V3，終止/到期後僅能以全新有效預覽與明示同意再次提出，不重用撤權前預覽
- 條款顯示個案識別、範圍、六項可做事項、開始/結束/邀請期限，並明列回覆自願、無必答/下班回覆義務、回覆不建立工作也不解決問題
- 先接受V3後再接受較舊V2升級，維持舊V2拒絕規則；UI說明已有較新的協作權限。不改寫已驗收V2函式來容納新版本
- 全部preview/propose/accept/withdraw及撤權/重試/並行採既有Case-first鎖序、精確原路徑證明、不可變證據及接受才授權；兩個不同Grant的能力不可拼接
- 問題回覆先獨立加入append-only表及RPC，不授權任何既有帳號；回覆與原來源同一路徑可讀、非提問者且持有明列QUESTION_ANSWER才可新增。已解決不可新增，重試僅回原收據，不重複建立
- 先在隔離PostgreSQL17/真實Auth驗收回覆及V3，凍結核對舊V1/V2函式與profile；遠端先唯讀盤點與備份還原驗證，未盤點前不套用migration、不執行seed/reset/repair
