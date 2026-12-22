# Git操作の安全原則

この文書は、template内でGit操作を行うときの実務上の安全原則を定める。
`docs/agent-execution-authorization.md`がscope、authorization、evidence、完了判定の正本であり、この文書はそれを置き換えない。

## 基本方針

- 標準のGit CLIを通常の手段として使う。追加のGit実行基盤や専用recordを前提にしない。
- Git操作は現在のscope内で必要なものだけ行う。
- 作業開始前、各Commit checkpoint前、Final Closure Gate前に、少なくとも現在branch、`git status --short`、必要なdiffを確認する。
- 利用者や別作業による既存変更を勝手に捨てたり、scope外の変更をstage/commitしたりしない。
- `git push`は利用者の明示的な依頼またはプロジェクト規則で許可されている場合だけ行う。
- `git reset --hard`、`git clean`、強制push、履歴改変などの破壊的操作は、明示的な必要性と許可がない限り行わない。

## read-only Git操作

`status`、`diff`、`log`、`show`、branch/path列挙などのread-only操作は、通常のGit CLIで実行してよい。
結果を証拠として使う場合は、対象repository・branch・revisionが現在の作業対象と一致していることを確認する。

## repositoryを変更するGit操作

stage、move、commit、branch/worktree変更、merge等を行う場合は、次を確認する。

1. 変更対象が現在scopeに含まれている。
2. 既存の未コミット変更を把握し、無関係な変更を上書き・stage・commitしない。
3. 操作後に`git status --short`と必要なdiffを確認する。
4. commitする場合は、意図したファイルだけをstageし、commit内容を確認する。
5. branch/worktreeを使う場合は、対象branchと作業directoryを取り違えない。

tracked fileの移動には`git mv`を使ってよいが、履歴保持のための必須条件ではない。通常のfile moveを使った場合も、最終的なGit差分が意図どおりであることを確認すればよい。

## Gitが利用できない場合

Git CLIが存在しない、repositoryではない、権限不足などで必要なGit確認や操作ができない場合は、そのGit依存の作業を`unavailable`または`blocked`として記録する。
追加のGit実行基盤がないこと自体は停止理由にしない。

## scopeとの関係

Git操作のために新しい作業や影響範囲が必要になり、現在の`included_work`に含まれない場合は、自動追加せずscope変更として扱う。
Git操作が不要なworkを、別workのGit事情だけで停止しない。

## Commit checkpoint

repository writeを行う通常開発では、`agent-script-create`が検証済み論理単位のCommit checkpointをPlanへ入れる。`agent-script-run`はrequired verificationがcurrent passになった論理単位を、後続の独立変更へ進む前に適切な単位でcommitする。

- `1 Work = 1 Commit`を機械的に要求しない。
- verification未完了の中間状態を無理にcommitしない。
- commit前にstage scopeとstaged diffを確認する。
- pre-existing/unrelated changesをstageしない。
- template標準ではcommit messageを日本語にする。

## 完了との関係

Git status、commit、branch、diffなどが計画またはrequired conditionの指定証拠である場合だけ、evidence ledger / commit ledgerへ接続する。
commitが存在することやGit操作を行ったこと自体を、プロダクト成果のGoal evidenceとして扱わない。

通常Workspace `closed`の前にはFinal Git Clean Checkを行う。Workspaceが作ったpathに未commit差分が残る場合は原則`closed`にしない。Workspace開始前から存在したpre-existing/unrelated changesをGit baselineとcurrent evidenceで明確に区別できる場合は、それらを勝手にcommit/破棄せず残してよい。由来を安全に判別できないdirty changeがある場合はClosure Gateをfailさせる。
