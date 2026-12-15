# 專案 Agent 約定

## Project 共通遵守原則

### 優先使用 Python 作為執行任務的script

- 一律用 `uv` 管理 Python 套件與執行：`uv run python ...`、需要一次性套件時 `uv run --with <pkg> python ...`；固定依賴用 `uv add` 寫入 `pyproject.toml` / `uv.lock`。不要裸`python`、不要 `pip install` 到系統環境。
- Windows 底下用 `uv run python` 執行 inline script（`python -c "..."`）或需要印中文/Unicode 到stdout 的 script 時，預設 console 編碼（cp950/cp1252）會讓 `print()` 中文字噴`UnicodeEncodeError`，或讓 subprocess 子行程的輸出被吃掉/亂碼。統一在指令前加`PYTHONIOENCODING=utf-8`：

```bash
PYTHONIOENCODING=utf-8 uv run python -c "print('中文測試')"
PYTHONIOENCODING=utf-8 uv run python src/some_script.py
```

會呼叫 subprocess 的 script 也要把 `PYTHONIOENCODING=utf-8` 塞進子行程的 `env`，不能只設在外層。

### 若需要安裝與執行npm, bash, ndoe 等Python以外指令時

- **不要在本機（Windows 主機）執行 npm / pnpm / pip 安裝**，會污染工作樹並導致 git commit 失敗。需要安裝套件、跑瀏覽器或編譯時，改在 WSL 的 Claude-code-cli 容器（wsl docker exec -it Claude-code-cli bash）內，於 /root/<專案目錄>/ 建立目錄進行；結果用 docker cp 取回 tmp/。

### 暫存檔與腳本歸位

- 暫存 / 一次性產物一律放 repo 根目錄 `tmp/`（已 gitignore），依目的建立子目錄管理（例：`tmp/view_migration_20261013/`、`tmp/xml_parsing/`）。
- 可重複使用的程式碼放 `src/`（ETL / library）或 `scripts/`（操作腳本），依用途建子目錄；不要散在 root。
- 一次性 throwaway 腳本（hardcode 路徑、做完即棄）放 `tmp/<目的>/`，不要留 root 的 `_tmp*`。

### 輸出格式（chat 回覆與 markdown 文件皆適用）

- 標示「介於兩數字間」的範圍時，用 `~` 符號，且 **`~` 前後都必須留一個空白**，
  否則 viewer 會把成對的 `~` 解析成刪除線，閱讀體驗很差。
  - 對：`6 ~ 8 成`、`2.7 ~ 3.0%`、`+131% ~ +752%`、`約 ~ 45%`
  - 錯：`6~8 成`、`2.7~3.0%`、`~45%`（`~` 緊貼數字/文字）
- 既有 markdown（`doc/` 等）若發現無空白的 `~` 範圍，微調時一併修正。

### Commit Messages

Follow the structure defined in [_framework/COMMIT_MESSAGE_data_template.md](_framework/COMMIT_MESSAGE_data_template.md) (title line, 🎯 核心功能, 📂 修改檔案清單, 🔍 技術細節, 📊 影響範圍, ⚠️ Breaking Changes, 🎉 Summary) when writing commit messages for this repo. Requires the `_framework` submodule to be initialized (see Environment Setup above) — it lives in the submodule, not the repo root, because a root-level `COMMIT_MESSAGE*.md` is easy to accidentally `.gitignore`.

- **機敏資料檢查（每次準備 commit message 前必做）**：對所有 staged files 與任何不被 ignore 的 files 先做 PII / 機敏資料檢查（可用 `git diff --cached`、`git status --porcelain` 確認範圍），避免機敏資料被寫進 commit message 或被 git trace：
  - PII：姓名、手機、Email、身分證 / 員工編號、地址、credential（key / token / 密碼 / 連線字串）。
  - BU 財務數字：營收、成本、毛利、預算、預測等具體金額與比率。
  - 發現機敏資料時：**不要 git commit**，並提醒開發者要先處理（從 staged 內容移除、改寫成不具機敏性的描述，或將該檔案移出追蹤範圍）後再重新 commit。

- **PowerShell 內建別名不能當自訂函式名**：`R`（Invoke-History）、`Rd`（Remove-Item）、`Rp`（Remove-ItemProperty）等。
  曾因函式名取 `R` / `Rd` / `Rp` 而清空 `export.ts`、`tool.ts`、`run-export.ts`。自訂函式一律加前綴（如 `Invoke-Xxx`），
  動手前先 `Get-Alias <名稱>` 確認；寫檔前先確認有 git 可還原。
- **`core.autocrlf=true`，工作樹原始碼為 CRLF**：用字串取代 / 正則比對前，先把換行正規化（`-replace "`r`n","`n"`），
  寫回時再還原 CRLF，否則比對不到或整檔換行被改。
- **PowerShell 5.1 `Set-Content -Encoding utf8` 會寫入 BOM**（`package.json` 會因此解析失敗），且經 PowerShell 寫入含中文的 shell 腳本
  會損毀編碼。寫檔改用 Write 工具，或 `[System.IO.File]::WriteAllText(path, text, (New-Object System.Text.UTF8Encoding $false))`；
  shell 腳本內避免中文檔名，改用 ASCII 別名。
