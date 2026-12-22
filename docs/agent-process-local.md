# ローカル開始準備とWorkspace点検

Ticket付きの開発を始めるとき、`apcli process start`で作業ブランチ、Git worktree、Agent Workspaceのひな型を用意する。
記入後の構造・参照・版は`apcli process inspect`で点検する。
どちらもprofile、ネットワーク、Portalを使わない。

この初期版は、信頼できる利用者が管理するローカルリポジトリで使う。
開始処理中に、別のプログラムが`.git`の内部や作成先のディレクトリを直接変更しないことを前提とする。同じOSアカウントのIDE・同期ツール・別エージェントも含む。
他の利用者がこれらを変更できる共有リポジトリでは、意図しない場所が変更される可能性があるため使用しない。
CLIは共有環境や他プログラムの同時変更を検出しない。利用者が前提を満たす環境かを判断する。
同時実行や途中失敗のあらゆる組み合わせに対する安全性は確認できていない。

## 作業場所を選ぶ

既存Workspaceを指定されている場合は、その場所を点検する。
同じGoalの管理Workspaceを別に作らない。
Ticketなしの小作業、一つのGoalへ複数Ticketをまとめる独自配置、旧CLIでは、alignのassetsによる既存の手動手順を使う。

新規のTicket付き作業では、次を確認する。

1. 現在の依頼が対象Ticketの開始準備を許可している。
2. Linux上の通常のGit repositoryで、主worktreeのrootにいる。動作確認したGitは2.43.0。それより古い版では`worktree add --reason`などが使えず、branch作成後に失敗する可能性がある。
3. system、4桁のTicket、ローカルの分岐元が確定している。
4. rootで`/.worktrees/`がignoreされ、分岐元のworktreeで`reports/`がignoreされる。後者は作成後にしか確認できず、不足すると`incomplete_start`でbranchとworktreeが残る。必ず事前に分岐元へ`/reports/`のignoreをcommitしておく。
5. 主worktreeに未完了Ticketがあり、分岐元にも同じ相対パスとIDのTicketがある。

既存の依頼で決まっている値や許可は引き継ぐ。
分岐元を`main`や現在のHEADから補わない。
`.apcli.toml`がrootにある場合はsystemが一致する必要がある。
利用者の許可はalignが確認する。CLIは上記の技術的な前提を検査し、設定ファイルを自動修正しない。
Ticketのfrontmatterでは明示タグ、最上位の重複キーとmergeを使わない。

## 開始準備を実行する

対応するCLIがPATHにあることを確認する。

```sh
command -v apcli
apcli process start --help
apcli process inspect --help
```

`process start`または`process inspect`がない場合は、両コマンド対応版が必要と案内する。
CLIの導入は自動実行しない。
既存の手動手順を使った場合は、機械点検が未実行であることを記録する。

確定した値で次を実行する。

```sh
apcli --json process start --system SYSTEM --ticket NNNN --base REF
```

Workspace IDを明示する場合は`--workspace-id ID`を追加する。
省略時は`SYSTEM-NNNN`となる。
成功したJSONの`data`から、次の値を作業記録へ保存する。

| 値 | 用途 |
| --- | --- |
| `action` | `created`は新規、`reused`は作成済み、`resumed`は未完了処理の再開 |
| `worktree`、`workspace` | 後続作業でそのまま使う実際の場所 |
| `branch`、`base_commit` | 作業ブランチと開始元の確定SHA |
| `ticket_path`、`ticket_digest` | 開始準備が参照したTicket |
| `journal_path` | 中断復旧の対応を記録する開始記録 |

返された場所に、`git worktree add`やassetsコピーを重ねない。
主worktreeの未commit変更は主worktreeに残る。
新worktreeには指定commitの内容が展開されるため、Ticket本文の差異が報告された場合は両digestを確認する。

## Goalを記入して点検する

新規生成のGoalは`draft`で、実装許可もRouteも作成されていない。
`agent-script-align`で利用者の依頼に基づくGoal、Workspace契約、Decisionを記入する。
依頼が既に同じ内容を承認している場合は根拠を記録し、同じ承認を取り直さない。
`reused`では更新済みのGoal、版、利用者の変更を保持する。

```sh
apcli --json process inspect --workspace /ABS/WORKSPACE
```

`inspect`はファイルやGit index、キャッシュを変更しない。
結果の`data.check_status`、`findings`、`sources`を読む。
`consistent`は構造・参照・版が整合するという結果であり、Goal承認、実行許可、独立Preflight成功、Goal達成を意味しない。
Goal本文の意味確認は別に行う。

| 結果 | 次の対応 |
| --- | --- |
| `consistent` | 記録された値を確認し、alignの開始条件が揃えばrefineへ渡す |
| `incomplete` | 欠けている正本・項目を担当工程で整える |
| `inconsistent` | 参照・版・途中変更を確認し、現在の正本を揃えて点検し直す |
| `unsupported` | 対応形式・型・サイズの範囲を確認する。CLIのために既存記録を自動移行しない |
| `input`、`permission` | 指定したpathと利用可能な権限を確認する |

read-onlyの依頼・Preflightでは`inspect`だけを使う。
不足を見つけても、そのread-only作業で`start`や修正・保存を行わない。
Create品質ゲート、独立Preflight、Runの実行許可、Audit、Closeの順序は[開発プロセス](agent-development-process.md)に従う。

## 中断した開始準備を扱う

失敗しても、CLIは作成済みのbranch・worktree・利用者の変更を自動削除しない。
JSONの`error`、残存資材、復旧案内を記録する。
強制終了でJSONが返らなかった場合も、未作成とは推定しない。

`incomplete_start`の場合は、対象repo・system・Ticket・分岐元・Workspace IDが同じであることを確認する。
既存資材の所有と内容が確認でき、開始準備の許可が現在も有効なら、同じ指定に`--resume`を加える。

```sh
apcli --json process start --system SYSTEM --ticket NNNN --base REF --resume
```

初回に`--workspace-id`を指定した場合は同じ値を渡す。
CLIが開始記録と実物を照合し、対応を確認できる不足分だけを作成する。
`conflict`や結果不明の場合は、報告された資材を保持して点検する。
別のTicket番号の発行、別名での作り直し、reset、上書き、手動の記録書換えで回避しない。
終了コード5は更新結果を確認できない状態なので、自動で再送しない。

開始記録は主worktreeの`.git/apcli-process/<system>/<ticket>/`に保持する。
記録更新時は、競合した内容を上書きせず保全するため、過去の記録も同じ場所に残る。
通常の開始1回で数十件、約50 KBが増える。再実行で完了済みの記録を再利用するだけなら増えない。
途中失敗時の記録や保全されたファイルは、対応と内容を確認するまで削除しない。
