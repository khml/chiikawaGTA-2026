# Agent Execution Authorization and Evidence Contract

この文書はGoal-driven developmentにおける実行許可、Current Execution State、evidence state、停止条件を定義する。
開発ライフサイクルとWorkspaceの正本は`agent-development-process.md`である。

## 1. 状態を分離する

| 状態 | 正本 |
| --- | --- |
| Goal | `reports/workspaces/<id>/goal.md` |
| Workspace Contract | `workspace.md` |
| Active Decisions | `decisions.md` |
| Tasks / Plan | `tasks.md` / `plan.md` |
| Agent Script | `agent-script.md` |
| Workspace current state | `state.md` |
| History | `history.md` |
| Preflight validation | `preflight/<NNN>.md` |
| Run current state | `runs/<NNN>/run.md` |
| Goal acceptance | `audit.md` |
| Workspace closure | `closure.md` |

`run.md`は実行中のCurrent Execution Stateである。
`state.md`はWorkspace全体のphase/versionポインタであり、runの詳細を複製しない。
現在scopeはcurrent versionsのGoal、Workspace Contract、active Decisions、Tasks、Plan、Agent Script、Runから決定し、Historyは過去経緯の照合に使う。

## 2. Workspace phase

外から見える標準ライフサイクルは次である。

```text
align → refine → run → audit → close
```

`refine`の内部で`create → Generation Quality Gate → preflight → revision`を反復する。CreateとPreflightの両方がpassして初めて`ready`とする。
Route revisionはpreflight/run/auditから`refine`へ遷移する。Goal revisionは`align`へ遷移する。

AuthorizationはWorkspace/current Routeの識別情報と許可scopeで有効性を判定する。

## 3. Authorization

実行許可は現在のWorkspace、Goal/Workspace/Decisions/Tasks/Plan/Agent Script versions、許可scopeへ結び付ける。

```text
authorization.status: none | scope_authorized | exception_pending | expired
inherited_by_children: true
per_task_confirmation: false
```

利用者が現在のWorkspace/current Routeの実装を明示している場合、その依頼を`scope_authorized`の根拠として記録できる。
通常子workは同じscopeの部分集合としてauthorizationを継承する。

実行記録（`run.md`）と子の報告には、`authorization.status`に加えて次を残す。

| 項目 | 記録する内容 |
| --- | --- |
| 許可の出所 | 根拠となる利用者の発言の要旨（許可されたWork、path、操作）、日付、発言の所在。子は継承元のrunも示す。秘密情報、資格情報、個人情報は書かず、必要なら伏せる |
| 許可scope（親は`scope`、子は`inherited_scope`） | 許可されたWork、path、操作。子は親のscopeの部分集合 |
| 期限 | 許可が失効する時刻または条件。定めがなければ`none` |
| 範囲外の要求 | scope外で必要になった操作と、その扱い。なければ`none` |

期限の`none`は、時刻による期限がないことだけを意味し、無期限の許可ではない。記録した許可は、次のいずれかで`expired`になる。

- 定めた期限の時刻または条件に達した
- 記録したcurrent versionsが変わった
- 許可を記録したRunが終わった
- 利用者が取り消した

versionsの変更やRunの終了で`expired`になった場合でも、次をすべて満たすときは、同じ発言を出所として、新しいversions、Run、Close phaseに`scope_authorized`を記録し直せる。

- 利用者が取り消しておらず、定めた期限内である
- 新しいRouteのpathと操作が記録済みの許可scopeの範囲内で、増えるWorkは、許可済みのSuccess Criteriaの達成か計画済みのClose工程に必要なものである（理由を`history.md`に残す）。path、操作、目指す成果が増える場合と、記録済みの許可scopeがない場合は、利用者へ確認する
- GoalとactiveなDecisionの意味が変わらず、下の追加判断へ戻す例外に当たらない
- Runを始める場合は、新しいversionsに対するpreflightが`ready`である

記録し直すたびに、前後のversionsを`history.md`に残す。利用者の取り消しと期限切れは、記録し直しで解除しない。

追加判断へ戻す主な例外:

- GoalのTo-Be / Success Criteria / Non-Goalsの意味変更
- current routeの実質的なscope拡大
- 計画にない外部送信、一般公開、push
- 破壊的操作
- 秘密情報の読み取り
- プロジェクト固有の重要例外

## 4. Refine、Preflight、Run

通常のRoute準備は`agent-script-refine`が担当し、`agent-script-create`と`agent-script-preflight`を反復する。approved Goal、active Workspace Contract、active Decisions、現在の許可境界を変えない自明なRoute修正は同じauthorizationの範囲で自律的に行える。
Workspace Contractの局所運用補正も、Goal・scope・permission・Product判断を変えない場合に限り同じauthorizationの範囲で行える。active Decisionは自律変更しない。Goal変更、Product判断、実質的scope拡大、新しい外部影響の許可、不足情報・資源が必要な場合は利用者へ戻す。

`agent-script-create`は全Success CriteriaのGoal Coverageと、Commit・Ticket/Roadmap・Final Git Check・Audit/CloseのLifecycle CoverageをGeneration Quality Gateで検査する。
`agent-script-preflight`はその結果を独立に副作用なしで再検証する。
`ready`は現在versionsに対して実行・verification・Goal評価・正常closureへ到達できる経路があることを意味し、成果達成済みを意味しない。
`ready`は実行許可ではない。実行には、preflightの結果とは別に`authorization.status: scope_authorized`が必要である。

Preflightは記録されたGoal/Workspace/Decisions/Tasks/Plan/Agent Script versionsに対してのみ有効であり、current versionsと異なるrecordは`stale`である。

`agent-script-run`はpreflight readyなcurrent Routeを実行する。
Run中にRoute不足を発見した場合は`revision_required`、Goal自体の変更が必要な場合は`goal_revision_required`としてRevision Proposalへ接続する。

## 5. Evidence Ledger

required conditionのstateは次を使う。

| State | 意味 |
| --- | --- |
| `pass` | 現在の直接証拠で条件を満たす |
| `fail` | 検証済みで条件を満たさない |
| `skipped` | 意図的に検証を行わなかった |
| `not_run` | 未実行 |
| `unavailable` | 必要な環境・資料・手段を利用できない |
| `review_pending` | 必須の外部判断・レビューが未取得 |
| `stale` | 過去のpass証拠が後続変更で現在状態に対応しない |

必須条件の非pass（`pass`以外のstate）を`pass`や完了へ変換しない。非passの必須条件が残る間は、時間切れや早期停止であっても、Workを`complete`、Runを`scope_complete`、Ticketを`done`、Workspaceを`closed`にせず、残作業と再開条件を記録する。利用者の明示判断で未完了事項を残して終了する場合は、10節（`closed_with_open_items`など）に従う。

`fail`には必要に応じて`failure_origin: current_change | baseline_existing | unknown`を付ける。
baseline既存問題はFailure Originとして記録し、current Routeへの追加workはGoal Success Criterionまたはrequired Lifecycle Completionとの必要関係で判断する。

次の情報は証拠の由来や作業履歴として利用できる。Goal evidenceとして使う場合は、それ自体がSuccess Criterionを直接示す必要がある。

- reportの存在
- commitの存在
- Ticket/Roadmap状態
- 作業時間
- セルフレビュー
- より狭いテストの成功

## 6. Verification Side Effects

検証は次へ分類する。

- `read_only`
- `generated_output`
- `repository_write`
- `external_side_effect`

preflightは副作用を持つverificationを本実行しない。
runは現在scope/authorizationの範囲で実行する。

## 7. Run Status

- `running`
- `human_pending`
- `revision_required`
- `goal_revision_required`
- `blocked`
- `time_exhausted`
- `unavailable`
- `scope_complete`

`scope_complete`は現在Agent Scriptの`execution_stage: run`に属する実行scopeが完了したことだけを意味する。
Goal達成は`agent-script-audit`だけが判定する。
`review_pending`はEvidence Ledgerの状態であり、Runの終了理由ではない。

## 8. 継続と停止

同じrunで継続する条件は次の全てである。

1. current scope内に実行可能な次手がある。
2. その次手が新しい証拠または状態変化を生む見込みがある。
3. 利用可能な時間・環境が残る。

停止候補が生じたら、終了前に`execution_stage: run`に属する残るrequired work全体を再監査し、各workを`runnable | human_pending | resource_pending | revision_required | complete`へ分類する。
`runnable`が1件以上あり、時間・環境が残る場合はRunを終了せず`running`を維持する。個別の待機や局所的な`no_progress`をRun全体へ昇格させない。

Runを停止できるのは、`scope_complete | time_exhausted | blocked | human_pending | revision_required | goal_revision_required | unavailable`のいずれかを、全残作業監査と直接対応させて記録できる場合である。
`human_pending`の必要条件は、判断待ちのworkがあることではなく、その判断なしには残るrequired scopeで安全かつ有意な進捗を得られないことである。
同じ入力・操作・失敗を繰り返して情報が増えない場合は、そのworkを`no_progress`として局所化し、他の`runnable` workを再選択する。全required scopeで有意な次手がなくなった場合だけRun全体を`blocked / no_progress`にする。
Goalを維持したまま経路を直す必要がある場合は`revision_required`にする。Goal自体の変更が必要なら`goal_revision_required`にする。

## 9. Goal Acceptance and Transition

Goal達成判定は`agent-script-audit`がapprovedな`goal.md`のTo-Be / Success Criteriaを現在の直接証拠で監査して決める。

```text
scope_complete ≠ goal_achieved
```

Goal Achievedはapproved GoalのSuccess Criteriaと現在の直接証拠の対応で決定する。Plan、Ticket、commitはその証拠の由来を追跡する情報として扱う。
`goal_achieved`以外では`gap_ids`、`next_action`、`revision_target`、`resume_condition`、`requires_user_decision`、`no_progress`を記録する。利用者判断・資源不足・no progress・予算切れでなければfull development flowを停止せず、`run` / `refine` / `align`へ自律復帰する。

## 10. Workspace Closure

`agent-script-audit`のGoal判定と、Workspaceを終了状態へ遷移させる管理処理は別である。
`agent-script-close`はClose Precheck、closure-required Related Ticket / Roadmap、required lifecycle management commit、Final Git Clean Checkを実行し、Final Closure Gateをpassした場合だけ通常`closed`へ遷移する。

- `close_pending`: Goal Audit後のLifecycle Completionを進めている非終端状態。
- `closed`: 通常終了。Goal判定は別フィールドで保持する。
- `closed_with_open_items`: 未完了事項を残して利用者判断で終了。
- `paused`: 再開前提の一時停止。
- `blocked`: 外部条件または判断待ちでWorkspace全体を進められない。
- `cancelled`: Goalへの作業を中止。

`closed`を`goal_achieved`の代用にしない。Goal達成済みでもRelated Ticket未完了またはWorkspace由来の未commit差分が残る場合、原則`closed`にしない。
current Workspaceに`closure_required`なRelated Ticketがあり、project policyがTicket/Roadmap closureを標準lifecycle workとして定義する場合、そのTicket/Roadmap処理と必要なrepository commitはcurrent Route authorizationの範囲で実行してよい。push、deploy、レポートのアップロードを含む外部送信等は別途明示許可を必要とする。

## 11. Git

Git操作がcurrent Routeに含まれる場合は標準Git CLIを使い、`agent-execution-security.md`の安全原則に従う。


## 12. Commit and Lifecycle Work

repository writeを行うRouteでは、`agent-script-create`が検証済み論理単位のCommit checkpointを計画し、`agent-script-run`がrequired verification pass後に実行する。通常子workとRouteに明示されたcommitは同じauthorized scopeの部分集合として扱う。

CommitやTicket/Roadmap状態は、それ自体がSuccess Criterionでない限りGoal evidenceではない。一方で、project/workspace policyがrequired lifecycle workとして定義している場合は、通常Workspace `closed`の前提条件になる。
