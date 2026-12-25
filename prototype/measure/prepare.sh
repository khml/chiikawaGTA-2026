#!/usr/bin/env bash
# 仮想マシン（Ubuntu 24.04）に、package.json の一覧にある、試験と計測の部品を入れる。何度行ってもよい。
# 使い方: MEASURE_VM=<remote>:<VM名> MEASURE_PROJECT=<project> measure/prepare.sh
# Chrome は、手元にある同じ版の物を写す。
set -euo pipefail
: "${MEASURE_VM:?用意するVMを指定してください}"
cd "$(dirname "$0")/.."
vm() { incus exec "$MEASURE_VM" --project "${MEASURE_PROJECT:-default}" -- "$@"; }
node needs.mjs --browser
read -r node chrome apt <<< "$(node needs.mjs --machine)"
deps=$(dirname "${MEASURE_DEPS:-/root/deps/node_modules}")

# 部品の名前は1つずつの引数にする
# shellcheck disable=SC2086
vm env DEBIAN_FRONTEND=noninteractive bash -c 'apt-get update -qq && apt-get install -y -qq "$@" >/dev/null' _ $apt </dev/null
vm bash -c "set -o pipefail; curl -fsSL https://nodejs.org/dist/v$node/node-v$node-linux-x64.tar.gz | tar -xz --no-same-owner --strip-components=1 -C /usr/local" </dev/null
folder=$(cd "$HOME/.cache/ms-playwright" && ls -d -- *headless*-"$chrome")
tar -C "$HOME/.cache/ms-playwright" -cz "$folder" | vm bash -c 'mkdir -p ~/.cache/ms-playwright && tar -xz --no-same-owner -C ~/.cache/ms-playwright'
tar -cz package.json package-lock.json needs.mjs | vm bash -c "mkdir -p '$deps' && tar -xz --no-same-owner -C '$deps'"
vm bash -c "cd '$deps' && npm ci --silent --no-audit --no-fund && node needs.mjs --browser" </dev/null
echo "$MEASURE_VM の準備ができました"
