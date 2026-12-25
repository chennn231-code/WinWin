# WinWin 真實雙帳號協作核心版本交付

交付日：2026-12-08（Asia/Taipei）。主專案：`/Volumes/WinWin Recovery/care-continuity-mvp-engine-implementation`。

本輪核心流程已整合並通過真實隔離後端與獨立瀏覽器驗收。本機入口已啟動：

**http://127.0.0.1:5190/winwin/core**

## 操作方式

1. 使用兩個不同瀏覽器或 Chrome 的不同設定檔，分別作為 A、B。多個同一設定檔視窗會共用登入，不能當作雙帳號隔離。
2. A、B 各自註冊虛構帳號，完成「確認建立我的 WinWin 身分」。測試環境自動確認信箱，這不是實際電子郵件送達或信箱所有權驗證。驗收程序使用的隨機密碼不保存、不輸出；人工操作請自行建立虛構帳號。
3. A 在工作區展開「建立新個案」，輸入個案稱呼。進入個案，在「協作者」輸入 B 的電子郵件送出邀請。
4. B 更新工作區，閱讀分享範圍並接受邀請，再進入「分享給我的照顧紀錄」。B 不因此獲得個案基本資訊或成員管理權限。
5. A 發布照顧更新，填寫情況與來源；從該更新建立問題；在「建立並指派工作」選擇問題、輸入工作並選擇 B。
6. B 更新資料，分別按「接受工作」、「開始工作」，填寫處理結果再「完成工作」。A 更新資料查看結果，原問題仍保持待確認。
7. A 在問題表單另行確認解決或重新開啟，保留確認說明與歷史。雙方可看各自獲准的時間軸及責任歷史。
8. A 在協作者的「變更存取權限」確認撤銷；B 再次讀寫遭拒。未完成工作結束舊責任、標示需重新指派；A 可選具有效權限者重新指派。已完成歷史保留。
9. 重新整理或登出再登入，仍可讀取已正式保存且目前有權限的資料。

邀請七天有效，協作權限至邀請送出起九十天。此為既有 BASIC_COLLABORATOR/1 的有限期權限實作，未修改該 profile。新操作全部透過同一套既有 Identity／Membership／Grant 與 Action RPC，核心不依賴情境分析。一般操作不需要輸入 UUID。

## 本輪功能與設計

- 沿用修正後的共享 Auth mutation 協調器；登入、註冊、登出、目前身分及明確首次設定。
- 個案原子建立及建立者授權保全，工作區持久化發現。
- 電子郵件邀請既有已完成設定帳號、個人邀請匣、接受、撤回、過期與撤權提示。
- Care Update 作者身分、來源、發生時間及伺服器發布時間；CASE_SHARED 閱讀範圍。
- Question 建立、明確解決確認、重新開啟及不可改寫的確認歷史；版本衝突檢查。
- 工作關聯問題、有效協作者選擇、指派／接受／開始／完成分開，保存處理結果。
- 既有撤權與重新指派閉合規則，原責任及後繼責任歷史保留。
- 單一繁體中文產品入口、手機／桌機導覽、欄位標籤、原生驗證、送出鎖定、空白／載入／成功／失敗／重試狀態。
- 伺服器每次重新授權；安全函式空 search_path，新增資料表不向客戶端直接開放且具 RLS／FORCE RLS。
- 操作編號與伺服器 receipts 處理重送；瀏覽器只保存操作編號及雜湊，不保存照顧內容或密碼。

## 實際驗收結果

- `acceptance/results.json`：真實本機 Supabase Auth、Postgres、PostgREST；A／B／C 三個帳號。獨立 Chrome contexts 的 A 桌機與 B 手機完整成功流程，並交換視窗尺寸驗證 A 手機問題確認及 B 桌機結果閱讀。
- 真的經過有效期的邀請，接受回傳 `WINWIN_INVITATION_NOT_ELIGIBLE`；撤回邀請連直接呼叫既有接受 RPC 也遭拒；重複接受只形成一組成員與權限。
- C／冒用 A 身分遭拒，B 無法讀取另一個未分享個案、無法取得 CASE 基本資訊；新增受保護表無直接客戶端存取。
- 四個同時更新請求只形成一筆更新；同一工作指派編號重送只形成一筆責任。過時工作轉換與問題版本遭拒。
- 瀏覽器模擬「伺服器成功、回應中斷」，按「重試剛才操作」後仍只有一筆工作；Auth 延遲登入期間強制 focus／visibility 與第二次表單送出，只送出一筆登入請求。
- 撤權後後續讀寫拒絕；未完成責任結束、重新指派保留兩段歷史且重送不重複。已完成責任保留。刷新及雙方登出再登入後資料存在。
- `unit-results.json`：915／915 測試通過，0 失敗；包含既有 Auth race 修正版測試及現有功能回歸。
- `typecheck.log`、`build.log`：TypeScript 與 production build 通過。`diff-check.log` 為空，差異格式檢查通過。
- `migrations.json`：25→26 升級保留 70 張原有 public 表的所有資料及所有原授權／責任函式；全新 26 個 migration 建立成功，兩者函式一致，兩者均用真實 Auth/API 完成建立及讀寫。
- `migration-manifest.log`：原有 25 個 migration 未變，新增一個 migration，完整 26 檔 SHA-256 檢查通過。
- `preservation.json`：859 個原檔基準；只變更核心路由、核心樣式、manifest 三檔，其餘 856 檔原樣保留、無缺檔。其他相關專案未被覆蓋。HEAD、暫存區及原有未提交成果保留。

截圖位於 `acceptance/`：`desktop-completed-question-open.png`、`mobile-completed-history.png`、`mobile-owner-question-confirmed.png`、`desktop-collaborator-results.png`、`mobile-revoked.png`。皆為虛構資料；截圖不含密碼。桌機／手機皆檢查無水平溢出；`/v2/prototype` 瀏覽器 smoke 與既有競賽／授權測試保留。

## 重啟及重跑

先啟動既有 Docker。以下指令從 USB 主專案執行；不讀應用程式 `.env`，不連遠端：

```sh
node app/integration/coreCollaboration.setup.mjs
node app/integration/coreCollaboration.serve.mjs
```

本機後端設定及資料庫專案為 `/private/tmp/winwin-core-local-20261208`，API 僅在 `127.0.0.1:59921`；前端僅在 `127.0.0.1:5190`。測試資料在 Docker volume；一般停止後再啟動可保留，不要對此審閱環境使用 `--no-backup` 或 reset。setup 會拒絕覆蓋不同設定／不同 migration 的既有本機專案。

停止前端後可重跑以下指令（瀏覽器驗收使用 5190 埠）：

```sh
node app/integration/coreCollaboration.local.mjs
node app/integration/coreCollaboration.migrations.mjs
bash scripts/verification/verify-migration-manifest.sh
npm --prefix app run typecheck
npm --prefix app run build
```

瀏覽器驗收預設使用本機既有 Chrome 及 Codex runtime 的 Playwright；可用 `WINWIN_PLAYWRIGHT_MODULE`、`WINWIN_BROWSER_EXECUTABLE` 指定其他已安裝路徑。migration 驗證另外使用 597xx 埠並只清理自己的暫時專案。測試端點檢查不允許遠端替代。

## 未完成與下一階段

本輪指定的隔離雙帳號核心流程沒有尚未解除的阻礙。這次完成的是可操作的隔離核心版本，整個專案仍以 2026-12-15 完整交付為目標，未自行縮減其他需求。

公開交付前仍需依完整專案規格驗收實際寄信／確認 callback、密碼重設與帳號恢復、正式營運設定、系統層級 Session 撤銷保證及部署環境。這些不以本機 Auth 自動確認測試代替。現有展示、歷史 runtime 與競賽功能保留；本輪沒有宣告所有既有實驗頁均已產品化。

若下一階段要公開部署或變更遠端資料庫，需要另行指定目標環境／專案及明確授權新增 migration、寄信與 callback 設定及部署操作；本輪沒有進行這些外部變更，也沒有付費服務或 App 商店提交。
