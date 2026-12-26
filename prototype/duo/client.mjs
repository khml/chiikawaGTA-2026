import { course } from "./course.ts";
import { driftLevel } from "../src/race/drive.ts";
import { bindControls } from "./controls.mjs";
import { makeView } from "./view.mjs";

const $ = (id) => document.getElementById(id);
const rows = [...document.querySelectorAll(".row")];
const dots = [...document.querySelectorAll("#map circle")];
const colors = ["レッド", "ブルー"];
function clock(t) {
  const hundredths = Math.round(t * 100);
  return Math.floor(hundredths / 6000) + ":" + ((hundredths % 6000) / 100).toFixed(2).padStart(5, "0");
}

// +Zに走るとき車の左が+X。地図でも同じ向きに曲がって見えるようにする。
const onMap = ({ x, z }) => [66 - x, 65 - z];
function drawMap() {
  const line = Array.from({ length: 150 }, (_, i) => {
    return onMap(course.at(course.length * i / 150)).join(",");
  });
  for (const outline of document.querySelectorAll(".outline")) {
    const path = document.createElementNS(outline.namespaceURI, "polygon");
    path.setAttribute("points", line.join(" "));
    outline.prepend(path);
  }
}

let socket, state, slot, room = "", view, lastUpdate;
const active = () => state?.phase === "countdown" || state?.phase === "racing";
function send(message) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}
const clearControls = bindControls(active, send);

function screen(name) {
  for (const id of ["home", "unlock", "room", "pending", "failure", "hud"]) $(id).hidden = name !== id;
  $("menu").hidden = name === "hud";
  if (name !== "hud") {
    $("exitDialog").close();
    clearControls();
    view?.title();
  } else {
    $("guide").close();
  }
}
function lobby(previous) {
  const result = state.phase === "results";
  const ready = state.players[slot].ready;
  const other = state.players[1 - slot];
  const me = state.racers[slot];
  $("heading").textContent = result ? (me.rank === 1 ? "優勝！" : "レース結果") : "対戦ルーム";
  $("invite").hidden = result;
  if (result) {
    $("status").textContent = ready ? "再戦の返事を待っています。" :
      other.ready ? "相手が再戦を希望しています。" : "ふたりが再戦を選ぶとスタートします。";
  } else if (other) {
    $("status").textContent = ready ? "相手の準備を待っています。" : "ふたりが準備できたらスタート！";
  } else if (previous?.players[1 - slot]) {
    $("status").textContent = "相手が退出しました。同じリンクで招待できます。";
  } else {
    $("status").textContent = "招待リンクをもう1人に送ってください。";
  }
  rows.forEach((row, i) => {
    const p = state.players[i], racer = state.racers[i];
    row.querySelector("b").textContent = colors[i] + (i === slot ? "（自分）" : "");
    const label = row.querySelector("span");
    label.classList.toggle("ok", result ? racer.rank === 1 : !!p?.ready);
    if (result) {
      label.textContent = racer.rank + "位　" + (racer.finished === null ? "未完走" : clock(racer.finished));
      row.style.order = racer.rank;
    } else {
      label.textContent = !p ? "参加待ち" : p.ready ? "準備OK" : "準備中";
      row.style.order = i;
    }
  });
  $("ready").textContent = ready ? "取り消す" : result ? "再戦する" : "準備OK";
}

function drive() {
  const me = state.racers[slot], rival = state.racers[1 - slot];
  $("raceInfo").className = slot ? "blue" : "red";
  $("timer").textContent = clock(me.finished ?? state.time);
  $("place").textContent = state.phase === "countdown" ? colors[slot] : me.rank + "位";
  $("fieldSize").hidden = state.phase === "countdown";
  $("lap").textContent = me.lap;
  $("speed").textContent = Math.round(me.speed * 3.6);
  const level = driftLevel(me.charge);
  $("boost").textContent = me.boost ? "BOOST!" : level ? "BOOST " + "›".repeat(level) : me.drift ? "DRIFT" : "";
  let text = "";
  if (state.phase === "countdown") text = Math.max(1, Math.ceil(state.countdown));
  else if (state.time < 0.9) text = "GO!";
  else if (me.finished !== null) text = "ゴール！　相手の到着を待っています";
  else if (rival.finished !== null) text = "残り " + Math.ceil(20 - state.time + rival.finished) + " 秒";
  $("signal").textContent = text;
  $("signal").classList.toggle("note", state.time > 1);
  dots.forEach((dot, i) => {
    dot.classList.toggle("mine", slot === i);
    const [x, y] = onMap(state.racers[i]);
    dot.setAttribute("cx", x);
    dot.setAttribute("cy", y);
  });
  view.receive(state.racers, slot);
}

function disconnect() {
  const old = socket;
  socket = null;
  old?.close();
  state = null;
}
const errors = {
  full: "すでに2人が参加しています。空きができてからもう一度お試しください。",
  missing: "このルームは終了しています。新しい招待リンクを受け取ってください。",
  busy: "サーバーが混み合っています。しばらく待ってからもう一度お試しください。",
  invalid: "招待リンクか送信内容が正しくありません。",
  insecure: "合言葉を入力するには、HTTPSで開いてください。",
  offline: "サーバーとの接続が切れました。通信環境を確認して、もう一度接続してください。",
};
function failure(reason) {
  disconnect();
  screen("failure");
  $("errorTitle").textContent = reason === "full" ? "ルームは満員です" : "接続できません";
  $("error").textContent = errors[reason] ?? errors.offline;
  $("retry").hidden = ["missing", "invalid", "insecure"].includes(reason);
}
function connect(code, key) {
  disconnect();
  room = code;
  if (code && !/^[\w-]{16}$/.test(code)) return failure("invalid");
  screen("pending");
  const ws = socket = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/race");
  const timeout = setTimeout(() => {
    if (socket === ws && !state) failure("offline");
  }, 12000);
  ws.onopen = () => {
    if (socket === ws) send({ type: "join", room, key });
    key = undefined;
  };
  ws.onclose = () => {
    clearTimeout(timeout);
    if (socket === ws) failure("offline");
  };
  ws.onmessage = (event) => {
    if (socket !== ws) return;
    lastUpdate = performance.now();
    const message = JSON.parse(event.data);
    if (message.type === "error") {
      if (!["locked", "denied"].includes(message.reason)) return failure(message.reason);
      if (!window.isSecureContext) return failure("insecure");
      disconnect();
      screen("unlock");
      $("keyError").textContent = message.reason === "denied" ? "合言葉を確認してください。" : "";
      $("creationKey").focus();
      return;
    }
    if (message.type === "welcome") {
      slot = message.slot;
      room = message.room;
      history.replaceState(null, "", "/#" + room);
      $("url").value = location.href;
      $("copy").textContent = "コピー";
    }
    if (message.type !== "state") return;
    clearTimeout(timeout);
    const previous = state;
    state = message;
    if (previous?.phase !== state.phase) screen(active() ? "hud" : "room");
    if (active()) drive();
    else lobby(previous);
  };
}

setInterval(() => {
  if (state && performance.now() - lastUpdate > (active() ? 10000 : 25000)) failure("offline");
}, 1000);

$("create").onclick = () => connect("");
$("unlock").onsubmit = (event) => {
  event.preventDefault();
  connect("", $("creationKey").value);
  $("creationKey").value = "";
};
$("retry").onclick = () => connect(room);
$("openJoin").onclick = () => $("joinDialog").showModal();
$("link").oninput = () => $("link").setCustomValidity("");
$("joinForm").onsubmit = (event) => {
  event.preventDefault();
  const link = $("link");
  const url = link.value.trim();
  if (!url.startsWith(location.origin + "/#") || !/^[\w-]{16}$/.test(url.slice(location.origin.length + 2))) {
    link.setCustomValidity("このサイトの招待リンクを入力してください。");
    link.reportValidity();
    return;
  }
  $("joinDialog").close();
  link.value = "";
  connect(url.split("#")[1]);
};
$("ready").onclick = () => send({ type: "ready", ready: !state.players[slot].ready });
$("url").onclick = () => $("url").select();
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("url").value);
    $("copy").textContent = "コピー済み";
  } catch {
    $("url").select();
    $("copy").textContent = "選択中";
    $("status").textContent = "選択したリンクを長押し、または Ctrl+C でコピーしてください。";
  }
};
$("how").onclick = () => $("guide").showModal();
$("exitRace").onclick = () => {
  clearControls();
  $("exitDialog").showModal();
};
for (const button of document.querySelectorAll("[data-close]")) {
  button.onclick = () => button.closest("dialog").close();
}
for (const button of document.querySelectorAll(".leave")) {
  button.onclick = () => {
    disconnect();
    room = "";
    $("creationKey").value = "";
    history.replaceState(null, "", "/");
    screen("home");
  };
}
drawMap();
try {
  view = makeView($("world"));
  if (location.hash) connect(location.hash.slice(1));
  window.addEventListener("hashchange", () => {
    if (socket) history.replaceState(null, "", room ? "/#" + room : "/");
    else if (location.hash) connect(location.hash.slice(1));
  });
} catch (err) {
  console.error(err);
  screen("failure");
  $("errorTitle").textContent = "3D画面を開けません";
  $("error").textContent = "WebGL 2 が使えるブラウザで開いてください。";
  $("retry").hidden = true;
  $("failure").querySelector(".leave").hidden = true;
}
