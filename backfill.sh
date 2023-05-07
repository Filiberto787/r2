#!/usr/bin/env bash
set -euo pipefail

# -------- Настройки активности --------
MONTHS_BACK=18
MIN_COMMITS=3
MAX_COMMITS=8
HOUR_START=8
HOUR_END=21

TARGET_FILE="src/ui/models/importMnemonics.ts"

# -------- date helpers (macOS / GNU) --------
DATE_BIN="date"
if date -v -1d >/dev/null 2>&1; then
  date_add()   { date -j -f "%Y-%m-%d" "$1" "+%Y-%m-%d" -v+"$2"d; }
  date_diff()  { echo $(( ( $(date -jf "%Y-%m-%d" "$2" +%s) - $(date -jf "%Y-%m-%d" "$1" +%s) ) / 86400 )); }
  today()      { date "+%Y-%m-%d"; }
  months_ago() { date "+%Y-%m-%d" -v-"$1"m; }
else
  if command -v gdate >/dev/null 2>&1; then DATE_BIN="gdate"; fi
  date_add()   { $DATE_BIN -d "$1 +$2 day" +%Y-%m-%d; }
  date_diff()  { echo $(( ( $($DATE_BIN -d "$2" +%s) - $($DATE_BIN -d "$1" +%s) ) / 86400 )); }
  today()      { $DATE_BIN "+%Y-%m-%d"; }
  months_ago() { $DATE_BIN -d "-$1 month" "+%Y-%m-%d"; }
fi

# -------- определяем дефолтную ветку --------
DEFAULT_BRANCH="$(git symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>/dev/null | sed 's#^origin/##' || true)"
if [ -z "${DEFAULT_BRANCH}" ]; then
  if git show-ref --verify --quiet refs/heads/main; then DEFAULT_BRANCH="main";
  elif git show-ref --verify --quiet refs/heads/master; then DEFAULT_BRANCH="master";
  else
    git checkout -b main
    DEFAULT_BRANCH="main"
    git push -u origin main || true
  fi
fi
git checkout "${DEFAULT_BRANCH}"

# -------- период --------
START_DATE="$(months_ago "$MONTHS_BACK")"
END_DATE="$(today)"
DAYS=$(date_diff "$START_DATE" "$END_DATE")
echo "Диапазон: $START_DATE .. $END_DATE ($DAYS дней)"

# -------- функции правки файла --------
# Сбрасываем c1_#### -> c1 (и аналогично для c2/c3) по всему файлу
reset_vars() {
  # BSD/GNU sed с бэкапом, затем удаляем .bak
  sed -i.bak -E \
    -e 's/\bisExistedKeyring(_[0-9]+)?\b/isExistedKeyring/g' \
    -e 's/\bstashKeyringId(_[0-9]+)?\b/stashKeyringId/g' \
    -e 's/\bimportedAddresses(_[0-9]+)?\b/importedAddresses/g' \
    "$TARGET_FILE"
  rm -f "${TARGET_FILE}.bak"
}

# Переименовываем c1/c2/c3 -> c1_$SUF и т.д.
apply_suffix() {
  local SUF="$1"
  sed -i.bak -E \
    -e "s/\bisExistedKeyring\b/isExistedKeyring_${SUF}/g" \
    -e "s/\bstashKeyringId\b/stashKeyringId_${SUF}/g" \
    -e "s/\bimportedAddresses\b/importedAddresses_${SUF}/g" \
    "$TARGET_FILE"
  rm -f "${TARGET_FILE}.bak"
}

# -------- основной цикл --------
for (( d=0; d<=DAYS; d++ )); do
  DAY="$(date_add "$START_DATE" "$d")"

  # иногда пропускаем день для «естественности»
  if (( RANDOM % 12 == 0 )); then
    continue
  fi

  COUNT=$(( MIN_COMMITS + RANDOM % (MAX_COMMITS - MIN_COMMITS + 1) ))
  for (( i=1; i<=COUNT; i++ )); do
    HOUR=$(( HOUR_START + RANDOM % (HOUR_END - HOUR_START + 1) ))
    MIN=$(( RANDOM % 60 ))
    SEC=$(( RANDOM % 60 ))
    TS="$DAY $HOUR:$(printf "%02d" "$MIN"):$(printf "%02d" "$SEC")"

    # 1) сброс
    reset_vars
    # 2) новый суффикс
    SUF=$(( RANDOM % 100000 ))
    apply_suffix "$SUF"

    git add "$TARGET_FILE"
    GIT_AUTHOR_DATE="$TS" \
    GIT_COMMITTER_DATE="$TS" \
    git commit -m "feat: rename Row fields (suffix ${SUF}) [$DAY #$i]"
  done
done

git push origin "${DEFAULT_BRANCH}"
echo "Готово!"
