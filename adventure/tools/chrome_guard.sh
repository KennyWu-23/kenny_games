# chrome_guard.sh：所有會開 headless Chrome 的腳本都要 source 這支，並在啟動 Chrome 前呼叫 ensure_prof。
# 為什麼：Chrome 每用一個全新的設定檔，就會用空白密碼試登入一次 Windows（事件 4625）；
#         Kenny 的 Windows 帳號 10 分鐘內失敗 10 次就會被鎖住。
# 規則：
#   1. 每個 Chrome 啟動點都用固定、重複使用的 --user-data-dir（放在 $PROF 底下，不要刪、不要每次重建）。
#   2. 每 10 分鐘最多建立 5 個新設定檔（超過就等）。
#   3. 同一個設定檔不要同時跑兩個 Chrome（r.sh 不要平行跑兩份）；要平行就各用不同的固定資料夾。
#   4. 設定檔放在 repo 外面（預設 %LOCALAPPDATA%\kenny_games\chrome_prof），不會被 commit。
PROF="${PROF:-${LOCALAPPDATA//\\//}/kenny_games/chrome_prof}"
CHROME="${CHROME:-/c/Program Files/Google/Chrome/Application/chrome.exe}"
CHROME_NEW_MAX=5; CHROME_NEW_WIN=600
ensure_prof() {
  local d="$1" log="$PROF/_new.log" lock="$PROF/_lock" i now n
  [ -d "$d" ] && return 0                                   # 已經有的設定檔：直接用，不算新建
  mkdir -p "$PROF"
  while :; do
    i=0; until mkdir "$lock" 2>/dev/null; do                # 鎖：避免同時啟動的 Chrome 一起檢查而超量
      i=$((i + 1)); [ $i -gt 300 ] && { rmdir "$lock" 2>/dev/null; i=0; }  # 鎖卡住超過約 1 分鐘：當作殘留，清掉
      sleep 0.2
    done
    if [ -d "$d" ]; then rmdir "$lock" 2>/dev/null; return 0; fi
    now=$(date +%s)
    n=$(awk -v t=$((now - CHROME_NEW_WIN)) '$1 > t' "$log" 2>/dev/null | wc -l)
    if [ "$n" -lt "$CHROME_NEW_MAX" ]; then
      mkdir -p "$d"; echo "$now $(date '+%F %T') $d" >> "$log"; rmdir "$lock" 2>/dev/null; return 0
    fi
    rmdir "$lock" 2>/dev/null                               # 等待時先放開鎖，被中斷也不會留下殘留的鎖
    echo "[chrome_guard] 10 分鐘內已建立 $n 個新設定檔，等 30 秒再試（$d）" >&2
    sleep 30
  done
}
