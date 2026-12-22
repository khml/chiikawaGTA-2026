# Goal-Driven Agent Development Process

この文書は、template内の通常の開発で使うGoal-driven iterative developmentの正本である。
一つの開発Goalにつき一つのAgent Workspaceを使い、Goal、Workspace固有の運用契約、利用者判断、達成経路、実行状態、証拠、終了状態をそれぞれ別の正本として管理する。

## 用語

- **Agent Workspace**: 一つの開発Goalをalign、refine、run、audit、closeする作業単位。`reports/workspaces/<workspace-id>/`に置く。
- **Goal**: `goal.md`に記録する、As-Isから到達したいTo-BeとSuccess Criteria。
- **Workspace Contract**: `workspace.md`に記録する、そのWorkspaceで現在有効なローカルルール、一時ルール、利用資源、プロセス拡張。
- **Decision**: `decisions.md`に記録する、利用者または所有者が確定した現在有効な判断。
- **Route**: Goal達成と正常なLifecycle Completionへ到達するための現在経路。`tasks.md`、`plan.md`、`agent-script.md`の組。
- **Task**: Goal達成または正常なLifecycle Completionに必要な作業項目。`tasks.md`でrequired / follow_up / excluded / baselineに分類し、requiredには`requirement_source`と`execution_stage`を持たせる。
- **Work**: Agent Script上で依存関係、完了条件、verification、evidence producer、`execution_stage: run | close`を持つ実行単位。
- **Scope**: current Goal、Workspace Contract、active Decisions、current Route、authorizationから定まる現在の実行境界。
- **Evidence Producer**: Success Criterionまたはrequired conditionを判定する証拠を生成するWorkまたはverification。
- **Finding**: preflight、run、調査で観測した、現在RouteやWorkspace運用へ影響する事実・不足・制約。
- **Revision Proposal**: Findingを解消するための最小変更案。
- **Reactivation / Review Condition**: excluded/deferred Findingやtemporary rule、Decisionを再検討する条件。
- **Scope Complete**: current Agent Scriptの`execution_stage: run`に属するrequired scopeが完了した状態。
- **Goal Achieved**: approved GoalのSuccess Criteriaをcurrent evidenceで満たした状態。
- **Generation Quality Gate**: CreateがRoute保存前に行う品質ゲート。Structural / Goal Coverage / Lifecycle Coverageを全てpassさせる。
- **Goal Coverage**: 各Success Criterionについて、実現Workからverification、evidence producer、Audit判定までがつながっている状態。
- **Lifecycle Coverage**: Commit checkpoint、Audit、Close Precheck、Related Ticket/Roadmap、Lifecycle Management Commit、Final Git Clean Check、Final Closure Gateなど、適用される正常終了工程がRouteに含まれている状態。
- **Commit Checkpoint**: required verificationをpassした論理単位を、意図したpathだけstageしてcommitするRoute上の保存点。
- **Commit Ledger**: Run中に作成したcommit SHA、covered work、verification、残存diffを記録する台帳。
- **Close Precheck**: Goal Audit後、Ticket/Roadmap等の管理変更を始める前に、通常closureを安全に進められるか確認する事前ゲート。
- **Final Git Clean Check**: Workspace由来の未commit差分が残っていないことを、pre-existing/unrelated changeと区別して確認する終了前Git検査。
- **Lifecycle Management Commit**: Ticket/Roadmapなど、Goal成果物以外のrequired lifecycle管理変更を保存するcommit。
- **Final Closure Gate**: Goal Result、Related Ticket/Roadmap、required commits、Final Git Clean Check、pending Decision/verificationを確認し、通常`closed`へ遷移できるか判定する最終ゲート。
- **Lifecycle Completion**: Commit、Audit、Close Precheck、Related Ticket/Roadmap、Lifecycle Management Commit、Final Git Clean Check、Final Closure Gate等、通常Workspace終了に必要な管理工程が完了した状態。
- **Workspace Closed**: Goal Resultと独立して、Final Closure Gateを通過してWorkspace lifecycleを終了状態へ遷移させた状態。

## 標準ライフサイクル

```text
user prompt
  ↓
agent-script-align
  ↓
agent-script-refine
  │  ├─ agent-script-create
  │  │    └─ Generation Quality Gate
  │  ├─ agent-script-preflight
  │  │    └─ independent validation
  │  └─ 両方passするまで最小revision
  ↓
agent-script-run
  │  └─ verified logical-unit commits
  ↓
agent-script-audit
  │  ├─ goal_achieved → close
  │  └─ 未達 → run / refine / alignへ復帰
  ↓
agent-script-close
     ├─ Close Precheck
     ├─ Related Ticket / Roadmap completion
     ├─ lifecycle management commit
     ├─ Final Git Clean Check
     └─ Final Closure Gate → closed
```

preflight、run、auditでFindingまたはGapが得られた場合は、同じWorkspace内で必要な工程へ戻る。利用者判断・資源不足・no progress・予算切れでない限り、Goal未達だけを理由にfull development flowを停止しない。

```text
Finding
  ↓
Goal / Workspace Contract / Active Decisionsを確認
  ↓
History照合
  ↓
Goal / Lifecycle relevance / minimum revision / scope growth check
  ↓
agent-script-create
  ↓
agent-script-preflight
  ↓
ready または自律解消不能な停止理由
```

Goalの意味変更は利用者判断を必要とする。

Workspace ContractやDecisionの変更が必要な場合は、それぞれの責任境界に従って更新してからRouteを再評価する。

## Agent Workspace

```text
reports/workspaces/<workspace-id>/
├── goal.md
├── workspace.md
├── decisions.md
├── tasks.md
├── plan.md
├── state.md
├── history.md
├── agent-script.md
├── preflight/
│   └── <NNN>.md
├── runs/
│   └── <NNN>/run.md
├── audit.md
└── closure.md
```

### ローカルCLIによる開始準備と点検

Ticket付きの新規作業では、alignが`apcli process start`へsystem・Ticket・分岐元を渡し、返されたworktreeとWorkspaceを使う。
CLIはbranch、worktree、draftのひな型を準備する。Goalの意味、承認、実行許可はalignと現在の依頼で扱う。
既存Workspaceでは`apcli process inspect`だけを使い、記録の不足・参照・版を点検する。
read-onlyのPreflightからも使えるが、構造の整合はCreate品質ゲート、独立Preflight、Goal Auditの代わりにはならない。

Ticketなし、独自配置、旧CLIでは既存の手動経路を維持する。
一つのGoalに複数Ticketがある場合も、管理WorkspaceをTicketごとに分割しない。
新規stateの`workspace_format: 1`は記録形式を識別する値であり、GoalやRouteの版ではない。
既存Workspaceを点検するために形式キーを自動で追記しない。
具体的な手順と失敗時の扱いは[ローカル開始準備と点検](agent-process-local.md)を参照する。

## ファイルの責任

| ファイル | 正本とするもの |
| --- | --- |
| `goal.md` | As-Is、To-Be、Success Criteria、Non-Goals、Goal承認状態 |
| `workspace.md` | Workspace固有の現在有効な運用ルール、一時ルール、資源、プロセス拡張、Related Tickets |
| `decisions.md` | 利用者/所有者が確定した現在有効な判断と再検討条件 |
| `tasks.md` | Goal達成またはLifecycle Completionに必要な現在の作業集合とfollow-up/excluded/baseline |
| `plan.md` | Tasksをどう実現・検証し、Commit・Audit・Ticket/Roadmap・Final Git Check・Closeまで完了するかという現在の戦略 |
| `state.md` | current versions、phase、current preflight/run/audit、pending状態 |
| `history.md` | Finding、revision、rule/decision変更の経緯と再検討条件 |
| `agent-script.md` | current Routeを実行可能なWork graphへ変換したもの |
| `preflight/*.md` | current Routeに対する副作用なしvalidation結果とFinding |
| `runs/*/run.md` | 実行中のCurrent Execution Stateとevidence |
| `audit.md` | GoalのTo-Be / Success Criteriaに対する最終監査 |
| `closure.md` | Workspace終了種別、残作業、管理処理、再開条件 |

## 契約の境界

### Goal Contract

`goal.md`は「何を実装するか」ではなく「どの状態を実現するか」を記録する。
少なくともAs-Is、To-Be、Success Criteria、Non-Goalsを持つ。
To-Be、Success Criteria、Non-Goalsの意味変更は利用者の明示指示なしに確定しない。

### Workspace Contract

`workspace.md`はこのWorkspaceで現在有効なローカル運用契約である。
次のような情報を置ける。

- Workspace固有の作業ルール
- 一時的な環境・運用制約
- 利用可能な参照実装、fixture、外部資源
- 標準ライフサイクルへ追加するprocess extension
- Related Ticketsと通常closure時の`closure_required`

各temporary ruleはReview ConditionまたはExpires Atを持つ。
`workspace.md`はGoal、project-wide policy、security boundary、authorizationを変更または緩和しない。
現在有効な契約だけを保持し、変更理由は`history.md`へ記録する。

### Decision Register

`decisions.md`は利用者または所有者の判断を保持する現在契約である。
後続工程が再判断すると利用者意図やProduct上の意味が変わる事項を記録する。
通常の可逆な実装判断はRoute内のadopted decisionとして扱い、Decision Registerへ集約しない。

Decision statusは原則として次を使う。

- `proposed`: 判断待ち。現在契約として適用しない。
- `active`: current Workspaceで有効。
- `superseded`: 後続Decisionで置換された。
- `revoked`: 明示的に無効化された。

active DecisionがWorkspace Ruleを置換する場合は、対応するRuleを同じrevisionで更新し、Decision IDとHistory entryを相互参照する。

### Current State

`state.md`は短い状態ポインタであり、判断理由や詳細な証拠を複製しない。
少なくとも次を追跡する。

```text
workspace_id
goal_version
workspace_version
decisions_version
tasks_version
plan_version
agent_script_version
phase
status
refinement_iteration
refinement_status
current_preflight
current_run
current_audit
closure_kind
closed_at
closure_report
goal_revision_pending
workspace_revision_pending
decision_pending
route_revision_pending
```

### History

`history.md`は過去の経緯を記録する履歴である。
現在有効なGoal、Workspace Rule、Decision、Routeを決める正本にはしない。
新しいFindingやrule/decision revisionが発生したとき、既存の経緯やReactivation / Review Conditionを照合するために使う。

## Route構築と最小修正原則

RouteはGoal、Workspace Contract、active Decisionsを満たす必要がある。
preflightまたはrunで問題が見つかった場合、問題を解消できる最も下位の層から修正する。

```text
Agent Script
  ↓
Plan
  ↓
Tasks
  ↓
Workspace Contract
  ↓
Goal
```

- 変換ミスならAgent Scriptだけを直す。
- 順序・依存・verification/evidence経路の不足ならPlanを直す。
- Goal達成またはrequired Lifecycle Completionに必要な作業自体が不足する場合だけTasksを直す。
- Workspace固有の運用前提が不足または陳腐化している場合だけWorkspace Contractを直す。
- Goalそのものが誤っている、成立しない、利用者意図と異なる場合だけGoal revisionを提案する。

`decisions.md`は自律修正対象ではない。利用者/所有者の判断が必要な場合はproposed Decisionとして必要事項を提示し、回答後にactive Decisionとして記録する。

新しいrequired Task / Workには`requirement_source`と`execution_stage`を記録する。
Goal Delivery WorkはどのSuccess Criterionに必要かを説明する。Lifecycle Workは`lifecycle:commit`、`lifecycle:audit`、`lifecycle:ticket:<id>`、`lifecycle:roadmap`、`lifecycle:management-commit`、`lifecycle:git-clean`、`lifecycle:close`等のsourceを持たせる。
Goal Audit前にRunが扱うWorkは`run`、Goal達成後にCloseが扱うWorkは`close`とし、Close stageのWorkをRunの`scope_complete`条件へ混入させない。
Goal達成にも正常終了にも必須でない有益事項はfollow_up、excluded、baselineへ分類する。
Lifecycle WorkをGoal Success Criterionの直接証拠へ読み替えない。

## Revision Proposal

preflight/run/refineは経路不足を検出した場合、少なくとも次を記録する。

- finding
- revision_target: `agent_script | plan | tasks | workspace | goal`
- reason
- minimum_change
- related_success_criteria
- goal_change_required
- workspace_change_required
- decision_required
- scope_impact
- history_match

approved Goal、active Workspace Contract、active Decisions、authorizationを変えず、合理的な修正が一意または自明な場合は`agent-script-refine`が自律的にRouteを修正する。
Workspace Ruleの追加・変更が必要でも、Goal・scope・permission・Product判断を変えない局所的な運用補正であればrefineが`workspace.md`へ反映できる。利用者判断を必要とする場合はDecisionを要求する。

## Refineの二重品質ゲート

`agent-script-refine`はCreateとPreflightの両方をpassさせる。

### Create Generation Quality Gate

- **Structural Gate**: dependency、required condition、partial blockingが実行可能な形である。
- **Goal Coverage Gate**: 全Success Criteriaについて`SC → Task/Work → expected output → verification → evidence producer → Audit`がつながる。
- **Lifecycle Coverage Gate**: repository write時のCommit checkpoint、Audit、Close Precheck、Related Ticket/Roadmap、management commit、Final Git Check、Final Closure Gateが適用範囲に応じて計画されている。

Create GateがfailのままPreflightへ進めない。

### Preflight Independent Validation

PreflightはCreateの判定記録とは独立に、同じcurrent versionsに対してGoal Coverage、Lifecycle Coverage、Closure Ordering、Partial Blockingを再検証する。

Refineの`ready`は次の全てを必要とする。

```text
Create Structural Gate = pass
AND Create Goal Coverage Gate = pass
AND Create Lifecycle Coverage Gate = pass
AND Preflight = ready
```

各iterationではさらに次を確認する。

- **Goal Relevance Check**: Goal Delivery WorkがどのSuccess Criterionに必要か説明できる。
- **Lifecycle Relevance Check**: Lifecycle Workがproject/workspace policy上のrequired lifecycle sourceに結び付く。
- **Workspace Contract Check**: Routeがactive local/temporary rule、Related Tickets、process extensionを満たす。
- **Decision Check**: active Decisionと矛盾せず、proposed Decisionを確定済みとして扱わない。
- **Minimum Revision Check**: 問題を解消できる最も下位の層だけを変更する。
- **Scope Growth Check**: required work、変更対象、外部依存、required conditions、例外許可の増加にGoalまたはLifecycle上の必要理由がある。
- **History Check**: 過去Finding、Rule変更、Decision変更とReview Conditionを照合する。

同じFindingが同じ原因で繰り返し、新しい情報・状態変化・より小さい修正・別の安全なRouteを得られない場合は`no_progress`として停止する。

## Versionとstale

`goal.md`、`workspace.md`、`decisions.md`、`tasks.md`、`plan.md`、`agent-script.md`はversionを持つ。

- Goal変更 → Workspace Contract、Decisions、Tasks、Plan、Agent Script、Preflightを再評価する。
- Workspace Contract変更 → Tasks、Plan、Agent Script、Preflightの影響を再評価する。
- active Decision変更 → Workspace ContractとRouteへの影響を再評価する。
- Tasks変更 → Plan、Agent Script、Preflightを再評価する。
- Plan変更 → Agent Script、Preflightを再評価する。
- Agent Script変更 → Preflightを再実行する。

PreflightとRunはcurrent versionsに対してのみ有効である。

## Preflight

`agent-script-preflight`はCreateが構築したRouteを副作用なしで独立検証する。
Work graph、partial blocking、evidence producerに加え、全Success CriteriaのGoal Coverage、Commit checkpoint、Related Ticket/Roadmap、Final Git Check、Goal Audit、Workspace CloseまでのLifecycle Coverageと順序を確認する。

`ready`は「成果達成済み」を意味せず、「各Workが期待どおり成功した場合にGoal Acceptanceと正常終了まで到達できる計画構造が成立している」ことを意味する。

## Run停止ゲート

Run停止候補が生じたら、`agent-script-run`は終了前に`execution_stage: run`のrequired workを再監査する。
各残作業を`runnable | human_pending | resource_pending | revision_required | complete`へ分類し、`runnable`が1件以上あり時間・環境が残る場合は`running`を維持する。`execution_stage: close`のrequired workはGoal Audit成功後に`agent-script-close`が扱う。

## 達成と終了の四層

`agent-script-run`はcurrent RouteのAudit前Scope Completeを判定する。
`agent-script-audit`はGoalのSuccess CriteriaについてGoal Achievedを判定する。
`agent-script-close`はRelated Ticket/Roadmap、required lifecycle commit、Final Git Checkを完了してLifecycle Completionを判定する。
最後にFinal Closure Gateを通過してWorkspace Closedへ遷移する。

```text
scope_complete ≠ goal_achieved ≠ lifecycle_complete ≠ workspace_closed
```

Auditが`goal_achieved`以外の場合、Gapと`next_action`を記録し、利用者判断・資源不足・no progress等がなければ`run` / `refine` / `align`へ自律復帰する。

## Skillの責任

| Skill | 責任 |
| --- | --- |
| `agent-script-align` | Workspace初期化、Goal、Workspace Contract、Decision Registerの初期化と利用者合意 |
| `agent-script-refine` | Create品質ゲートとPreflight独立検証を反復し、両方passするRouteへ自律収束 |
| `agent-script-create` | Goal CoverageとLifecycle Coverageを満たすTasks/Plan/Agent Scriptを構築しGeneration Quality Gateを通す |
| `agent-script-preflight` | Create RouteをGoal/Lifecycle/Closure順序まで副作用なしで独立検証 |
| `agent-script-run` | Current Execution Stateを持って実装・検証し、検証済み論理単位をCommitする |
| `agent-script-audit` | Goalをcurrent evidenceで監査し、未達時のGap・復帰先・再開条件を決定 |
| `agent-script-close` | Close Precheck、Ticket/Roadmap、Git finalization、Final Closure Gateを通してWorkspace終了状態を確定 |

共通の実行許可、scope継承、evidence stateは`agent-execution-authorization.md`を参照する。
Git操作の安全原則は`agent-execution-security.md`を参照する。


## タイムラインに作業を共有する

共有する場合は、Workspaceの`timeline.toml`に本人profile、宛先origin、systemを記録します。以下は隔離した開発環境での例です。

```toml
enabled = true
profile = "agent-a"
origin = "http://127.0.0.1:18080"
system = "example"
```

共有が有効になると、Agent Scriptは計画の確定・改訂とWorkの開始・完了・回答待ちを記録した直後に、設定されたタイムラインへ報告します。
送信するGoalの要約と作業名は、宛先の利用者が閲覧できる内容であることを確認します。
共有停止は同じファイルの`enabled`を`false`にします。
宛先や本人を変更したい場合は、共有設定とCLI profileの両方の内容を確認します。
通信に失敗しても、ローカルのWorkspaceが作業の正本です。
