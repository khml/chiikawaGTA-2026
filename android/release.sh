#!/usr/bin/env bash
# 署名情報をGradleのキャッシュ、コマンド引数、アプリの素材に残さない。
set -euo pipefail
cd "$(dirname "$0")"
if [[ $# != 2 || ! $1 =~ ^[1-9][0-9]*$ || ! $2 =~ ^(normal|bench)$ ]]; then
  echo '使用例  KUSAHARA_KEYS=/path/to/private ./release.sh 2 bench' >&2
  exit 2
fi
commit=$(git rev-parse --verify HEAD)
function checkSource() {
  local current changes
  current=$(git rev-parse --verify HEAD)
  changes=$(git -C .. status --porcelain --untracked-files=all -- .gitignore android assets prototype)
  if [[ $commit != "$current" || -n $changes ]]; then
    echo '署名するソースとコミットが一致しません。対象の差分を確認してください' >&2
    exit 1
  fi
}
checkSource
tools="${ANDROID_HOME:?}/build-tools/36.0.0"
keys=$(realpath -e "${KUSAHARA_KEYS:?}")
if [[ $(stat -c '%u:%a' "$keys") != "$UID:700" ]]; then
  echo '専用鍵の保管ディレクトリの所有者と権限を確認してください' >&2
  exit 1
fi
for file in kusahara.p12 passphrase; do
  if [[ ! -f $keys/$file || -L $keys/$file || $(stat -c '%u:%a' "$keys/$file") != "$UID:600" ]]; then
    echo '鍵とパスフレーズは所有者だけが読み書きできる通常ファイルにしてください' >&2
    exit 1
  fi
  if git -C "$keys" rev-parse --is-inside-work-tree >/dev/null 2>&1 && ! git -C "$keys" check-ignore -q -- "$file"; then
    echo '署名ファイルがGitの対象になっています' >&2
    exit 1
  fi
done
# 同じ鍵から出す版の原本をまとめ、更新順が逆になるのを防ぐ。
releases="$(dirname "$keys")/releases"
mkdir -p "$releases"
exec 9<"$releases"
flock -n 9 || { echo '別の署名処理を実行中です' >&2; exit 1; }
[[ ${#1} -le 10 && $1 -le 2100000000 ]] || exit 2
for folder in "$releases"/[0-9]*; do
  [[ -d "$folder" ]] || continue
  number=${folder##*/}
  if [[ $number =~ ^[0-9]+$ ]] && (( 10#$number >= $1 )); then
    echo "既存の版 $number より大きい版番号を指定してください" >&2
    exit 1
  fi
done
expected=$(<signing-certificate.sha256)
[[ $expected =~ ^[a-f0-9]{64}$ ]]
fingerprint=$(keytool -exportcert -keystore "$keys/kusahara.p12" -storepass:file "$keys/passphrase" -alias kusahara | sha256sum)
if [[ ${fingerprint%% *} != "$expected" ]]; then
  echo '更新に必要な専用鍵と証明書が一致しません' >&2
  exit 1
fi
benchmark=false
version="3.1.$1"
if [[ $2 == bench ]]; then
  benchmark=true
  version+="-bench"
fi
out="app/build/outputs/apk/release"
unsigned="$out/app-release-unsigned.apk"
echo "$commit"
./gradlew :app:assembleRelease :app:testDebugUnitTest :app:lintRelease "-PraceVersion=$1" "-Pbenchmark=$benchmark"
node --test assets.test.mjs
node assets.mjs ../prototype/dist/race-site "$unsigned"
"$tools/zipalign" -c -P 16 4 "$unsigned"
manifest=$("$tools/aapt" dump badging "$unsigned")
grep -F "package: name='jp.kusahara.gp' versionCode='$1' versionName='$version'" <<<"$manifest"
grep -F "application: label='くさはらグランプリ' icon='res/" <<<"$manifest"
# AndroidXのアプリ内ブロードキャスト用の権限以外は不要。
permissions=$("$tools/aapt" dump permissions "$unsigned")
if grep -q 'application-debuggable' <<<"$manifest" ||
   grep '^uses-permission' <<<"$permissions" | grep -vx "uses-permission: name='jp\.kusahara\.gp\.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'"; then
  echo 'デバッグまたは想定外の権限が有効です' >&2
  exit 1
fi
checkSource
staging=$(mktemp -d "$releases/.verify.XXXXXXXX")
signed="$staging/kusahara-gp-$version.apk"
function discardPending() {
  if [[ -d $staging ]]; then
    rm -f -- "$signed" "$staging/release.txt"
    rmdir -- "$staging"
  fi
}
trap discardPending EXIT
"$tools/apksigner" sign --ks "$keys/kusahara.p12" --ks-key-alias kusahara \
  --ks-pass "file:$keys/passphrase" --v4-signing-enabled false --out "$signed" "$unsigned"
verification=$("$tools/apksigner" verify --verbose --print-certs "$signed")
echo "$verification"
grep -Fx "Signer #1 certificate SHA-256 digest: $expected" <<<"$verification"
node assets.mjs ../prototype/dist/race-site "$signed"
checkSource
(
  cd "$staging"
  echo "commit $commit"
  echo "certificate $expected"
  wc -c "kusahara-gp-$version.apk"
  sha256sum "kusahara-gp-$version.apk"
) > "$staging/release.txt"
mv -T --no-clobber "$staging" "$releases/$1"
[[ ! -d "$staging" ]]
cat "$releases/$1/release.txt"
echo "$releases/$1/kusahara-gp-$version.apk"
