// セーブの書き出しと読み込みの画面。決まりは save-file.js。
import { MAX_BYTES, openSave, packSave, readRecords, REFUSALS, replaceRecords, sealWrites, summarize } from "../save-file.js";
import { createSheet, element } from "../sheet.js";
import { onPress } from "../touch.js";

const STYLE = `
#save p { margin: 8px 0; }
#save .stack { display: grid; gap: 8px; margin: 8px 0; }
#save [role=status]:empty { display: none; }
#turn #save-open { font-size: 11px; }
`;

const pad = (n) => String(n).padStart(2, "0");
const fileName = (now) => `chiikawa-town-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.json`;

const describe = ({ money, creatures, photos }) => `お金 ${money}円、図鑑 ${creatures}種類、写真 ${photos}枚`;

// ページはHTTPなので、安全な接続が要る showSaveFilePicker は使わない
function download(text) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = element("a", "", document.body, { href: url, download: fileName(new Date()) });
  link.click();
  link.remove();
  // すぐに消すと、保存が始まる前に中身がなくなるブラウザがある
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function usable(storage) {
  try {
    return Number.isInteger(storage?.length);
  } catch {
    return false;
  }
}

export function create(town) {
  element("style", STYLE, document.head);
  const sheet = createSheet({ id: "save", title: "セーブ", onClose: reset });
  const status = element("p", "", sheet.body);
  status.setAttribute("role", "status");

  const button = (label, parent, action) => {
    const item = element("button", label, parent, { type: "button" });
    item.addEventListener("click", action);
    return item;
  };

  const out = element("div", "", sheet.body, { className: "stack" });
  element("small", "いまの進み具合を、写真もいっしょにファイルにするよ", out);
  button("ファイルに書き出す", out, write);

  const into = element("div", "", sheet.body, { className: "stack" });
  element("small", "書き出したファイルから、続きを遊ぶよ", into);
  const picker = element("input", "", into, { type: "file", accept: ".json,application/json", hidden: true });
  button("ファイルを選ぶ", into, () => picker.click());
  picker.addEventListener("change", () => read(picker.files[0]));

  const confirm = element("div", "", sheet.body, { id: "save-confirm", hidden: true });
  const incoming = element("p", "", confirm);
  const current = element("p", "", confirm);
  element("small", "置き換えると、いまの記録は消えて、町を開き直すよ。ほかのタブで開いていたら閉じてね", confirm);
  const answers = element("div", "", confirm, { className: "stack" });
  let chosen = null;
  button("置き換える", answers, apply);
  button("やめる", answers, () => {
    reset();
    status.textContent = "何も変えなかったよ";
  });

  // 元に戻せなかったときに、読み込む前の記録を手元に残せるようにする
  let rescued = null;
  const rescue = button("読み込む前の記録を書き出す", sheet.body, () => download(packSave(rescued)));
  rescue.hidden = true;

  function reset() {
    // 読んでいる途中のファイルを、閉じたあとや選び直したあとに出さない
    chosen = null;
    confirm.hidden = true;
    picker.value = "";
  }

  function write() {
    try {
      // まだ残していないお金を入れる
      town.save();
      download(packSave(readRecords(town.storage)));
    } catch {
      status.textContent = "書き出せなかったよ";
      return;
    }
    status.textContent = town.shop.storage && town.album.kept
      ? "書き出したよ。ファイルは大事にしまってね"
      : "書き出したけれど、残せていなかった分は入っていないかも";
  }

  async function read(file) {
    if (!file) return;
    reset();
    status.textContent = "";
    const token = (chosen = {});
    let save;
    try {
      save = file.size > MAX_BYTES ? { refusal: REFUSALS.large } : openSave(await file.text());
    } catch {
      save = { refusal: REFUSALS.broken };
    }
    if (chosen !== token) return;
    if (save.refusal) {
      status.textContent = `${save.refusal}。いまの記録はそのままだよ`;
      return;
    }
    chosen = save;
    incoming.textContent = `${new Date(save.savedAt).toLocaleString("ja-JP")}の記録：${describe(summarize(save.records))}`;
    town.save();
    current.textContent = `いまの記録：${describe(summarize(readRecords(town.storage)))}`;
    confirm.hidden = false;
    confirm.scrollIntoView({ block: "nearest" });
  }

  const tabs = typeof BroadcastChannel === "function" ? new BroadcastChannel("chiikawa-town-save") : null;
  // ほかのタブが古い状態を書き戻すと、読み込んだ記録が消える
  if (tabs) tabs.onmessage = reopen;

  function reopen() {
    sealWrites(Storage.prototype);
    location.reload();
  }

  function apply() {
    if (!chosen?.records) return;
    const { records } = chosen;
    reset();
    const { replaced, before } = replaceRecords(town.storage, records);
    if (replaced) {
      status.textContent = "読み込んだよ。町を開き直すね";
      tabs?.postMessage("replaced");
      reopen();
    } else if (before) {
      rescued = before;
      rescue.hidden = false;
      status.textContent = "読み込めず、元にも戻せなかったよ。下のボタンで、読み込む前の記録を残してね";
    } else {
      status.textContent = "読み込めなかったよ（空きが足りないのかも）。いまの記録はそのままだよ";
    }
  }

  /** only は "out" か "into"。なければ両方出す。 */
  function open(only) {
    if (sheet.open) return sheet.hide();
    if (town.occupied) return town.say("いまは、セーブを開けないよ");
    const ready = usable(town.storage);
    out.hidden = !ready || only === "into";
    into.hidden = !ready || only === "out";
    status.textContent = ready ? "" : "このブラウザでは記録を残せないので、書き出しも読み込みもできないよ。保存を止める設定や、プライベートな画面かもしれないよ";
    sheet.show();
  }

  town.addMenu("セーブを書き出す", () => open("out"));
  town.addMenu("セーブを読み込む", () => open("into"));
  // PCには「☰」がないので、右下のボタンの列に置く
  const turn = document.getElementById("turn");
  const pc = element("button", "セーブ", null, { id: "save-open", type: "button", title: "セーブを書き出す・読み込む" });
  turn.prepend(pc);
  onPress(pc, () => open());

  return {
    id: "save",
    get open() { return sheet.open; },
    get box() { return sheet.box; },
    close: () => sheet.hide(),
  };
}
