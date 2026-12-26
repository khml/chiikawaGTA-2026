#!/usr/bin/env bash
# 決まった名前のアプリを差し替えて出し、アドレスと進み具合の記録を保つ。手順の説明は README.md。
#   deploy.sh [--race] [--bench] [--first | --dry-run] [profile名]     profile名は APCLI_PROFILE でも渡せる
#   --bench は、開くだけで速さの測定が始まる版を、別のアプリとして出す。BENCH=sharp のように、測る組を選べる
#   --race はレースを出す。--race --bench なら同じレースの入口で自動測定を始める
#   TTL=3d deploy.sh agent-a                        期限を指定する
set -euo pipefail

# 名前を変えるとアドレスが変わり、遊ぶ人の記録が引き継がれない
APP=chiikawagta
PROJECT=chiikawagta

race=
measure=
while [ "${1:-}" = --race ] || [ "${1:-}" = --bench ]; do
  case "$1" in
    --race) race=yes ;;
    --bench) measure=yes ;;
  esac
  shift
done

built=dist/site
if [ -n "$race" ]; then
  APP=kusahara-gp
  built=dist/race-site
elif [ -n "$measure" ]; then
  # 遊ぶ版と同じアドレスで出すと、遊びに来た人にも測定が始まる
  bench=${BENCH:-why}; APP=$APP-bench
  case "$bench" in on|goal|wide|beach|festival|field|forest|village|why|sharp|rain) ;; *) echo "BENCH は on、goal、wide、beach、festival、field、forest、village、why、sharp、rain のどれかにしてください" >&2; exit 2 ;; esac
fi

mode=replace
case "${1:-}" in
  --first) mode=first; shift ;;
  --dry-run) mode=dry-run; shift ;;
esac
if [ "$#" -gt 1 ] || [[ "${1:-}" = --* ]]; then
  echo "使い方: deploy.sh [--race] [--bench] [--first | --dry-run] [profile名]" >&2
  exit 2
fi
profile="${1:-${APCLI_PROFILE:-}}"
if [ "$mode" != dry-run ] && [ -z "$profile" ]; then
  echo "profile名を、引数か APCLI_PROFILE で指定してください" >&2
  exit 2
fi

cd "$(dirname "$0")/.."
if [ "$mode" != dry-run ] && [ -n "$(git status --porcelain -- . ../assets ':!node_modules')" ]; then
  echo "未コミットの変更があるので、出しません" >&2
  exit 1
fi
npm run -s build

# 前の版のファイルが混ざらないよう、毎回あたらしいフォルダーに集める。
# フォルダーごと消すコマンドは設定で禁止しているので、使い終わっても消さず、一時フォルダーの掃除に任せる
work=$(mktemp -d)
cp deploy/Dockerfile deploy/nginx.conf "$work/"
cp -r "$built" "$work/site"
if [ -n "$measure" ] && [ -n "$race" ]; then
  # 測定を頼むときだけ入口を差し替え、ビルド済みの通常版には触らない
  cp "$work/site/bench.html" "$work/site/index.html"
elif [ -n "$measure" ]; then
  sed -i '0,/<head>/s//<head><script>if (!location.hash) history.replaceState(null, "", "#bench='"$bench"'")<\/script>/; s/<title>[^<]*/<title>ちいかわタウン 速さの測定/' "$work/site/index.html"
  grep -q '#bench='"$bench"'")</script>' "$work/site/index.html" || { echo "測定を始める印を入れられませんでした" >&2; exit 1; }
fi

if [ "$mode" = dry-run ]; then
  apcli deploy up --dir "$work" --dry-run
  exit
fi

options=(--dir "$work" --port 80 --project "$PROJECT" --http-check / --wait)
[ "$mode" = replace ] && options+=(--replace)
[ -n "${TTL:-}" ] && options+=(--ttl "$TTL")
echo "出す版: $(git rev-parse --short HEAD)"
apcli --profile "$profile" --json deploy up "$APP" "${options[@]}"
