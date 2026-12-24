// 依頼の掲示板の画面と、選んだ依頼の案内。
import { gradeOf, leadOf, noticeList, RANKS, reasonOf } from "./notice-board.ts";

const byId = (id) => document.getElementById(id);

function element(tag, text, parent, props) {
  const item = Object.assign(document.createElement(tag), props);
  item.append(text);
  parent?.append(item);
  return item;
}

/** refusal は、開けないときに理由を返す。空の文字なら何も言わない。 */
export function createNotice({ areas, boards, wallet, say, refusal }) {
  const panel = byId("notice");
  let picked = null;
  let current = null;
  const extras = [];

  const open = () => !panel.hidden;
  function hide() {
    if (!open()) return;
    panel.hidden = true;
    document.body.classList.remove("reading");
    /** @type {HTMLElement} */ (document.activeElement)?.blur();
  }

  function cancel() {
    picked = null;
    if (open()) render();
  }

  function pick(entry) {
    // 目印は同じ物を使い続ける。毎コマ作ると、町の光が作り直される
    picked = { ...entry, mark: { ...entry.start, kind: "picked" } };
    hide();
    say(`「${entry.title}」へ案内するよ`);
  }

  function button(text, parent, label, onClick, props) {
    const item = element("button", text, parent, props);
    item.setAttribute("aria-label", label);
    item.addEventListener("click", onClick);
    return item;
  }

  function row(entry, list) {
    const { board, mission, title } = entry;
    const item = element("li", "", list);
    const words = element("div", "", item);
    element("b", title, words);
    const grade = mission?.exam && gradeOf(wallet);
    element("small", grade ? `${grade.name}：草を${grade.count}本、${grade.seconds}秒` : entry.about, words);
    element("small", `報酬 ${entry.reward}・終えた回数 ${entry.times}回${mission?.night || mission?.nightOnly ? "・夜だけ" : ""}`, words);
    const reason = mission && reasonOf(board, mission);
    if (reason) element("small", reason, words, { className: "why" });
    const chosen = picked?.key === entry.key;
    button(chosen ? "案内をやめる" : "案内する", item, `${chosen ? "案内をやめる" : "案内する"}：${title}`,
      () => (chosen ? cancel() : pick(entry)), { disabled: !chosen && Boolean(reason), className: chosen ? "on" : "" });
    if (mission?.exam) ranks(entry, item);
  }

  function ranks(entry, item) {
    const passed = wallet.rank ?? 0;
    element("small", passed ? `合格：${RANKS[passed - 1].name}まで` : "まだ合格した級はないよ", item, { className: "passed" });
    const bar = element("div", "", item, { className: "ranks" });
    RANKS.forEach((grade, i) => {
      const next = button(grade.name, bar, `${grade.name}を受ける`, () => {
        wallet.exam = i;
        pick(entry);
      }, { disabled: i > passed || entry.board.active });
      next.setAttribute("aria-pressed", gradeOf(wallet) === grade);
    });
  }

  function render() {
    const list = byId("notice-items");
    list.replaceChildren();
    let area;
    for (const entry of noticeList(areas, boards)) {
      if (entry.area !== area) element("li", (area = entry.area), list, { className: "area" });
      row(entry, list);
    }
    for (const extra of extras) extra(list);
    byId("notice-note").textContent = current?.active ? "依頼の途中。終えると、選んだ依頼へ案内するよ" : "選ぶと、地図と案内が始まる場所を示すよ";
  }

  byId("notice-close").addEventListener("click", hide);

  return {
    hide,
    cancel,
    /** 依頼の後ろに並べる行を足す遊びは、一覧を受け取る関数を渡す。 */
    addRows: (fill) => extras.push(fill),
    get open() {
      return open();
    },
    get picked() {
      return picked?.title ?? null;
    },
    get box() {
      return panel.getBoundingClientRect();
    },
    show() {
      const reason = refusal();
      if (reason !== null) return reason && say(reason);
      render();
      panel.hidden = false;
      panel.scrollTop = 0;
      document.body.classList.add("reading");
    },
    /** 選んだ依頼が始まったら、案内の役目は終わり。 */
    started(title) {
      if (picked?.title === title) picked = null;
    },
    /** 地図、町の目印、依頼の表示に渡すもの。依頼の途中は、その依頼の案内を優先する。 */
    view(board) {
      current = board;
      if (!picked) return board;
      const { mission, mark } = picked;
      if (mission) picked.board.choose(mission);
      if (board.active) return board;
      // 相手の住人が移ると、始まる場所も移る
      Object.assign(mark, { x: picked.start.x, z: picked.start.z });
      const lead = leadOf(picked);
      const { money, timeLeft } = board;
      return {
        active: false, stage: null, mission: board.mission, money, timeLeft,
        targets: [...board.targets.filter((t) => t.x !== mark.x || t.z !== mark.z), mark],
        guide: (asking) => (asking && board.questOf(asking)) || lead,
      };
    },
  };
}
