# チケット運用ルール

## チケット管理

通常の実装・機能変更・修正は、一つのGoalにつき`reports/workspaces/<workspace-id>/`のAgent Workspaceで管理する（標準ライフサイクルは @docs/agent-development-process.md を正本とする）。Workspaceがある実行では、`state.md`のcurrent versionsとcurrent Runを現在scopeとauthorizationの正本とし、`included_work` / `excluded_work`、required condition、期限、authorizationの継承条件を確認して、通常子チケットは親scopeの部分集合として実行する。
有効な`scope_authorized` authorizationで`inherited_by_children=true`かつ`per_task_confirmation=false`なら、同じscopeのチケット単位承認を再要求しない。Workspaceがない、authorizationを確認できない、または対象チケットがscope外の場合は、開始語だけから許可を推定せず、必要なscopeまたはauthorizationを確定する。
Git操作は標準のGit CLIを使い、workflow authorizationとは別に通常のGit安全原則を守る。計画外チケット、scope拡張、Product Goal変更、外部操作、push、破壊的操作、秘密情報の読み取りは追加判断待ちとして停止する。
ticket-doneへ進める前に完了監査の直接証跡を確認し、必須条件のfail、skipped、not_run、unavailable、review_pending、stale、判断待ちを完了へ変換しない。
共通の状態と完了ゲートは @docs/agent-execution-authorization.md に従う。

- 全タスクは `tickets/` ディレクトリにテキストファイルとして管理する
- ファイル名形式: `<4桁チケット番号>_<チケット名>.txt`
- 新規チケットのIDには`apcli`で取得した4桁番号を使う。採番後に`_1`などのsuffixを手作業で付けず、子チケットや後続チケットも別の4桁番号で作成して依存関係を記録する
- 新規filenameのチケット名は、禁止されたサブチケット形式との曖昧さを避けるため、1個以上のASCII数字に続く`_`で始めない（例: `0043_1_機能A.txt`は不可）
- チケット番号は、プロジェクトの `.apcli.toml` で指定したsystemについて、Agent PortalのCLI `apcli` で取得する（profileの選び方・出力・障害時の契約は apcli スキルを参照）
- `project-init` は明示的な `system_code` を `apcli config init --system <code>` で `.apcli.toml` に設定する。プロジェクト名から暗黙に生成してはならない。接続先は各本人のprofileが持ち、`.apcli.toml`には書かない
- 生成projectのroot directoryではPATH上の`apcli`を使い、`command -v apcli`と`apcli config show`で実行fileとproject-local `.apcli.toml`を確認する
- ローカルのファイルを採番元・fallbackとして使用しない
- root repositoryに残る歴史的な`0006_1`形式は移行資料であり、新規ticketのID契約とは分離する

## system境界と契約変更の連携

- 生成projectのroot systemは、rootの`.apcli.toml`で解決した`system_code`に対応する`tickets/`、`tickets/done/`、`docs/roadmap.md`と、root projectの利用契約を正本として管理する。
- 独立したsubprojectが固有の`.apcli.toml`、`tickets/`、`docs/roadmap.md`を持つ場合、そのsubprojectの`system_code`とGit上の文書を別systemの正本として管理する。root roadmapはsubproject側の状態を同期せず、参照リンクとroot側の反映ticketだけを置く。
- subproject側の変更がroot projectの利用契約へ影響するかは、rootの指示・skill、`project-init`、`apcli`の利用契約、またはrootが提供するscaffold/generatorの出力を変更・保証するかで判定する。影響なしならsubproject systemだけで完結させる。
- root契約へ影響する場合は、subproject ticketに影響範囲とroot反映要否を記録し、root systemでserver-issued番号の別反映ticketを採番する。両ticketには`<subproject-system>:<4桁>`と`<root-system>:<4桁>`の形式で相互参照を残す。
- root側の反映ticketでは、必要なClaude/Codex/Copilot、`project-init`、`apcli`、scaffold/generatorの更新対象を明記して反映し、対応する検証を実行する。subproject側とroot側の双方に、相手ticketへのリンクと完了記録を残す。
- 採番serverの共有は番号発行だけで、本文・状態・roadmapは各systemの独立した正本である。別systemを同期すると二重管理と正本の競合を生むため、systemをまたぐ関係は相互参照として記録する。
- 各systemのticket treeとFM検査はsystem内を正本とするため、FMの`depends_on`/`blocks`依存関係をsystem間で跨がせない。system間の依存は解決範囲が曖昧になり誤検出を招くので、root側の別反映ticketとsystem付き相互リンクで追跡する。

### Agent Portalで採番する

1. `apcli config show`、`apcli --profile <p> config show`、`apcli --profile <p> health` で設定と接続を確認する
2. 対象チケット1件につき `apcli --profile <p> number increment` を一度だけ実行する。終了codeは`0`、`status`は`ok`でなければならない
3. `data.system_code`が意図したsystemで、`data.ticket_number`が1以上の整数であることを検証し、4桁へゼロ埋めする。10000以上は初期の4桁契約外として停止する
4. 本文を標準入力で`apcli ticket create <4桁番号> <filename>`へ渡してチケットファイルを作成する。同じ番号のファイルがあれば`conflict`で何も作らない。直接overwriteしない
5. increment失敗時はファイルを作成しない
6. `apcli`は更新を自動で再送しない。送信後に結果が不明（`status: unknown`、終了コード5）な場合は、`number get`で現在の番号を確認し、incrementを再実行せず手動判断まで停止する
7. increment成功後にファイル作成が失敗した場合は同じ払い出し済み番号で再開し、番号を再利用・再取得しない

欠番は許容するが、番号重複を防ぐためローカル採番へフォールバックしない。

### チケット新規作成後のコミット

チケットファイルを作成したら、必ずコミットまで行う。

1. チケットファイルを`git add -- <path>`でステージングし、他の変更が混ざっていないことを確認
2. コミットメッセージ例: `チケット追加: <番号> <タイトル>`
3. 複数チケットを作成する場合も、各チケットの採番は個別に一度ずつ行う

## チケットステータス

- フロントマター（FM）の `status` フィールドが機械可読の正準値。本「## チケットステータス」節は人間可読の補足であり、両者が食い違う場合は FM を正とする。
- `status` の語彙は `todo`（未着手）、`blocked`（未達・検証不能・依存待ち）、`done`（完了）。値は英語小文字。
- 受け入れ基準は `[x]`（達成）、`[~]`（承認済みのWorkspace Goal/Tasksで実行前に対象外と明示し、理由と必要な承認を記録した場合だけ）、`[ ]`（未達・未検証・利用不可・レビュー待ち・判断待ち・skipped・not_run）で記録する。`done`には証跡と未処理の`[ ]`がないこと、`blocked`には`## Autonomous Enhance Updates`節の理由・試行・検証・再開条件が必要。
- 完了したチケットは、過去の完了記録を残したうえで `## 完了証跡 canonical-v1` 節をちょうど1つ追加する。`[x]`/`[~]`の各基準に1件ずつ記録を置き、`[x]`の記録には、実装・テスト・文書それぞれ別の`path:line`証跡と、到達可能なcommit、記録済みの`exit 0`の検証を含める。完了とする前に、チケットと参照先ファイルを読んで対応を確認する。
- canonical証跡のpathはproject root相対の通常ファイル（symlinkでない）とし、commit時点の参照行は空でなく制御文字を含まないこと。一般的な成功メモ、空行・表の区切り行、使い回しの証跡、未確認のpathは完了証跡にしない。Git由来の証跡が必要な場合は、標準のGit CLIで対象repository、revision、commitの到達性を確認する。
- 開発中に、検証済みの独立した変更を大きな未コミット差分へ溜めない。Routeで論理単位のcommit checkpointを計画し、`agent-script-run`が検証済みの論理単位をcommitする（既存・無関係な変更は含めない）。
- FM の `status` および本節はユーザーのみが更新する。エージェントは編集禁止。
  - 例外: autonomous-enhance 自律ループおよび ticket-done スキルは、証跡付きで`todo`/`blocked`/`done`、配置、roadmapを同期できる。通常作業で`tickets/done/`を編集せず、明示レビュー・監査またはrootのクロージング権限が必要。
- FM の `id`/`title`/`priority`/`tags`/`depends_on`/`blocks` は機械可読メタデータであり、起票・編集時にエージェントが設定・更新してよい（`status` のユーザー限定ルールとは別扱い）。
- `tickets/done/`内は通常の対応対象ではない。ただし、明示的なレビュー・監査依頼、またはautonomous-enhanceのrootクロージング権限による証跡付き整合化は例外とする

## ロードマップとの連携

- `docs/roadmap.md` にチケットの実行順序・依存関係が定義されている
- ロードマップに従って作業を進める場合は、ロードマップを読んで次の対象チケットを特定する
- チケット間の依存関係がある場合は、依存元を先に完了させる

## プロダクト目標との連携

- 作業前に、ロードマップが参照する `docs/product/product-<version>.md` と `docs/development-model.md` を読む
- チケットには、その作業がどの目標へどのように貢献するかを記録する
- ロードマップには順序・優先度・進捗を記録し、完成時のプロダクト状態はプロダクト目標に記録する
- 対象目標または貢献内容を確認できないチケットは、実装を始めず確認事項として扱う

## チケット対応時のルール

### 作業の進め方

チケット作業は、別の実装手順ではなく標準のGoal Workspace lifecycleで行う。

1. チケット、Product Goal、関連するプロジェクトの状態を読み、埋めるべき差分を把握する
2. `/agent-script-align`でAgent Workspaceを作成または選択し、`goal.md`、`workspace.md`、`decisions.md`を確定する。Goalの起点となったチケットはRelated Ticketとして記録し、通常closureで完了が必要かを記す
3. `/agent-script-refine`を実行する。`agent-script-create`がGeneration Quality GateをpassするRoute（各Success Criterionの実現・検証・証跡の経路、`execution_stage: run | close`の区分、検証済み論理単位のcommit checkpoint、該当するTicket/Roadmap/最終Git確認のclosure work）を作り、`agent-script-preflight`が同じGoal CoverageとLifecycle Coverageを独立検証する。両方がpassして`ready`になる
4. Goalの修正、プロダクト判断、実質的なscope拡張、情報・資源の不足、進展なしで`ready`に届かない場合だけ、ユーザーに判断を求めて止まる
5. `/agent-script-run`でcurrent Routeを実装・検証する。Git repositoryでは計画したcheckpointで検証済みの論理単位ごとにcommitする（status/diffを確認し、意図したpathだけをstageし、日本語のcommit messageを使い、既存・無関係な変更を混ぜない）
6. `/agent-script-audit`で承認済みGoalを現在の直接証跡に照らして監査する。未達なら、Gap、次の操作、revision target、再開条件を記録し、ユーザー判断・資源不足・進展なし・時間切れがなければrun/refine/alignへ自律的に戻る
7. `goal_achieved`なら`/agent-script-close`を実行する。通常の`closed`には、Close PrecheckとFinal Closure Gate（closure-requiredなRelated Ticketの完了、該当するRoadmap同期と管理commit、Workspace由来の未commit差分がゼロ）が必要である
8. `agent-script-close`は、closure-requiredなRelated Ticketについて標準closure workとして`/ticket-done`を呼び、`ticket-done`が`/roadmap-sync`を呼ぶ。どちらもWorkspaceの`closed`より前に完了させる。push、deploy、外部へのレポート送信などの外部作用は、明示の許可またはプロジェクト規則が必要である
9. 未完了のチケットやWorkspace由来の未commit差分を残したままのclosureをユーザーが明示的に求めた場合は、残件を記録し、`closed`ではなく`closed_with_open_items`などの通常でない終了状態にする

疑問点は、コード・文書・テストで確かめられる範囲では自分で調べて進める。確かめられず、Goalやscopeに影響するものは推測で進めない。

### レポート

- `reports/workspaces/<workspace-id>/`のAgent Workspaceを、Goal、Workspace固有のルール、ユーザー・所有者の判断、Route、preflight、run、history、audit、closureの主要な開発記録とする
- チケット運用が別の完了サマリーを必要とする場合だけ、`reports/`へ`<4桁チケット番号>_<チケット名>_<YYYYMMDD>_report.txt`として簡潔に出力する
- reports/ は git に commit しない

### レポートフォーマット

```
チケット: <番号> <タイトル>
日付: <YYYY-MM-DD>

## やったこと
- <実施内容を箇条書き>

## コミット
- <ハッシュ>: <メッセージ>

## 推測した点
<推測して判断した事項があれば記載。なければ省略>

## 発見事項
<チケット範囲外の発見があれば記載。なければ省略>
```

### チケット範囲外の発見事項

- 新しく見つけた範囲外の事項は、現在のGoal、Workspace Contract、active Decisionsに照らして分類し、その結果と再開条件を`history.md`へ記録する
- 別途チケットのサマリーを出力する場合だけ、関連する発見事項をそこにも記載する

## チケットフォーマット

新規チケットの本文フォーマットは、`ticket-create` スキル（`~/.claude/skills/ticket-create/SKILL.md`）の「フォーマット」節を正本とする。雛形を2か所で保守すると文言が食い違うため、このルールには複製しない。
