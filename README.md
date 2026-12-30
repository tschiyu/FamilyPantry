# 日常食庫 V3.0.0

以手機為主的繁體中文家庭庫存 App。前端使用原生 HTML、CSS、JavaScript，GitHub Pages 發佈網站，Supabase 負責 Email 登入與 PostgreSQL 資料。家人使用同一個網址，各有自己的密碼。


## V3.0.0 首頁與操作介面

- **今日首頁**：登入或開啟本機體驗時預設進入首頁，顯示午晚餐一鍵推薦、庫存摘要、效期提醒、待採買、今日四餐、常吃料理及最近異動。
- **一鍵推薦**：依已儲存的家庭偏好（人數、菜湯數、時間、庫存模式）快速配菜，未設定則使用預設 2 大 2 小、3 菜 1 湯、40 分鐘內、只用庫存。條件不足時可調整，無須自動改為採買模式。
- **首頁摘要**：庫存計算未過期且數量大於零的同名同分類品項；效期提醒計算符合提醒範圍的批次（含過期）；採買數與採買頁一致。常吃料理從最近最多 120 筆料理紀錄統計。
- **今日菜單**：點餐別可安排、查看、編輯及核對烹調；每週菜單、預留與整週採買功能沿用。
- **操作入口**：底部改為首頁、庫存、＋、食譜、採買。中央＋統一提供新增單筆、批次新增、常用食材、分肉／分裝與新增採買。
- **相容性**：維持既有家庭 JSON、Supabase SQL、登入及備份格式，首頁只讀取現有資料；不新增資料表。

## 延續 V2.3.0 功能

- 每週菜單：以週一至週日為一週，支援早餐、午餐、晚餐、宵夜。每餐可設定日期、人數與最多 6 菜 3 湯，從食譜庫手選或自動配菜。也能把配好的菜單直接排入行事曆。可安排未來 180 天，最多保留 420 個行事曆項目，可編輯、改期與取消。
- 食材預留：未完成的今日及未來餐點，按日期與四餐順序分配有效庫存；考慮食用日期與效期，數量可核算的批次不會被重複分配。未換算的包裝／只記有無列為待確認，不保證足量。普通配菜、自動換菜與用庫存組菜優先使用未預留的精確庫存。手動扣量可能影響已安排的餐點時會提醒，庫存仍可更新並重新試算。取消、完成或過期未完成的計畫會釋放預留。
- 整週採買：整合該週未完成的需求、已預留數量、確定缺少數量及待確認份量；較早日期的安排優先使用庫存。可複製缺料或加入既有採買清單，同單位需求不重複新增。購買清單中的食材未入庫前不算庫存；取消計畫後已加入的採買項目需人工核對。
- 每日料理紀錄：確認煮過後儲存實際料理日期、餐別、人數與操作者，已完成的行事曆餐點不再預留庫存。也能補記自家料理而不扣庫存。保留最近 120 筆料理紀錄。
- 家庭料理評分：每位登入成員可對料理評 1～5 星或取消自己的評分，家人平均分數會影響配菜排序。本機體驗以單一評分者紀錄。評分上限 2,000 筆。
- 減少重複：沿用家庭偏好 0／3／7／14／30 天，降低近期煮過或相近日期已安排料理的推薦順位；仍可手動選取，沒有完全禁止重複。
- 沿用 V2.2.0 的批次新增、常用品項、開封、位置、同名合併、自訂照片、復原，以及 300 道離線食譜。菜單完成與扣庫存及料理紀錄可在最近一次復原時一起還原。


## 記錄食材

新增庫存預設「只記有沒有」，填好品名就能儲存。要記數量也可以照自己的習慣使用包、盒、袋、片或其他單位。單位留白時顯示「份」。現有資料保留原單位，不需重登。

## 找菜與規劃整餐

- 預設會把已登記的「有」與未換算的包裝納入庫存配菜。食譜標明「有食材」時，建議用量供參考，仍需自行判斷手邊份量。
- 想確認份量時再勾選「只選確定足量」。系統會合計整餐需求，排除無法核實用量的組合。
- 已知庫存確實不夠時，庫存模式會避開該組合，可補買模式會列出實際差額。過期、用完和日用品一律排除。
- 食譜庫內建 300 道料理。「用庫存組菜」與庫存自動配菜也能使用既有的食材搭配做法。

## 烹調與採買

- 煮完可直接選「還有」或「用完」。有多包時填用掉幾包，預設保留。可換算的批次則預填建議扣量，確認後才更新。
- 可選填包裝換算。例如雞蛋每盒 10 顆、蝦仁每包 250 克、鮮奶每瓶 950 毫升。依效期優先使用，同效期先用散裝，剩餘數量分開保留。
- 相同食材已在採買清單且包裝無法換算時，不再重複新增。按「買好了」可改用實際購入的包裝。已有「只記有沒有」的補貨項目，買回來直接標記「有」。

## 升級

先匯出 JSON 備份。由新版發行包執行 update.bat，沿用 GitHub、Supabase 設定及原庫存。無須執行新的資料庫遷移。建議家人一起重新整理到 V3.0.0，確保所有家人使用一致的介面及功能。

## 食譜庫

按「食譜 → 食譜庫」瀏覽全部 300 道。支援蔬菜、蛋豆、肉類、海鮮、主食與湯品篩選，搜尋菜名或食材，也能只看現有庫存足夠的品項。食譜庫採用主畫面設定的人數，獨立於自動配菜的時間與缺料條件。

V1.1.1 新增的 42 道菜和 22 道湯，食材份量與步驟為本專案重新編寫。食譜展開後可點「料理靈感」查閱食譜自由配、愛料理或 Cookpad 原頁。參考頁配方可能不同。所有料理皆能離線瀏覽，外部參考頁需連網。自動配菜依偏好與庫存挑選有限組合，不保證窮舉全部排列。

要讓系統精算時，可以選用重量或容量。白飯指熟飯，白米指生米。料理時間不含預先吐沙、解凍等準備工作。兩人份的做法請隨人數調整加水量，逐項核對實際食材與份量。

## 先試用

首次使用食譜請參考 ZIP 內的 FamilyPantry_V3.0.0_Guide.pdf。升級時先匯出 JSON 備份，建置和更新流程沿用 V1.0.2。

解壓完整 ZIP，雙擊 web/index.html，或用獨立的 FamilyPantry_V3.0.0_Demo.html。請用一般瀏覽器開啟，檔案預覽器可能不執行 JavaScript。範例從 13 項庫存開始，日期按第一次使用的當天計算。點右上人像可以清空、重載、匯出及匯入。此模式只存目前瀏覽器。更換網址、移除網頁資料或使用無痕模式都可能失去資料。

## 一次性設定

### 1. GitHub

1. Windows 安裝 [Git for Windows](https://git-scm.com/download/win)，使用預設的 Git Credential Manager。初次授權可能需在瀏覽器登入 GitHub。安裝 [Python 3.10 以上](https://www.python.org/downloads/windows/)，勾選加入 PATH。用 py -3 --version 或 python --version 確認版本。無須額外安裝 Python 套件、Node.js 或 Supabase CLI。
2. 建立或開啟 [tschiyu/FamilyPantry](https://github.com/tschiyu/FamilyPantry)，預設分支 main。可先勾 Add README，勿放其他專案。請使用支援 Pages 的帳號與倉庫可見性。網站檔案可公開讀取，勿把個資或密碼放入專案。
3. Repository → Settings → Pages → Build and deployment → Source 選 GitHub Actions。若空倉庫暫無此選項，先新增 README 建立 main，或上傳後再開啟並重跑工作流程。
4. 確認 Actions 已開啟。一般網址為 https://tschiyu.github.io/FamilyPantry/ ，若使用自訂網域請以實際 Pages 網址為準。建議用專屬網域或只放可信專案的 GitHub 帳號，避免同來源其他網頁讀取登入資訊。

### 2. Supabase

1. 在 [Supabase Dashboard](https://supabase.com/dashboard) 建立專用 Project，妥善保存 Database Password。保持 Data API 啟用且 public schema 可供 API 使用，勿公開 pantry_private。無須手動建表或執行 SQL。
2. Authentication → Providers / Sign In → Email，開啟 Email + Password、允許新使用者註冊，建議保留 Confirm email。密碼至少 8 個字元。Authentication → URL Configuration，把 Site URL 和 Redirect URLs 都設為完整 Pages 網址，包含倉庫路徑與最後的 /。若有其他正式網域也需加入。
3. **寄信必做**。Supabase 內建寄信限組織團隊成員。家人要收驗證信及重設密碼信，請在 Authentication 的 Emails / SMTP Settings 啟用 Custom SMTP，填入已驗證寄件者、SMTP Host、Port、Username、Password，依郵件服務商要求完成寄件網域驗證。使用預設驗證及重設範本，先對家人的實際信箱測試寄送。不要為了寄信把家人加為專案管理員。若沒有 SMTP，無法保證一般家庭信箱能收信。關閉驗證也無法解決忘記密碼寄信。
4. Project → Connect 或 Settings → API Keys，取得 Project URL 與 Publishable key。只用 sb_publishable_ 開頭的金鑰。勿使用 secret key 或 service_role。
5. Project → Connect → Session pooler → URI，使用連接埠 5432。複製完整連線字串，把 [YOUR-PASSWORD] 替換為資料庫密碼（不保留方括號），只對密碼做 URL 編碼。例如 @ 變 %40，# 變 %23，% 變 %25。可使用本機 PowerShell 的 [uri]::EscapeDataString() 處理，請勿把密碼交給網路編碼服務。結尾加 ?sslmode=require。不要使用 Transaction pooler 的 6543，也不要在此填入家庭登入密碼。

### 3. GitHub 填三個欄位

Repository → Settings → Secrets and variables → Actions。前兩項在 Variables → New repository variable，第三項在 Secrets → New repository secret。使用 Repository 層級，不要放在 Environment。

| 位置 | 名稱 | 範例格式 |
| --- | --- | --- |
| Variables | SUPABASE_URL | https://PROJECT_REF.supabase.co |
| Variables | SUPABASE_PUBLISHABLE_KEY | sb_publishable_... |
| Secrets | SUPABASE_DB_URL | postgresql://postgres.PROJECT_REF:ENCODED_PASSWORD@aws-0-REGION.pooler.supabase.com:5432/postgres?sslmode=require |

主機以面板複製值為準，請勿照抄範例。三個值須屬同個專案。前兩項在網頁可見，第三項只在資料庫部署步驟讀取。限制 main 寫入者，審查工作流程與 SQL，勿執行陌生人提供的更新包。

### 4. 如果遇到 Expected origin

雙擊 `check_origin.bat`，按 Enter 檢查預設目錄。這個動作只讀本機 Git 設定。Fetch 與 Push 都應指向 `github.com/tschiyu/FamilyPantry`。支援一般 HTTPS、帶 GitHub 使用者名稱的 HTTPS、GitHub SSH，以及同一倉庫混用 HTTPS 與 SSH。工具會隱藏網址中的登入資訊。

- 顯示 PASS 時，再雙擊 `update.bat`，按 Enter、Y、Enter。PASS 僅表示倉庫網址相符，尚未驗證遠端連線與權限。
- 若指向其他倉庫、沒有 origin 或格式不符，請保留原目錄。執行 `update.bat`，按 Enter，確認新目錄後輸入 F 並按 Enter，再輸入 Y 並按 Enter。新目錄為 `D:\_GitHub_Owner_WorkSpace\_FamilyPantry_Github_clean`。原目錄及其未推送內容不會移入。下次更新請在第一個提示輸入這個新路徑。
- 若新目錄已存在，請在第一個提示直接輸入先前成功使用的目錄，或另一個全新路徑。看不懂的 Git 網址不要自行覆寫，請勿分享含密碼或 Token 的網址。

### 5. Windows 一鍵上傳

1. 先建立 GitHub 倉庫，依上方設定 Pages、兩個 Variables 與一個 Secret。將完整 ZIP 解壓到例如 `D:\Release\FamilyPantry_V3.0.0`。請把發行包和 Git 工作目錄放在彼此以外的位置。
2. 雙擊解壓根目錄的 `update.bat`。在 Git working directory 按 Enter 採用 `D:\_GitHub_Owner_WorkSpace\_FamilyPantry_Github`。也可輸入另一個專用路徑。首次可用新路徑或空目錄，工具會建立本機 Git 工作目錄並設定 origin。已有 clone 則檢查來源與推送網址。
3. 核對 `https://github.com/tschiyu/FamilyPantry.git` 及 main，輸入 Y 後按 Enter。其他輸入均取消。第一次可能需要在瀏覽器授權 GitHub。工具同步遠端、核對版本及檔案、更新清單內的檔案、移除已追蹤的舊版 tools/update.sh、提交及一般推送，最後比對本機和遠端提交編號。
4. 若已安裝並登入 GitHub CLI，會自動追蹤 deploy.yml 對應的執行結果。否則 Windows 會開啟 [Actions](https://github.com/tschiyu/FamilyPantry/actions)。確認 Family Pantry 的 build、database、deploy 都成功，再核對實際網站網址。GitHub 建議避免透過 Pages 傳送密碼，正式登入站的選用設定請見建置手冊第 8 頁。
5. 僅需同步時，在解壓目錄的 PowerShell 執行 `.\update.bat --sync-only`，按 Enter 再輸入 Y。只抓取及快轉，不複製發行包、不提交、不推送。同版或較舊版本不會重複上傳。若只調整過 GitHub 設定，可到 Actions → Family Pantry → Run workflow 選 main 重新部署。
6. 若遠端不符、工作目錄有修改、本機提交超前或分歧、已發佈 SQL 被改動，工具會停止。請先用 git status 和 git log 檢查並備份修改。若提交成功後因授權失敗未推送，先確認該提交及 origin 正確，排除權限問題後在該 Git 工作目錄執行 `git push origin main`。請勿強制推送。
7. 要更新版本，請從新版發行包執行。請勿只複製批次檔或把整包解壓到 Git 倉庫。新版可覆蓋清單內已提交的自訂內容，更新前請先比對及備份。

## 全家開始使用

1. 第一位成員按「建立帳號」，完成 Email 驗證後登入，填暱稱，選「建立家庭」。新家庭沒有範例。點右上人像 → 成員與邀請 → 產生新邀請碼，複製給一位家人。
2. 其他人各自用 Email 註冊，登入選「加入家庭」貼上邀請碼。邀請碼 24 小時內使用一次，下一位需再產生。若誤按建立家庭，管理員目前無法自行離開或轉讓，請勿替每位家人各建立一個家庭。
3. 每個帳號可加入一個家庭。所有成員可共同編輯、匯出資料，管理員另可邀請、移除、改名、手動備份、還原及匯入。一般成員可退出。移除不會刪掉對方先前已匯出的檔案。
4. 右上人像可改密碼、登出、立即同步。忘記密碼從登入頁寄連結，於瀏覽器開啟郵件連結，設定新密碼。公開網址允許其他訪客註冊並建立自己的家庭，未取得有效邀請碼無法加入你的家庭。可在全家完成註冊後到 Supabase 關閉新註冊，日後有新成員再開啟。

## 操作要點

- 庫存。中央 ＋ 新增，點品名修改或刪除，± 調數量。預設只記有沒有，另可記數量。包裝換算與低庫存門檻均選填。效期是本機日曆日，預設提前 3 天在 App 顯示，支援 0 至 90 天，無背景推播。
- 採買。相同品名、分類、單位、單件克數和管理模式的批次合計未過期庫存，低於或等於最大門檻時提示補貨。可另外新增清單。買好確認入庫，留意不同效期分批。複製清單會附庫存充足的品項。
- 食譜。選午餐或晚餐，使用「只用現有庫存」或「可補買食材」規劃一餐。內建 210 道家常菜、90 道湯，依食材名稱、數量、時間與偏好搭配，無需外部 AI 服務。
- 份量。每餐可指定 0～6 菜、0～3 湯，至少一道。小孩按半份估算，時間上限套用於每道料理。水、油、鹽、胡椒視為常備。各料理按人數估算，不隨菜色數量縮減，開煮前可先評估全餐份量。
- 庫存。只計未過期食材，日用品不計入。請用清楚的品名，未收錄的別名可能無法配對。無法換算的項目會標示已有，數量不保證足夠。庫存不足不會自動切換成可補買。
- 採買。整餐合計後列出缺額，加入採買會抵扣同品項可換算的數量。購物清單不會自動刪除舊菜單的缺料。請在「買好了」確認入庫。
- 重新查看。午餐及晚餐各保留最近一組至目前分頁，重新載入及登出後會清除。按「複製菜單」可留存。兩餐各自計算，沒有預扣庫存；確認一餐後可重開另一餐核對新餘額。
- 扣庫存。點菜名看作法，煮好後在整餐用量下方核對，按確認才扣除。先用快到期的批次，部分使用已知規格時保留剩餘數量。也可展開「自己煮的菜」貼上雞蛋 2 顆、鮭魚 1 片等內容。多批同名、單位不符需手動核對。
- 分肉。輸入新購入的總克數和每包克數，餘量另成一筆。此功能會新增庫存，已入庫原料請先調整原紀錄，避免重複。
- 本機轉雲端。先在體驗版清空範例、建立自己的庫存，再匯出 JSON。由管理員在雲端匯入。匯入會取代全家資料，非合併。

## 同步、備份、更新

- 每次寫入帶家庭 ID 和版本號。背景通常每 15 秒讀取新版本，對話框、分裝表單及部分輸入時暫停。版本過期會拒絕寫入並重讀，請核對後再操作。網路錯誤時先確認資料，避免重複入庫。
- 每次資料變更前保留快照，最近 20 筆，另保留最近 5 筆手動備份。還原也先留一份。快照與主資料都在同一個 Supabase 專案，無法抵禦整個專案被刪除。建議定期匯出 JSON 到私人磁碟，勿推到 GitHub。備份僅含庫存、採買、提醒與最近異動，不含登入帳號、密碼或成員。每家庭以一份 JSON 管理，前端上限約 850 KB。
- 後續新版本解壓到新資料夾，雙擊新版 update.bat，按 Enter 使用預設路徑，再按 Y。若完全無異動，不製造空提交，需要重新部署時在 Actions → Family Pantry → Run workflow 選 main。
- 開啟時及每 5 分鐘檢查版本，有新版可點提示重新載入。請先儲存手上的修改。變更 SMTP、網域、資料庫密碼或金鑰仍需更新對應設定。
- 若曾直接改過已提交的程式，新版會取代清單中同名檔案，請先比對。若直接在 GitHub 修改 main，推送後也會自動部署。回退前端時只還原 web 變更，以新 commit 送出，保留歷史 migration。

## 開發與排錯

Node.js 24，於解壓根目錄執行下列指令。無環境變數時 build 為本機體驗。若需雲端測試，先以環境變數設定 SUPABASE_URL、SUPABASE_PUBLISHABLE_KEY，並在 Supabase 加入本機 redirect。請勿將資料庫密碼放到網頁。

    npm ci --ignore-scripts
    npm test
    npm run build
    npx --yes http-server dist -p 8080 -c-1

開啟 http://localhost:8080/ 。web/core.js 是庫存、配對、備份驗證邏輯，web/app.js 是互動及 Auth，web/style.css 是版面，tools/build.cjs 產生 dist 與固定版本 SDK。新資料表與函式調整請在 supabase/migrations 新增依序遞增的 12 至 14 位時間戳 SQL，例如 202701010001_add_note.sql，勿修改已部署的 SQL。SQL 以同一 transaction 套用，不要自行 COMMIT。新檔記得加入 tools/release-files.txt。調版時一併更新 .family-pantry、package.json、package-lock.json、web/config.js、update.bat 及 scripts/release.py 的 VERSION。維護者確認發行內容後執行 python scripts/release.py --seal 更新 release.json。使用者只需執行 update.bat。

| 現象 | 檢查 |
| --- | --- |
| push 被拒絕 | GitHub 登入、origin、main 權限及 workflow 寫入權限。憑證問題排除後可再次執行。 |
| build 失敗 | 兩個 Repository variables 名稱與內容，確認金鑰以 sb_publishable_ 開頭。 |
| database 失敗 | Secret 是完整 Session pooler URI，密碼編碼、專案代碼、5432 與資料庫網路允許清單正確，專案未暫停。 |
| deploy 失敗或 404 | Pages Source 已選 GitHub Actions、方案支援、分支 main、網址末尾有 / 。 |
| 收不到信 | 檢查 SMTP 寄件者驗證、垃圾信、寄信限制、Auth Logs 及 Redirect URLs。 |
| 找不到 pantry | 確認 database Job 成功、Data API 啟用、public 可見、網頁與資料庫對應相同 Supabase 專案。 |

參考文件：[GitHub Pages 工作流程](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [Supabase 連線](https://supabase.com/docs/guides/database/connecting-to-postgres) · [寄信設定](https://supabase.com/docs/guides/auth/auth-smtp) · [金鑰](https://supabase.com/docs/guides/getting-started/api-keys) · [登入](https://supabase.com/docs/guides/auth/passwords)
