// 大きな地図で行き先を選び、足元の矢印と地図の線で道案内する。
import { gradeAlong, groundAt } from "../terrain.ts";
import * as THREE from "three";
import { openDrawer } from "../drawer.ts";
import { drawRoute, LAND, ROUTE_COLOR } from "../minimap.js";
import { createRouter } from "../route.ts";
import { Guidance, placesIn } from "../route-guide.ts";
import { createSheet, element } from "../sheet.js";
import { onPress } from "../touch.js";
import { RESIDENT_VOICES } from "../voices.ts";

// chip は、一緒に消したり出したりする種類。種類ごとにボタンを足すと、横長の小さい画面に収まらない
const KINDS = {
  shop: { name: "店", glyph: "店", color: "#17707c" },
  room: { name: "部屋", glyph: "部", color: "#b0587a" },
  resident: { name: "住人", glyph: "人", color: "#2f8f5a" },
  quest: { name: "依頼", glyph: "依", color: "#d02f6a" },
  fishing: { name: "釣り場", glyph: "釣", color: "#2f6fd0" },
  bus: { name: "バス停", glyph: "バ", color: "#c06a1e", chip: "boat" },
  boat: { name: "舟", chipName: "乗り場", glyph: "舟", color: "#1f8a99" },
  pin: { name: "印", glyph: "印", color: "#5b4636" },
};
const MARK_RADIUS = 11;
// 指で押せる40px四方に入る印は、どれを押したのか選び直してもらう
const TOUCH_RADIUS = 22;
const DRAG = 8;

const ARROWS = 6;
const ARROW_GAP = 2.2;
const ARROW_FIRST = 1.4;
// 道や広場の敷物より上に出す
const ARROW_HEIGHT = 0.09;

const STYLE = `
#route-open { display: block; width: 100%; min-height: 40px; margin-bottom: 4px; padding: 0 6px; border: 2px solid #5b4636; border-radius: 8px; background: #fff3b8; color: #333; font: 700 13px/1.3 system-ui, "Hiragino Sans", "Noto Sans JP", sans-serif; white-space: nowrap; cursor: pointer; pointer-events: auto; }
#route-open[hidden] { display: none; }
/* 地図の下は、狭い画面では依頼の1行に重なるので、「☰」の下に置く */
body.touch #route-open { position: absolute; right: calc(100% + 6px); top: 48px; width: max-content; margin: 0; }
#route-map:not([hidden]) { display: flex; flex-direction: column; width: min(760px, calc(100vw - 32px)); height: calc(100% - 32px); max-height: none; left: 50%; right: auto; top: 50%; transform: translate(-50%, -50%); overflow: hidden; }
body.touch #route-map:not([hidden]) { left: 0; right: 0; top: 0; bottom: 0; width: 100%; height: 100%; max-height: none; transform: none; border-radius: 0; padding-bottom: var(--b); }
#route-map > div { flex: 1; min-height: 0; display: grid; grid-template: "chips" auto "view" minmax(0, 1fr) "bar" auto / minmax(0, 1fr); gap: 6px; padding-bottom: 6px; }
#route-map .chips { grid-area: chips; display: flex; flex-wrap: wrap; gap: 4px; }
#route-map .chips button { flex: auto; padding: 0 2px; font-size: 13px; white-space: nowrap; }
#route-map .chips button[aria-pressed="false"] { background: #e6e6e6; color: #555; }
#route-map canvas { grid-area: view; width: 100%; height: 100%; min-height: 0; border-radius: 8px; touch-action: none; }
#route-map .bar { grid-area: bar; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
#route-map .info { font-size: 13px; line-height: 1.4; margin: 0; }
#route-map .choices, #route-map .tools { display: flex; flex-wrap: wrap; gap: 4px; }
#route-map .choices { max-height: 90px; overflow: auto; }
#route-map .choices:empty { display: none; }
#route-map .tools .go { flex: 1; }
/* 印を置くと「印を消す」が増える。1段のままだと「ここへ案内」が縮み、文字が3行に折れる */
@media (max-width: 359px) {
  #route-map .tools .go { flex-basis: 100%; }
  #route-map .tools button:not(.go) { flex: 1 0 auto; }
}
@media (max-height: 480px) {
  #route-map > div { grid-template: "view chips" auto "view bar" minmax(0, 1fr) / minmax(0, 1fr) 268px; }
  #route-map .chips { flex-wrap: nowrap; }
  /* 2段にすると、下の一覧の高さが足りなくなる */
  body.touch #route-map .chips button { min-width: 40px; }
  /* 低い画面では、一覧に残りの高さを渡し、押すボタンは潰さずに下へ置く */
  #route-map .choices { flex: 1; min-height: 40px; max-height: none; align-content: flex-start; }
  #route-map .tools { margin-top: auto; }
  #route-map .tools .go { flex-basis: 100%; }
  #route-map .tools button:not(.go) { flex: 1; }
}
`;

/** 三角形1つの矢印。先は +Z。 */
function arrowMesh(scene, size, material, y) {
  const shape = new THREE.BufferGeometry().setFromPoints(
    [[0, 0.45], [0.34, -0.22], [-0.34, -0.22]].map(([x, z]) => new THREE.Vector3(x * size, 0, z * size)));
  const mesh = new THREE.InstancedMesh(shape, material, ARROWS);
  mesh.position.y = y;
  mesh.frustumCulled = false;
  mesh.count = 0;
  // 0個でも見せておくと、描く準備の計算が1つ分かかる
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
}

function createArrows(scene) {
  const color = new THREE.MeshBasicMaterial({ color: ROUTE_COLOR, side: THREE.DoubleSide });
  // 夜の町でも見えるように、自分で光らせる
  color.userData.glow = true;
  const meshes = [
    arrowMesh(scene, 1.1, new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide }), ARROW_HEIGHT),
    arrowMesh(scene, 0.8, color, ARROW_HEIGHT + 0.01),
  ];
  const mark = new THREE.Object3D();
  return {
    meshes,
    /** points の始まりから少し先に並べる。null なら消す。 */
    show(points) {
      let count = 0;
      let next = ARROW_FIRST;
      let walked = 0;
      for (let i = 1; points && i < points.length && count < ARROWS; i++) {
        const [a, b] = [points[i - 1], points[i]];
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        for (; next <= walked + length && count < ARROWS; next += ARROW_GAP, count++) {
          const t = (next - walked) / length;
          const [x, z, heading] = [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, Math.atan2(b.x - a.x, b.z - a.z)];
          mark.position.set(x, groundAt(x, z), z);
          mark.rotation.set(-Math.atan(gradeAlong(x, z, Math.sin(heading), Math.cos(heading))), heading, 0, "YXZ");
          mark.updateMatrix();
          meshes.forEach((mesh) => mesh.setMatrixAt(count, mark.matrix));
        }
        walked += length;
      }
      for (const mesh of meshes) {
        mesh.count = count;
        mesh.visible = count > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

export function create(town) {
  const router = createRouter(town.areas);
  const guidance = new Guidance(router);
  const fixed = [
    ...placesIn(town.areas),
    ...["bus", "tour-bus"].flatMap((id) => town.features.get(id)?.stands ?? []).map(({ id, name, x, z }) => ({ id: `bus:${id}`, kind: "bus", label: name, x, z })),
    ...town.world.landings.map(({ id, name, from }) => ({ id: `boat:${id}`, kind: "boat", label: `${name}の船着き場`, ...from })),
  ];
  const arrows = createArrows(town.scene);
  const drawer = openDrawer(town.storage, "route");
  const onMap = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.z)
    && town.bounds.some((b) => p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ);
  const saved = drawer.read()?.pin;
  let pin = onMap(saved) ? { x: saved.x, z: saved.z } : null;

  const position = () => (town.driving ? town.driving.state : town.leader.position);
  const nearestTo = (p, list) => list.reduce((best, o) =>
    (!best || Math.hypot(o.x - p.x, o.z - p.z) < Math.hypot(best.x - p.x, best.z - p.z) ? o : best), null);

  const fixedPoint = (place) => ({ ...place, point: () => place });

  function residents() {
    return town.views.flatMap(({ villagers }) => villagers.list).filter((v) => v.post)
      .map((v) => {
        const name = RESIDENT_VOICES[v.who]?.name ?? "住人";
        const doing = town.features.get("routine")?.stateOf(v.who)?.doing;
        return { id: `resident:${v.who}`, kind: "resident", label: doing ? `${name}（${doing}）` : name, point: () => v };
      });
  }

  /** 受けている依頼があれば次の行き先を、無ければ始められる依頼の場所を返す。 */
  function quests() {
    const { board } = town;
    if (board.active) {
      const { title } = board.mission;
      return [{
        id: "quest:active", kind: "quest", label: title, stay: true,
        point: () => (board.active && board.mission.title === title
          ? nearestTo(position(), board.targets.filter((t) => !t.hidden)) : null),
      }];
    }
    const missions = town.boards.flatMap((b) => [b.mission, b.spot, ...b.quests].filter(Boolean));
    return [...new Map(missions.map((m) => [m.title, m])).values()].map(({ title, start }) => ({
      id: `quest:${title}`, kind: "quest", label: title, point: () => (town.board.active ? null : start),
    }));
  }

  const pinPlace = () => (pin ? [{ id: "pin", kind: "pin", label: "印", point: () => pin }] : []);
  const hidden = new Set();
  /** 地図に出す行き先。今の場所を x, z に持つ。 */
  const places = () => [...fixed.map(fixedPoint), ...residents(), ...quests(), ...pinPlace()]
    .filter(({ kind }) => !hidden.has(KINDS[kind].chip ?? kind))
    .flatMap((place) => {
      const at = place.point();
      return at ? [{ ...place, x: at.x, z: at.z }] : [];
    });

  element("style", STYLE, document.head);
  const sheet = createSheet({ id: "route-map", title: "地図" });
  const chips = element("div", "", sheet.body, { className: "chips" });
  for (const [kind, { name, chip: under, chipName = name }] of Object.entries(KINDS)) {
    if (kind === "pin" || under) continue;
    const chip = element("button", chipName, chips, { type: "button" });
    chip.dataset.kind = kind;
    chip.setAttribute("aria-pressed", true);
    chip.addEventListener("click", () => {
      if (!hidden.delete(kind)) hidden.add(kind);
      chip.setAttribute("aria-pressed", !hidden.has(kind));
      select(null);
    });
  }
  const canvas = element("canvas", "", sheet.body);
  canvas.setAttribute("aria-label", "町の大きな地図");
  const bar = element("div", "", sheet.body, { className: "bar" });
  const info = element("p", "", bar, { className: "info" });
  const choices = element("div", "", bar, { className: "choices" });
  const tools = element("div", "", bar, { className: "tools" });
  const button = (text, action, className = "") => {
    const item = element("button", text, tools, { type: "button", className });
    item.addEventListener("click", action);
    return item;
  };
  const go = button("", () => (selected ? guideTo(selected) : stop()), "go");
  const removePin = button("印を消す", () => {
    if (guidance.destination?.id === "pin") stop();
    pin = null;
    drawer.write({ pin });
    select(null);
  });
  button("現在地", () => {
    center = { x: position().x, z: position().z };
    render();
  });
  button("－", () => zoom(1 / 1.5)).setAttribute("aria-label", "縮める");
  button("＋", () => zoom(1.5)).setAttribute("aria-label", "広げる");

  const { base, reach } = town.minimap;
  // 開いた直後は、エリア1つ分が映る大きさにする
  const areaSpan = town.bounds[0].maxX - town.bounds[0].minX;
  let center = { x: 0, z: 0 };
  let scale = 0;
  let selected = null;

  const size = () => ({ width: canvas.clientWidth, height: canvas.clientHeight });
  const fit = (span) => Math.min(size().width, size().height) / span;
  const clampScale = (value) => Math.max(fit(reach * 2), Math.min(fit(areaSpan / 4), value));
  const screen = (p) => [(p.x - center.x) * scale + size().width / 2, (p.z - center.z) * scale + size().height / 2];
  const world = (x, y) => ({ x: (x - size().width / 2) / scale + center.x, z: (y - size().height / 2) / scale + center.z });

  function zoom(ratio) {
    scale = clampScale(scale * ratio);
    render();
  }

  function mark(c, place, big) {
    const { color, glyph } = KINDS[place.kind];
    const [x, y] = screen(place);
    c.beginPath();
    c.arc(x, y, big ? MARK_RADIUS + 4 : MARK_RADIUS, 0, Math.PI * 2);
    c.fillStyle = big ? ROUTE_COLOR : color;
    c.fill();
    c.lineWidth = big ? 3 : 2;
    c.strokeStyle = "#fff";
    c.stroke();
    c.fillStyle = "#fff";
    c.fillText(glyph, x, y + 1);
  }

  function render() {
    if (!sheet.open) return;
    const { width, height } = size();
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    const c = canvas.getContext("2d");
    c.scale(ratio, ratio);
    c.fillStyle = LAND;
    c.fillRect(0, 0, width, height);
    c.drawImage(base, ...screen({ x: -reach, z: -reach }), reach * 2 * scale, reach * 2 * scale);
    drawRoute(c, guidance.points, screen, 6);
    c.font = "bold 12px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    const list = places();
    list.forEach((place) => mark(c, place, false));
    const chosen = list.find(({ id }) => id === selected?.id);
    if (chosen) mark(c, chosen, true);

    const [x, y] = screen(position());
    c.save();
    c.translate(x, y);
    c.rotate(Math.PI - (town.driving ? town.driving.state.heading : town.leader.object.rotation.y));
    c.beginPath();
    [[0, -14], [10, 11], [0, 5], [-10, 11]].forEach(([px, py]) => c.lineTo(px, py));
    c.closePath();
    c.fillStyle = "#2563eb";
    c.fill();
    c.strokeStyle = "#fff";
    c.lineWidth = 2;
    c.stroke();
    c.restore();

    // 名前は、広げて印の間が空いてから出す
    const named = scale > fit(areaSpan) * 1.4 ? list : [chosen].filter(Boolean);
    c.lineWidth = 3;
    c.strokeStyle = "#fff";
    c.fillStyle = "#333";
    for (const place of named) {
      const [px, py] = screen(place);
      c.strokeText(place.label, px, py + MARK_RADIUS + 9);
      c.fillText(place.label, px, py + MARK_RADIUS + 9);
    }
  }

  function select(place) {
    selected = place;
    choices.replaceChildren();
    const { destination } = guidance;
    const quest = !place && town.board.active ? quests()[0] : null;
    info.textContent = place ? `${KINDS[place.kind].name}：${place.label}`
      : destination ? `${destination.label}へ案内中。行き先は印を押して選ぶよ` : "行きたい所の印を押してね。何もない所を押すと、印が置けるよ";
    if (quest) {
      const item = element("button", "依頼の行き先へ案内", choices, { type: "button" });
      item.addEventListener("click", () => guideTo(quest));
    }
    go.textContent = place || !destination ? "ここへ案内" : "案内をやめる";
    go.disabled = !place && !destination;
    removePin.hidden = place?.id !== "pin";
    render();
  }

  function tap(x, y) {
    const hits = places().map((place) => {
      const [px, py] = screen(place);
      return { place, gap: Math.hypot(px - x, py - y) };
    }).filter(({ gap }) => gap <= TOUCH_RADIUS).sort((a, b) => a.gap - b.gap);
    if (hits.length === 1) return select(hits[0].place);
    if (hits.length) {
      select(null);
      info.textContent = "どれにする？";
      choices.replaceChildren();
      for (const { place } of hits) {
        const item = element("button", `${KINDS[place.kind].glyph} ${place.label}`, choices, { type: "button" });
        item.addEventListener("click", () => select(place));
      }
      // 選び直しの一覧の分だけ地図が縮むので、描き直す
      return render();
    }
    const at = world(x, y);
    if (!onMap(at)) return;
    if (guidance.destination?.id === "pin") stop();
    pin = at;
    drawer.write({ pin });
    select(pinPlace().map((p) => ({ ...p, ...pin }))[0]);
  }

  const pointers = new Map();
  let moved = 0;
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const local = ({ clientX, clientY }) => {
    const box = canvas.getBoundingClientRect();
    return { x: clientX - box.left, y: clientY - box.top };
  };
  // 任せておくと、地図を動かした直後のボタンのタップが捨てられる
  canvas.addEventListener("touchstart", (event) => event.cancelable && event.preventDefault(), { passive: false });
  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    if (!pointers.size) moved = 0;
    pointers.set(event.pointerId, local(event));
  });
  canvas.addEventListener("pointermove", (event) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const before = pointers.size === 2 && spread();
    const now = local(event);
    const [dx, dy] = [now.x - last.x, now.y - last.y];
    moved += Math.hypot(dx, dy);
    Object.assign(last, now);
    if (before) {
      moved = Infinity;
      return zoom(spread() / Math.max(1, before));
    }
    center = { x: center.x - dx / scale, z: center.z - dy / scale };
    render();
  });
  canvas.addEventListener("pointerup", (event) => {
    if (pointers.delete(event.pointerId) && !pointers.size && moved < DRAG) {
      const { x, y } = local(event);
      tap(x, y);
    }
  });
  canvas.addEventListener("pointercancel", (event) => pointers.delete(event.pointerId));
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoom(Math.exp(-event.deltaY * 0.001));
  }, { passive: false });
  addEventListener("resize", () => render());

  function show() {
    town.minimap.route = guidance.goal && { points: guidance.points, goal: guidance.goal };
    arrows.show(town.indoors.active ? null : guidance.points);
  }

  function guideTo(destination) {
    guidance.start(destination);
    guidance.update({ x: position().x, z: position().z, driving: Boolean(town.driving) });
    show();
    sheet.hide();
    town.say(guidance.destination ? `${destination.label}へ案内するよ` : "もう着いているよ");
  }

  function stop() {
    guidance.stop();
    show();
    select(null);
  }

  function open() {
    if (sheet.open) return sheet.hide();
    // 運転中と依頼の途中こそ道を調べたいので、そこだけは開ける
    if (town.indoors.active) return town.say("外に出てから、地図を開こう");
    if (town.occupied && !town.driving && !town.board.active) return town.say("いまは、地図を開けないよ");
    if (town.features.open || town.concert) return;
    sheet.show();
    center = { x: position().x, z: position().z };
    scale = clampScale(scale || fit(areaSpan));
    select(null);
  }

  town.addKey("KeyV", open);
  // 「☰」は小さい画面でいっぱいなので項目を足さず、地図を世界全体にしている間だけボタンを出す。
  // 「☰」の一覧より前に入れるのは、開いた一覧を手前に描くため。地図より下なので、PCで地図が押し下がらない
  const shortcut = element("button", "大きな地図", null, { id: "route-open", type: "button", hidden: true });
  document.getElementById("menu-button").before(shortcut);
  const showShortcut = () => (shortcut.hidden = !town.minimap.wide || town.indoors.active);
  document.getElementById("map").addEventListener("click", showShortcut);
  onPress(shortcut, () => {
    town.minimap.wide = false;
    showShortcut();
    open();
  });

  return {
    id: "route",
    router,
    guidance,
    guideTo,
    places,
    /** 地図の画面で、町の点が映っている所（画面の座標）。 */
    screenOf(p) {
      const box = canvas.getBoundingClientRect();
      const [x, y] = screen(p);
      return [box.left + x, box.top + y];
    },
    get pin() { return pin; },
    get arrows() { return arrows.meshes.every(({ visible }) => visible) ? arrows.meshes[1].count : 0; },
    get open() { return sheet.open; },
    get box() { return sheet.box; },
    close: () => sheet.hide(),
    step(dt, { indoors, paused }) {
      if (paused) return;
      showShortcut();
      if (indoors) return arrows.show(null);
      const { x, z } = position();
      const stay = guidance.destination?.stay;
      const event = guidance.update({ x, z, driving: Boolean(town.driving) }, dt);
      if (event === "arrived" && !stay) town.say("着いたよ！");
      if (event === "park") town.say("車はここまで。降りて向かおう");
      if (event === "lost") town.say("案内を終わるよ");
      show();
    },
  };
}
