# デプロイの手順

町の通常版は `chiikawagta`、町の測定版は `chiikawagta-bench`、レースは `kusahara-gp` で配る。進み具合はブラウザがアドレス（ポートを含む）ごとに残すので、同じ名前のまま差し替えれば、新しい版でも続きから遊べる。

`deploy.sh` は、ビルドして、`Dockerfile`、`nginx.conf`、町の `dist/site/` またはレースの `dist/race-site/`（どちらも `site` という名前）を一時フォルダーに集め、`apcli deploy up` に渡す。作業ツリーに未コミットの変更があると出さない。`<profile名>` は自分のprofileを指定する（`APCLI_PROFILE` でもよい）。

以前は、所属 `etc` の `chiikawa-town` という名前で出していた。所属をまたぐ差し替えはできないので、`chiikawagta` の最初の1回は `--first` で出す。アドレスが変わるため、遊んだ記録は下の「期限を延ばす」にある書き出しで移す。古い版は、新しい版が動くことを確かめるまで残し、利用者に確かめてから消す。

## 出す前の確認

外へは何も送らずに、入るファイルと大きさを確かめる。

```sh
prototype/deploy/deploy.sh --dry-run
```

## 初回

```sh
prototype/deploy/deploy.sh --first <profile名>
```

結果の `data.url` が遊ぶアドレス。同じ名前が使われているときは断られ、何も変わらない。

## 2回目以降

```sh
prototype/deploy/deploy.sh <profile名>
```

`--replace` で、同じ名前とアドレスのまま差し替える。古い版が止まってから新しい版が始まるまでの間は、開けない。
期限は差し替えた時点から数え直し、前の版で指定した長さは引き継がない。指定するときは `TTL=3d` のように付ける。

差し替えても遊んだ記録が残ることは、差し替えの前と後に、同じフォルダーを指定して確かめる。遊ぶ人の記録には触らず、専用のブラウザで見比べる。

```sh
cd prototype
node deploy/keep.mjs before http://<アドレス>/ <新しいフォルダー>
node deploy/keep.mjs after http://<アドレス>/ <同じフォルダー>
```

## レースを配るとき

```sh
prototype/deploy/deploy.sh --race --bench <profile名>  # スマートフォンでの測定をお願いするとき
prototype/deploy/deploy.sh --race <profile名>          # 通常のレース
```

どちらもレース用の `kusahara-gp` を同じアドレスで差し替える。初回はprofile名の前に `--first` を付ける。町の2つのアプリには触れない。

測定を頼むときは `--race --bench` で配り、ポータルの入口をそのまま渡す。開くと自動で4コースを走る。結果が出たら「結果をコピー」で起動時間と4コースの数値をまとめて貼り付けられる。自動コピーが使えないときは、選択された欄を長押ししてコピーする。結果は自動送信しない。

測定中や結果画面から「レースで遊ぶ」で表題へ移れる。直接遊ぶ場合は `/?play` を開く。通常版でも `/bench.html` で測定できる。

## 町の速さの測定をお願いするとき

```sh
prototype/deploy/deploy.sh --bench --first <profile名>   # 初回
prototype/deploy/deploy.sh --bench <profile名>           # 2回目以降
```

名前は `chiikawagta-bench`。開くだけで測定が始まり、約80秒で結果が出る。`BENCH=sharp` を付けると、絵の細かさを比べる測定（約120秒）、`BENCH=on` を付けると、全場面の測定（約150秒）、`BENCH=wide` を付けると、草原の外側と展望台の測定（約80秒）になる。遊ぶ版とは別のアドレスで、遊んだ記録には触らない。利用者に測定をお願いするときは、`#bench=why` を付けたアドレスではなく、これを渡す。

## 期限を延ばす

期限が切れて消えたアプリのアドレスは保てない。切れる前に延ばす。

```sh
apcli --profile <profile名> deploy show chiikawagta              # いまの期限（expires_at）とアドレス
apcli --profile <profile名> deploy extend chiikawagta --ttl 3d   # いまの期限に3日足す
```

延ばせる合計には上限がある。差し替えの途中は延ばせない。

アドレスが変わりそうなとき（期限が切れる、消して作り直す）は、先に遊ぶ人に、メニューの「セーブ」から「ファイルに書き出す」で記録を保存してもらう。新しいアドレスで「ファイルを選ぶ」から読み込むと、続きから遊べる。

## 失敗したときの見方

出力の `status` と終了コードを見る。

| 終了コード | 意味 | すること |
| --- | --- | --- |
| 0 | `data.replacement.state` が `confirmed` なら、新しい版になった（初回は `data.state` が `running`） | 同じアドレスを開き直して確かめる |
| 2 | 指定か、送るフォルダーがおかしい | 表示された理由を直して、もう一度 |
| 3 | 権限がない | profileを確かめる |
| 4 | 失敗した。`data.state` と `data.phase`、`data.reason` を見る | 下の表 |
| 5 | 出せたかどうか分からない | **もう一度 up しない。** `apcli --profile <profile名> deploy lookup <data.request_id>` で確かめる |

終了コード4の `data.state`：

| state | いま公開されている物 | すること |
| --- | --- | --- |
| `prepare_failed`、`restored` | 前の版が、同じアドレスと期限のまま | 原因を直して、もう一度出す |
| `cancelled` | 前の版 | 止めた理由を確かめる |
| `restore_failed` | **どちらも公開されていない** | `deploy show` と `deploy history chiikawagta` で状態を確かめ、利用者に知らせる |

期限切れなどで `--replace` が使えないときは、何も変わらない。`deploy show chiikawagta` で状態を確かめる。作り直すと（`--first`）アドレスが変わり得るので、記録が引き継がれないことを利用者に伝えてから行う。
