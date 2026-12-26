#!/usr/bin/env bash
# commit済みの版を、計測に使うVMの新しいフォルダーへ送ってビルドする。
# 使い方: MEASURE_VM=<remote>:<VM名> MEASURE_PROJECT=<project> measure/send.sh <commit> <新しいフォルダー名>
# VMの部品は、先に measure/prepare.sh で入れる。置き場所は MEASURE_DEPS で替えられる。
set -euo pipefail
: "${MEASURE_VM:?計測に使うVMを指定してください}" "${1:?commit を指定してください}" "${2:?フォルダー名を指定してください}"
root=$(git rev-parse --show-toplevel)
vm() { incus exec "$MEASURE_VM" --project "${MEASURE_PROJECT:-default}" -- "$@"; }
# 前の版を消して置き直すと、測っている途中の版を壊すことがあるので、使用中の名前は断る
if [ "$(vm bash -c "test -e /root/w/$2 && echo used || echo free" </dev/null)" != free ]; then echo "$2 は使えません（使用中か、VMが動いていません）" >&2; exit 1; fi
git -C "$root" archive --format=tar "$1" prototype assets docs | gzip -1 | vm bash -c "mkdir -p /root/w/$2 && tar -xz -C /root/w/$2"
# 点検の道具は、それが無い古い版にも使えるよう、いまの物を送る
vm bash -c "cat > /root/w/$2/needs.mjs" < "$root/prototype/needs.mjs"
vm bash -c "cd /root/w/$2/prototype && ln -s ${MEASURE_DEPS:-/root/deps/node_modules} node_modules && node ../needs.mjs --browser . && npm run -s build | grep site" </dev/null
