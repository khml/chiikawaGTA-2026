# Development Model

このプロジェクトはProduct GoalとGoal-driven Agent Workspaceを分けて管理する。
Product Goalはバージョン全体のTo-Be、Agent Workspace Goalは一つの開発作業で実現する局所的なTo-Beである。

## 資料の役割

| 資料 | 役割 |
| --- | --- |
| `docs/product/product-<version>.md` | バージョン全体で実現するProduct Goal |
| `docs/roadmap.md` | 優先度、順序、依存関係、現在の進捗 |
| `tickets/` | Product Goalとの差分を埋める管理単位 |
| `reports/workspaces/<id>/` | 一つの開発Goalをalign/refine/run/audit/closeし、refine内でcreate/preflightを反復する作業台 |
| `docs/agent-development-process.md` | Agent Workspaceの標準ライフサイクル |

Product Goal、Ticket、Workspace Goalはそれぞれ別の責任を持つ。
Workspace GoalはProduct Goal、Ticket、利用者依頼から導き、上位Product Goalはversion-level targetとして保持する。

## 標準開発フロー

```text
Product Goal / Ticket / User Prompt
        ↓
agent-script-align
        ↓
Goal Workspace
        ↓
agent-script-refine
  (create quality gate ↔ preflight validation ↔ revision)
        ↓ ready
agent-script-run
  (implement / verify / logical-unit commits)
        ↓
agent-script-audit
  ├─ 未達 → run / refine / alignへ復帰
  └─ goal_achieved
        ↓
agent-script-close
  (Close Precheck → Ticket/Roadmap → management commit → Final Git Check → closed)
```

通常の実装・機能変更・修正は、明示的に別の短縮手順を指定されない限りこのフローを使う。
説明、調査のみ、単純なread-only review、既存資料の要約など開発を伴わない作業にはWorkspaceを必須化しない。

## 1. agent-script-align

一つのGoalにつき`reports/workspaces/<workspace-id>/`を作る。
利用者依頼と現状から`goal.md`のAs-Is / To-Be / Success Criteria / Non-Goalsを定義する。
同時に`workspace.md`へWorkspace固有の運用契約・一時ルール・資源・process extension・Related Ticketsを、`decisions.md`へ利用者/所有者の確定判断を記録する。Goal sourceのTicketは通常`closure_required: true`として記録する。
Goalの意味変更は利用者の明示指示なしに確定しない。

## 2. agent-script-refine

`agent-script-create`と`agent-script-preflight`を反復し、approved Goal、active Workspace Contract、active Decisionsを満たすRouteを`ready`へ収束させる。CreateはGeneration Quality GateでGoal CoverageとLifecycle Coverageを作り込み、Preflightは同じcurrent versionsを独立検証する。両方がpassして初めてreadyとする。

## 2.1 agent-script-create

approved Goalから`tasks.md`、`plan.md`、`agent-script.md`を作る。
`required`にはGoal Delivery WorkとLifecycle Workを置き、`requirement_source`で両者を区別する。さらに`execution_stage: run | close`でGoal Audit前後の責務を分ける。全Success Criteriaの実現・verification・evidence経路に加え、repository write時のCommit checkpoint、Goal Audit、Close Precheck、closure-required Related Ticket/Roadmap、management commit、Final Git Check、Final Closure GateをPlanへ組み込む。

preflight/runの手戻りではAgent Script → Plan → Tasksの順で最小修正し、Goalを最後の変更対象にする。

## 2.2 agent-script-preflight

Createが構築したRouteを副作用なしで独立検証する。
required evidenceとGoal評価だけでなく、Goal Coverage、Lifecycle Coverage、Closure Orderingまで確認する。
経路不足では変更せずrevision proposalを返す。

## 3. agent-script-run

preflight readyなcurrent routeだけを実装・検証する。
Run中の新情報でRoute不足が判明した場合はRevision Proposalを作り、`agent-script-refine`へ戻して自律修正可能なRoute不足を再収束させる。
Git repositoryでは、required verificationをpassした論理単位を計画済みCommit checkpointで適宜commitし、unrelated/pre-existing changesを混入させない。
`runs/<NNN>/run.md`をCurrent Execution Stateとする。

## 4. agent-script-audit

approved GoalのTo-Be / Success Criteriaに対して最終監査する。
Tasks、Plan、Run、commit、Ticket状態は証拠の追跡情報として参照し、Goal AcceptanceはSuccess Criteriaの直接証拠で判定する。
`goal_achieved`以外ではGap、next action、revision target、resume conditionを記録し、利用者判断・資源不足・no progress等がなければrun/refine/alignへ自律復帰する。

## 5. agent-script-close

Goal監査結果とWorkspaceの終了状態を分離して記録する。通常`closed`ではClose Precheck後にclosure-required Related Ticket、Roadmap同期、管理commit、Final Git Clean Checkを完了し、Final Closure Gateをpassさせる。Workspace由来の未commit差分や未完了Ticketが残る場合は原則`closed`にしない。push、deploy、レポートのアップロード等の外部処理は明示許可が必要である。

## Workspace Contract / Decisions / History / Current State

- `workspace.md`: このWorkspaceで現在有効なローカルルール、一時ルール、資源、process extension、Related Ticketsを持つ。
- `decisions.md`: 利用者/所有者が確定した現在有効な判断を持つ。
- `state.md`: 今のphaseとcurrent versionsだけを持つ。
- `history.md`: Finding、revision、rule/decision変更の経緯を持つ。

現在の作業判断は`goal.md`、`workspace.md`、`decisions.md`、current Route、`state.md`から行う。
`history.md`は新しいFindingや契約変更を過去の経緯と照合するときに使う。

## Product Goalとの境界

Product Goal文書はversion-level To-Beを表す正本として維持する。
Product Goalの意味変更では変更理由、影響、関連Ticketを記録し、利用者の明示確認を得る。

Workspace Goalが達成されてもProduct Goal全体が完成したとは限らない。
Goal audit後に`agent-script-close`でclosure-required Ticket/Roadmap管理処理、必要な管理commit、Final Git Checkを完了してからWorkspaceの終了状態を確定し、残るProduct Goal gapを再評価する。

## Product Goalの承認とversion

Product Goalはversionごとに`docs/product/product-<version>.md`を正本とする。
同じversionの編集履歴はGitで管理し、意味を変える場合は変更内容、理由、影響、関連Ticket、利用者の確認結果を記録する。

通常のプロダクト実装では、Product Goalが存在し、required decisionsが解決され、利用者承認が記録されたversionを上位入力として使う。
そのapproved Product Goalの範囲からWorkspace Goalを導く。

## Roadmap / Ticketとの関係

- RoadmapはProduct Goalへ到達する優先度、順序、依存、進捗を管理する。
- TicketはProduct Goalとの差分を埋める管理単位である。
- Agent Workspaceは一つの実開発Goalと、その達成経路・実行・証拠を管理する。
- `tickets/done/`は完了作業の履歴であり、Product Goal全体の完成を意味しない。
- `reports/workspaces/`は実行作業台であり、Product GoalやRoadmapの正本を置き換えない。

Ticketを実装するWorkspaceでは、`goal.md`に対象Product Goal/Ticketへの参照と「どのgapを閉じるか」を記録する。
Goal audit後は`agent-script-close`のClose Precheckを通し、`closure_required: true`のTicket/Roadmapを通常closure workとして更新・commitした後、Final Closure GateでWorkspaceをclosedにする。管理状態そのものをGoal evidenceにしない。
