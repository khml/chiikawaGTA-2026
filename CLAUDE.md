# ちいかわタウン

## 概要
ちいかわたちを操作して草原の町を歩き、車を運転し、ミッションと買い物をするブラウザゲームの試作。
キャラクターの権利は原作者側にあるため、外部への公開は利用者の明示の指示なしに行わない。

## 技術スタック
- ゲーム: JavaScript（ES Modules）、Three.js。`prototype/` にある
- ビルド: esbuild と glTF Transform。配る版（`dist/site/`）はプログラムとモデルを分け、手元の確認用（`dist/index.html`）は1つのHTMLにすべて埋め込む
- テスト: `node --test`（計算）と、画面なしのChrome（操作）
- 3Dモデル: Blender（`bpy`）のPythonスクリプト
- 制約: 2.0から、1ファイルの大きさの上限はなく、WASMを使ってよい。デプロイ先はHTTPだけなので、WebGPUは使えないことがある（使えないときはWebGLで描く）。localStorageも使えないことがある

## 開発モデル
- プロダクトの完成状態は `docs/product/product-<version>.md` で管理する
- Product GoalはTo-Beを管理し、現在の実装状態に合わせて書き換えない
- 作業の順序、依存関係、現在の進捗は `docs/roadmap.md` で管理する
- 各チケットに対象目標、埋める差分、貢献内容を記載する
- 目標が未作成、草案、または未確定の場合は通常の実装を開始しない
- 雛形作成や目標文書への記入は承認を意味しない。利用者の明示確認後に承認済みとして扱う
- 目標の意味を変更するときは、理由と影響を記録し、利用者の明示確認を得る
- Ticket完了とProduct Goal全体の完成を混同しない
- 通常の実装・機能変更・修正は、一つのGoalにつき `reports/workspaces/<workspace-id>/` のAgent Workspaceで管理する。明示的に別の手順を指定されない限り、開発前に @docs/agent-development-process.md を読む
- 標準ライフサイクル: `agent-script-align → agent-script-refine（create ↔ preflight）→ agent-script-run → agent-script-audit → agent-script-close`
- 実行許可（`scope_authorized`）、証跡、Goal監査、Workspace終了の判定は @docs/agent-execution-authorization.md を正本とする
- 資料間の関係は @docs/development-model.md を参照する

## コマンド
```sh
cd prototype
npm run build                   # dist/ を作る。src や assets/models を変えたら必ず行う
npm test                        # 計算のテスト
npm run test:browser -- --list  # 走らせずに、確認の候補、時間の目安、おすすめを見る
npm run test:browser            # ブラウザでの操作確認のうち、変えたファイルに関わるもの（ビルド後に行う）
npm run test:browser -- --level 全件   # 段階を選ぶ（しない、計算だけ、さっと、関係分、全件）
npm run test:browser -- touch   # 名前に touch を含む確認だけ
npm run test:browser -- touch --shots   # 画面写真も撮る
```

### 確認の範囲の決め方
- 作業の始めに `--list` で候補を出し、おすすめの段階、その理由、確かめないものを利用者に示して、範囲を選んでもらう。指定がなければ「関係分」にする
- 走らせなかった確認は「未確認」と報告し、合格に数えない
- 選び方の詳細は `prototype/README.md` の「ブラウザでの確認の選び方」にある

- 3Dモデルの作り直し: `scripts/modeling/build_characters.py` の先頭にあるコマンド

## Git 運用
- 状態確認（status・diff・log・show）と stage・commit・`git mv` は許可。merge、branch/worktree の変更は都度確認。push、`reset --hard`・`clean`・`checkout --`・stash・restore・rebase・amend・`branch -D` は `.claude/settings.json` で拒否しているため、必要な場合はユーザーへ実行を依頼する
- commit メッセージは日本語
- 1 commit = 1 つの論理的な変更
- Git操作は標準のGit CLIを使い、`docs/agent-execution-security.md`の安全原則に従う。変更前後に状態と差分を確認し、無関係な既存変更を上書き・stage・commitしない。破壊的操作やpushは必要な明示許可なしに行わない
- 完了時は対象Ticketのfrontmatter、本文、配置、受入条件、証跡、Roadmapリンクを目視で突合し、Git由来の証拠が必要な場合は標準のGit CLIで対象repository、revision、commit到達性を確認する

## チケット運用
- `tickets/` にテキストファイルで管理（`<4桁番号>_<チケット名>.txt`）
- 新規filenameのチケット名は、禁止されたサブチケット形式との曖昧さを避けるため、1個以上のASCII数字に続く`_`で始めない（例: `0043_1_機能A.txt`は不可）
- 採番はAgent PortalのCLI `apcli` で行う（利用方法: apcli スキル）
- 操作する本人を毎回選ぶ: サービスを使うコマンドの前に `--profile <name>` を付けるか `APCLI_PROFILE` を設定する。接続先と資格情報はprofileが持つ。他人のprofileで操作しない。profileが無いときは apcli スキルの「profileが無いとき」に従い、ユーザーが依頼した場合だけ `apcli profile create` で作る
- 初期設定: `project-init` で明示した system code を `apcli config init --system <code>` で `.apcli.toml` に保存する。`.apcli.toml` は秘密を含まない設定だけを持ち、接続先は書かない
- 生成projectのroot directoryではPATH上の`apcli`を使い、`command -v apcli`と`apcli config show`でsystemがproject-localの`.apcli.toml`から来ていることを確認する
- ローカルのファイルを採番元・fallbackとして使用しない
- フロントマターの `status` フィールド（正準）および「チケットステータス」セクションはユーザーのみ更新可能（詳細: @.claude/rules/ticket-workflow.md）
- `tickets/done/` 内は通常の対応対象ではない。ただし、明示的なレビュー・監査依頼、またはautonomous-enhanceのrootクロージング権限による証跡付き整合化は例外とする
- 詳細: @.claude/rules/ticket-workflow.md

## レポート
- Agent Workspace（`reports/workspaces/<id>/`）をGoal、Route、実行、監査、closureの主要な開発記録とする
- チケット運用が別の完了サマリーを必要とする場合だけ `reports/` へ簡易レポートを出力する
- reports/ は git に commit しない

## サブエージェント運用
- root/main セッションのみがオーケストレーション（起動・並列実行・結果統合）を担当。再委譲は禁止
- 書き込み role: developer / test-engineer / architecture-doc-builder。architecture-doc-builder はアーキテクチャ文書から構成図HTMLを生成・更新するClaude専用のroleで、Codex側に対応物はない
- read-only role（researcher / planner / reviewer / doc-contract-reviewer / security-auditor / market-researcher / handoff-auditor / preflight_agent）は findings を最終応答で返し、保存は親が行う。preflight_agent は `agent-script-preflight` の独立検証を fresh context で行う
- モデルは各 role の frontmatter に明示（暗黙の継承に依存しない。preflight_agent だけは `model: inherit` を明示してroot/mainのモデルを使う）。Opus 実装は planner の判定・理由明記がある場合のみ、親がモデル上書きで起動
- base-model-handoff はユーザーが明示的に依頼した場合だけ起動する
- 詳細: @~/.claude/rules/subagent-orchestration.md

## ドキュメント契約
コード・テスト・コメント・コミットは各層で語る内容を分担する。書くときは 4 層すべてを守る。
- コード → How（どう実現するか。命名と構造で表現）
- テストコード → What（何を保証するか。テスト名・アサーションが仕様を語る）
- コミットログ → Why（なぜこの変更をしたか。背景・意図）
- コードコメント → Intent / Why not（コードから自明でない目的、なぜ他案を採らないか / なぜ変えてはいけないか。How の言い換えは書かない）
- 詳細・レビュー時の扱い: @~/.claude/rules/doc-contract.md

## 言語
- ユーザーとのやり取り・ドキュメント・コメントは日本語
