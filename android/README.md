# くさはらグランプリ Android版

アプリに同梱したレースをWebViewで開く。町の配布物とは別に管理し、外部の配布サーバーを使わない。

## 試作版を作る

JDK 17、Android SDKのAPI 36・Build Tools 36.0.0、Node.js 24.16.0、npm 11.13.0で確認。SDKの場所は ANDROID_HOME で指定する。Gradle 9.1.0 と Android Gradle Plugin 9.0.1 はプロジェクトが指定する。初回の依存物取得には通信が必要。

リポジトリのルートから次を実行する。依存物を用意済みなら npm ci を省略できる。

```sh
(cd prototype && npm ci)
cd android
./gradlew clean :app:assembleDebug :app:testDebugUnitTest
node --test assets.test.mjs
node assets.mjs ../prototype/dist/race-site app/build/outputs/apk/debug/app-debug.apk
"$ANDROID_HOME/build-tools/36.0.0/aapt" dump permissions app/build/outputs/apk/debug/app-debug.apk
```

試作版のIDは jp.kusahara.gp.debug。Android 8.0以上で、WebGL 2とゲーム本体のJavaScriptが動くWebViewを使う。実機での対応範囲は[目標3.1](../docs/product/product-3.1.md)の手順で確認する。

## 同梱内容を確認する

毎回 prototype/build.mjs が作り直す dist/race-site だけを取り込む。HTMLは通常用の index.html と測定用の bench.html の2つ。両方が同じJavaScriptと4モデルを相対パスで読む。上記検査は unzip を使って、APKの assets/race 以下にこれら7ファイルだけがあり、内容が一致することも確認する。それ以外の assets にはAndroidが生成する起動最適化用の baseline.prof と baseline.profm の組だけを許す。

WebViewは同梱先のHTTPSオリジンに限定し、任意のファイル、外部URL、別のページへの移動を許可しない。マニフェストに android.permission.INTERNET がないことを確認する。

## 署名版を作る

署名版のIDは `jp.kusahara.gp`。通常版と測定依頼版で共通のID、証明書、WebViewの保存先を使う。同じAPKを配布し直す場合は保管してある原本を使い、新たに配布するときは以前より大きい版番号を指定する。

Linux環境で、署名対象の変更を確認してコミットする。専用ディレクトリを示す絶対パスを `KUSAHARA_KEYS` に設定してから、android ディレクトリで実行する。ディレクトリは所有者だけが開ける権限700とし、内部の kusahara.p12 と passphrase は600にする。Git作業場に置くときは両方とも追跡対象外にする。これらを配布物、実行ログやGitに含めない。公開証明書のSHA-256は signing-certificate.sha256 で照合する。鍵を紛失すると同じ署名で更新できなくなる。

```sh
./release.sh 1 normal
./release.sh 2 bench
./release.sh 3 normal
```

これは上書き試験の順序を示す例。各回でレースを作り直し、共通ロジックの単体試験、リリース用lint、アプリ名・ID・権限・デバッグ無効・同梱ファイル・署名の検証を行う。検証済みの原本とコミット・証明書・ハッシュの記録を、鍵のディレクトリと同じ親にある `releases/<番号>/` へ保存する。鍵と同様に、この親はGit管理外の作業記録用ディレクトリを使う。既存の番号以下での署名は拒否する。原本を削除せず、再配布には同じ原本を使う。確認用には指定された測定依頼版だけを使う。

## 導入と上書きの確認

1. 利用者が許可した端末で、Agent Portalのプロジェクトフォルダから指定のAPKを保存する。端末の設定が許す場合に、保存したファイルを開いてインストールする。導入元の許可を一時的に変更したときは導入後に戻す。
2. 初回は「開く」を押さずに導入を終える。機内モードにし、Wi-Fiも切る。画面を録画してホームのアイコンを押す。端末とアプリの版、4台、音、同時操作、1周したときの順位と時計を記録する。
3. 通常版は表題から始まる。測定依頼版は導入・更新後の最初だけ自動で4コースを走る。測るときは画面に触れずに待ち、「結果をコピー」で全文を貼り付ける。自動コピーできないときは選択された欄を長押しする。結果の自動送信はない。
4. 中断した測定は無効。再測定には「もう一度測る」か表題の「速さを測る」を使う。プロセス開始とゲーム読み込みの時間は参考値。全体の起動は、プロセスがない状態から録画し、Androidの完全表示時間（TTFD）と照らす。TTFDが取れない場合は録画で確認する。
5. 「レースで遊ぶ」で表題へ進む。練習の各段階、スキップ、再練習、本戦での道具とゴールを試す。「休む」か端末の戻る操作で止める。ホームやロックから戻ったときにも、再開前に走行と音が止まっていることを確認する。途中から続けるか、コース選択に戻れる。
6. 音とハンドルの手助けを切り、練習を済ませる。アプリを削除せず、同一署名で番号を増やしたAPKを開いて更新する。更新を拒否されたら削除せず、ID・版・証明書を照合する。更新とプロセス終了の後で3つの設定が残ることを確かめる。

## 回帰試験

WebViewの描画処理が終了したときは、Androidの画面に案内が出る。自動で開き直し続けないこと、「表題を開き直す」を押すと再試行できること、戻る操作でアプリを閉じられることを確認する。測定中に止まった場合は表題の「速さを測る」でやり直す。

ビルド後、prototype ディレクトリで `npm test`、`npm run typecheck`、`node e2e-race/check.mjs`、`npm run test:browser -- car mission touch-390x844 save resume` を実行する。画面試験はプロジェクト指定のChromeを使う。`node e2e-race/android.mjs <APKのパス>` ではAPK内の7ファイルをChromeで読み、端末からの中断と表題の受信処理を模擬する。端末固有のジェスチャー、発音、WebViewの描画速度や上書き導入は実機で別に確認する。
