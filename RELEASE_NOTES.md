# 日常食庫 V1.0.2

- 修正 V1.0.1 未接受帶 GitHub 使用者名稱的 HTTPS 網址及標準 SSH 連接埠。
- 分開驗證 origin 讀寫網址，兩者皆須指向 tschiyu/FamilyPantry，允許不同協定。
- 新增 check_origin.bat，可離線檢查 Git 設定，隱藏登入資訊。
- 原目錄指向其他倉庫時可輸入 F 改用全新目錄，確認 Y 後才建立目錄，不修改原有 origin。
- 保留 V1.0.1 的同步、推送及部署流程，未修改 App 業務邏輯或資料庫。
