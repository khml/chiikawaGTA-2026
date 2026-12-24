// お祭り広場の見た目。
import * as THREE from "three";
import { inSteps } from "../../piecemeal.ts";
import { forest } from "../../props/backdrop.js";
import { flat, growGrass, patches, paths, puddle } from "../../props/ground.js";
import { glowDisc, litPane } from "../../props/night.js";
import { breakable } from "../../props/breakable.ts";
import { plantAll } from "../../props/plants.js";
import { ball, bead, box, CREAM, DARK_WOOD, lathe, rod, WOOD } from "../../props/shapes.js";
import { distanceToLine, ROAD_WIDTH } from "../../layout.ts";
import { arch, starGeometry } from "../../props/things.js";
import { place, Sculpture, signTexture } from "../../style.js";
import { ferris, gate, plaza, poles, stage } from "./area.ts";
import { FRONT } from "./concert.ts";
import { PROMENADE } from "./park.ts";
import { buildPark } from "./park-view.js";

const RED = "#ef6a5b";
const PINK = "#f48fb1";
const YELLOW = "#ffd166";
const BLUE = "#6fc3df";
const GREEN = "#8fd19e";
const PURPLE = "#c3a6e8";
const PASTELS = [PINK, YELLOW, BLUE, GREEN, PURPLE];
/** 観覧車の角速度。1周に約40秒。 */
export const WHEEL_SPEED = 0.16;

const BULBS = ["#ffe9a0", "#ffb0c8", "#a8e6ff", "#c8f5a8"];
const bulbShape = new THREE.IcosahedronGeometry(1, 0);
// 小さくて数の多い玉は粗くする。ball にすると、引いたスマホの夜の画面で描く量の上限を超える
const coarseBall = new THREE.SphereGeometry(1, 8, 5);

// 灯りが出っ張った分まで視線をさえぎる物に数えると、昼の半透明化の起き方が変わる
function noRaycast(mesh) {
  mesh.raycast = () => {};
  return mesh;
}

/** 色とりどりの電球。何個あっても1回で描けるよう、色を頂点に持たせて1つの形にする。 */
function bulbs(points, size = 0.1, shape = bulbShape) {
  const s = new Sculpture();
  points.forEach((point, i) => s.add(shape, BULBS[i % BULBS.length], point, { scale: [size, size, size] }));
  const mesh = litPane(s.geometry(), "#ffffff", "#cdb9a4");
  mesh.material.vertexColors = true;
  return noRaycast(mesh);
}

const circle = (count, r, y) => Array.from({ length: count }, (_, i) => {
  const a = (i / count) * Math.PI * 2;
  return [Math.sin(a) * r, y, Math.cos(a) * r];
});

function pool(scene, x, z, r, tone) {
  const disc = glowDisc(r, r, tone);
  disc.position.set(x, 0.05, z);
  scene.add(disc);
}

/** サーカス小屋の屋根のふちと筋、入口の電球。 */
function circusLights(mesh) {
  const slope = [[4.7, 2.72], [3.9, 3.08], [3.1, 3.47], [2.35, 4.02], [1.6, 4.57], [1.2, 5.12], [0.82, 5.66]];
  const ridges = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2)
    .flatMap((a) => slope.map(([r, y]) => [Math.sin(a) * (r + 0.06), y + 0.06, Math.cos(a) * (r + 0.06)]));
  const door = [...[0.25, 0.65, 1.05, 1.45, 1.85].flatMap((y) => [[-1.05, y, 4.42], [1.05, y, 4.42]]),
    ...[-0.7, -0.35, 0, 0.35, 0.7].map((x) => [x, 2.12, 4.45])];
  mesh.add(bulbs([...circle(48, 5.02, 2.34), ...ridges, ...door], 0.11));
  const inside = noRaycast(litPane(new THREE.PlaneGeometry(1.2, 1.6), "#ffc466", "#7a4a55"));
  inside.position.set(0, 0.95, 4.32);
  mesh.add(inside);
}

/** 屋台の屋根先の電球と、奥の壁を照らす明かり。 */
function boothLights(mesh) {
  mesh.add(bulbs([-0.95, -0.57, -0.19, 0.19, 0.57, 0.95].map((x) => [x, 1.82, 1.12]), 0.085));
  const wall = noRaycast(litPane(new THREE.PlaneGeometry(1.8, 1.05), "#ffd58a", "#fff3d6"));
  wall.position.set(0, 1.45, -0.54);
  mesh.add(wall);
}

/** 断面を一周させて、count 色の縞にした立体。断面は閉じた形にする。 */
function striped(s, profile, count, colors, at) {
  const points = profile.map(([r, y]) => new THREE.Vector2(r, y));
  for (let i = 0; i < count; i++) {
    s.add(new THREE.LatheGeometry(points, 3, (i / count) * Math.PI * 2, (Math.PI * 2) / count), colors[i % colors.length], at);
  }
}

function sign(mesh, text, [x, y, z], width, height) {
  const board = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: signTexture(text, { width: Math.round((88 * width) / height) }) }));
  board.position.set(x, y, z);
  mesh.add(board);
}

/** サーカス小屋。入口は+Z側。 */
function circus() {
  const s = new Sculpture();
  striped(s, [[0, 0], [4.25, 0], [4.15, 2.5], [0, 2.5]], 20, [CREAM, RED]);
  striped(s, [[0, 2.45], [4.75, 2.45], [4.7, 2.65], [3.1, 3.4], [1.6, 4.5], [0.8, 5.6], [0.12, 6.3], [0, 6.35]], 16, [RED, CREAM]);
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    s.add(coarseBall, i % 2 ? YELLOW : CREAM, [Math.sin(a) * 4.7, 2.42, Math.cos(a) * 4.7], { scale: [0.3, 0.26, 0.3] });
  }
  s.add(rod(0.07, 0.07, 1.5, 8), WOOD, [0, 6.9, 0]);
  s.add(new THREE.ConeGeometry(0.32, 1, 4), YELLOW, [0.52, 7.35, 0], { rotate: [0, 0, -Math.PI / 2], scale: [1, 1, 0.25] });
  s.add(ball, YELLOW, [0, 7.7, 0], { scale: [0.18, 0.18, 0.18] });
  s.add(box(1.7, 1.9, 0.3, 0.12), "#7a4a55", [0, 0.95, 4.16]);
  for (const edge of [-1, 1]) {
    s.add(ball, PINK, [edge * 0.86, 1.15, 4.34], { scale: [0.34, 1.05, 0.14] });
    s.add(ball, YELLOW, [edge * 0.82, 0.9, 4.47], { scale: [0.3, 0.09, 0.08] });
    s.add(starGeometry(0.28), YELLOW, [edge * 1.75, 1.55, 3.86], { rotate: [0, edge * 0.42, 0] });
  }
  return s.geometry();
}

function tent({ color }) {
  const s = new Sculpture();
  striped(s, [[0, 0], [1.05, 0], [1.02, 0.95], [0, 0.95]], 10, [CREAM, color]);
  striped(s, [[0, 0.9], [1.35, 0.9], [1.3, 1.05], [0.5, 1.7], [0.05, 2.2], [0, 2.22]], 10, [color, CREAM]);
  s.add(ball, YELLOW, [0, 2.3, 0], { scale: [0.13, 0.13, 0.13] });
  s.add(ball, "#7a4a55", [0, 0.35, 0.98], { scale: [0.36, 0.55, 0.12] });
  return s.geometry();
}

const FOODS = {
  candy(s, x) {
    s.add(rod(0.015, 0.015, 0.3, 5), WOOD, [x, 1.12, 0.62]);
    for (const [dx, dy, r] of [[0, 0, 0.17], [-0.1, -0.04, 0.12], [0.1, -0.03, 0.12], [0, 0.11, 0.12]]) {
      s.add(ball, x ? "#ffd1e0" : "#cdeafb", [x + dx, 1.4 + dy, 0.62], { scale: [r, r, r] });
    }
  },
  apple(s, x) {
    s.add(rod(0.015, 0.015, 0.3, 5), WOOD, [x, 1.4, 0.62]);
    s.add(ball, "#e8453c", [x, 1.19, 0.62], { scale: [0.17, 0.16, 0.17] });
  },
  crepe(s, x) {
    s.add(new THREE.ConeGeometry(0.15, 0.4, 10), "#f2c98a", [x, 1.18, 0.62], { rotate: [Math.PI, 0, 0] });
    s.add(ball, "#ffffff", [x, 1.42, 0.62], { scale: [0.16, 0.11, 0.16] });
    s.add(ball, "#e8453c", [x, 1.53, 0.62], { scale: [0.07, 0.07, 0.07] });
  },
};

/** 食べ物の屋台。売り場は+Z側。 */
function booth({ color, food, name }, scene, x, z, turn) {
  const s = new Sculpture();
  s.add(box(2, 0.9, 0.6), CREAM, [0, 0.45, 0.5]);
  s.add(box(2.15, 0.14, 0.75), WOOD, [0, 0.95, 0.52]);
  for (const px of [-0.98, 0.98]) for (const pz of [-0.6, 0.75]) s.add(rod(0.06, 0.06, 2.1, 8), DARK_WOOD, [px, 1.05, pz]);
  s.add(box(1.9, 1.5, 0.1), "#fff3d6", [0, 0.9, -0.6]);
  // 屋根は厚みのある板。布1枚にすると輪郭線で黒ずむ
  for (let i = 0; i < 6; i++) {
    const px = (i - 2.5) * 0.4;
    s.add(box(0.4, 0.14, 1.85, 0.05), i % 2 ? CREAM : color, [px, 2.2, 0.12], { rotate: [0.2, 0, 0] });
    s.add(ball, i % 2 ? CREAM : color, [px, 1.99, 1.02], { scale: [0.2, 0.17, 0.08] });
  }
  for (const px of [-0.62, 0, 0.62]) FOODS[food](s, px);
  const mesh = place(s.geometry(), scene, { x, z, turn });
  sign(mesh, name, [0, 0.47, 0.82], 1.5, 0.42);
  // 広場を歩くと裏側もよく見えるので、後ろの壁にも店の名前を出す
  sign(mesh, name, [0, 1.1, -0.66], 1.5, 0.42);
  mesh.children.at(-1).rotation.y = Math.PI;
  return mesh;
}

function balloonAt(s, color, [x, y, z], size = 1) {
  s.add(ball, color, [x, y, z], { scale: [0.24 * size, 0.29 * size, 0.24 * size] });
  s.add(new THREE.ConeGeometry(0.07 * size, 0.09 * size, 6), color, [x, y - 0.31 * size, z]);
}

/** 風船の束。seed ごとに色の並びを変える。 */
function balloonsGeometry(seed) {
  const s = new Sculpture();
  s.add(ball, "#d9b184", [0, 0.12, 0], { scale: [0.22, 0.14, 0.22] });
  [[-0.32, 2.05, 0], [0.3, 2.2, 0.1], [0, 2.55, -0.12]].forEach(([x, y, z], i) => {
    const top = y - 0.3;
    s.add(rod(0.012, 0.012, Math.hypot(x, top), 4), "#b3a08c", [x / 2, top / 2, z / 2], { rotate: [z / top, 0, -Math.atan2(x, top)] });
    balloonAt(s, PASTELS[(seed * 2 + i) % PASTELS.length], [x, y, z]);
  });
  return s.geometry();
}


function tubGeometry(seed) {
  const s = new Sculpture();
  s.add(lathe([[0, 0], [0.62, 0], [0.78, 0.42], [0, 0.42]], 12), [PINK, BLUE, YELLOW][seed]);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const r = i ? 0.45 : 0;
    s.add(coarseBall, "#a3d48a", [Math.cos(a) * r, 0.48, Math.sin(a) * r], { scale: [0.3, 0.2, 0.3] });
    s.add(bead, PASTELS[(seed + i) % PASTELS.length], [Math.cos(a) * r, 0.72, Math.sin(a) * r], { scale: [0.17, 0.13, 0.17] });
  }
  return s.geometry();
}

function cart() {
  const s = new Sculpture();
  s.add(box(1.2, 0.6, 0.8, 0.1), YELLOW, [0, 0.6, 0]);
  s.add(box(1.3, 0.1, 0.9), CREAM, [0, 0.95, 0]);
  for (const x of [-0.45, 0.45]) {
    s.add(rod(0.28, 0.28, 0.12, 16), DARK_WOOD, [x, 0.28, 0.45], { rotate: [Math.PI / 2, 0, 0] });
    s.add(rod(0.28, 0.28, 0.12, 16), DARK_WOOD, [x, 0.28, -0.45], { rotate: [Math.PI / 2, 0, 0] });
  }
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4;
    const r = 0.62 * Math.sqrt(i / 11);
    const [x, y, z] = [Math.cos(a) * r, 2.5 - r * 0.6 + (i % 3) * 0.14, Math.sin(a) * r];
    s.add(rod(0.008, 0.008, y - 1, 4), "#b3a08c", [x * 0.6, (y + 1) / 2 - 0.1, z * 0.6]);
    balloonAt(s, PASTELS[i % PASTELS.length], [x, y, z]);
  }
  return s.geometry();
}

/** 柱と小屋のてっぺんから張る、三角の旗のひも。 */
function bunting() {
  const s = new Sculpture();
  const flag = new THREE.ConeGeometry(0.19, 0.36, 4);
  const lamps = [];
  const string = (from, to, sag) => {
    const steps = Math.round(from.distanceTo(to) / 0.75);
    const at = (t) => from.clone().lerp(to, t).setY(THREE.MathUtils.lerp(from.y, to.y, t) - Math.sin(t * Math.PI) * sag);
    for (let i = 0; i < steps; i++) {
      const [a, b] = [at(i / steps), at((i + 1) / steps)];
      const d = b.clone().sub(a);
      const yaw = Math.atan2(d.x, d.z);
      const middle = a.clone().add(b).multiplyScalar(0.5);
      // 角を丸めた箱は三角形が多く、数百本あるひもでは描く量の上限を超える
      s.add(new THREE.BoxGeometry(0.025, 0.025, d.length()), "#e8d3b0", middle.toArray(), { rotate: [-Math.asin(d.y / d.length()), yaw, 0] });
      if (i % 2) lamps.push([a.x, a.y + 0.08, a.z]);
      if (i) s.add(flag, PASTELS[i % PASTELS.length], [a.x, a.y - 0.19, a.z], { rotate: [Math.PI, yaw, 0], scale: [0.3, 1, 1] });
    }
  };
  // 低いと、引いたカメラがひもを突き抜けて、旗が画面をふさぐ
  const top = (p) => new THREE.Vector3(p.x, 4.7, p.z);
  poles.forEach((p, i) => {
    s.add(rod(0.08, 0.1, 4.8, 8), CREAM, [p.x, 2.4, p.z]);
    s.add(ball, PASTELS[i % PASTELS.length], [p.x, 4.9, p.z], { scale: [0.17, 0.17, 0.17] });
    // 西は小屋の入口の正面なので、ひもを渡さず開けておく
    if (i !== 3) string(top(p), top(poles[(i + 1) % poles.length]), 0.45);
    if (i % 2 === 0) string(new THREE.Vector3(plaza.x, 6.8, plaza.z), top(p), 0.15);
  });
  return { geometry: s.geometry(), lamps };
}

/**
 * 観覧車。支柱、輪、ゴンドラを別々の形にして返す。
 * 輪の子にゴンドラを付けると一緒に傾くので、位置だけを毎回計算する。
 */
export function ferrisWheel(scene) {
  const { x, z, radius, hub, gondolas } = ferris;
  const stand = new Sculpture();
  stand.add(box(3, 0.2, 8, 0.08), CREAM, [0, 0.1, 0]);
  const lean = Math.atan2(3.2, hub);
  for (const sx of [-1.1, 1.1]) {
    for (const edge of [-1, 1]) {
      stand.add(rod(0.16, 0.24, Math.hypot(3.2, hub), 10), PINK, [sx, hub / 2, edge * 1.6], { rotate: [-edge * lean, 0, 0] });
    }
    stand.add(ball, YELLOW, [sx * 1.12, hub, 0], { scale: [0.3, 0.45, 0.45] });
  }
  stand.add(rod(0.2, 0.2, 2.3, 12), DARK_WOOD, [0, hub, 0], { rotate: [0, 0, Math.PI / 2] });

  const rim = new Sculpture();
  for (const sx of [-0.75, 0.75]) {
    rim.add(new THREE.TorusGeometry(radius, 0.11, 8, 64), CREAM, [sx, 0, 0], { rotate: [0, Math.PI / 2, 0] });
    rim.add(new THREE.TorusGeometry(radius * 0.55, 0.07, 6, 40), YELLOW, [sx, 0, 0], { rotate: [0, Math.PI / 2, 0] });
    for (let i = 0; i < gondolas; i++) {
      const a = (i / gondolas) * Math.PI * 2;
      rim.add(rod(0.06, 0.06, radius, 6), PURPLE, [sx, (Math.cos(a) * radius) / 2, (Math.sin(a) * radius) / 2], { rotate: [a, 0, 0] });
    }
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      rim.add(coarseBall, PASTELS[i % PASTELS.length], [sx * 1.12, Math.cos(a) * radius, Math.sin(a) * radius], { scale: [0.17, 0.17, 0.17] });
    }
  }

  const base = place(stand.geometry(), scene, { x, z });
  const wheel = place(rim.geometry(), scene, { x, y: hub, z, ink: "#a07a6a" });
  // 色の玉を包む大きさにして、夜は玉そのものが光って見えるようにする
  const onRim = [-0.84, 0.84].flatMap((sx) => circle(32, radius, 0).map(([s, , c]) => [sx, c, s]));
  const onSpokes = [-0.84, 0.84].flatMap((sx) => Array.from({ length: gondolas }, (_, i) => (i / gondolas) * Math.PI * 2)
    .flatMap((a) => [0.25, 0.42, 0.72, 0.87].map((k) => [sx, Math.cos(a) * radius * k, Math.sin(a) * radius * k])));
  wheel.add(bulbs(onRim, 0.21, new THREE.IcosahedronGeometry(1, 1)), bulbs(onSpokes, 0.11));
  const cabins = Array.from({ length: gondolas }, (_, i) => {
    const color = PASTELS[i % PASTELS.length];
    const s = new Sculpture();
    s.add(rod(0.045, 0.045, 1.5, 6), DARK_WOOD, [0, 0, 0], { rotate: [0, 0, Math.PI / 2] });
    s.add(rod(0.035, 0.035, 0.3, 6), DARK_WOOD, [0, -0.15, 0]);
    s.add(lathe([[0, -0.22], [0.2, -0.28], [0.62, -0.5], [0.6, -0.56], [0, -0.44]], 12), color);
    for (const [px, pz] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) {
      s.add(rod(0.03, 0.03, 0.7, 5), CREAM, [px, -0.8, pz]);
    }
    s.add(lathe([[0, -1.4], [0.45, -1.36], [0.62, -0.92], [0.56, -0.9], [0, -0.96]], 12), color);
    return place(s.geometry(), scene, { x });
  });

  /** 屋根と柱が無く、深いかご。屋根の下に入る高さは、仲間の背より低いので、乗るゴンドラはこれに替える。 */
  const basket = (i) => {
    const s = new Sculpture();
    s.add(rod(0.045, 0.045, 1.5, 6), DARK_WOOD, [0, 0, 0], { rotate: [0, 0, Math.PI / 2] });
    for (const edge of [-0.66, 0.66]) s.add(rod(0.03, 0.03, 0.92, 5), CREAM, [edge, -0.46, 0]);
    s.add(lathe([[0, -1.4], [0.45, -1.37], [0.66, -0.92], [0.6, -0.9], [0.45, -1.27], [0, -1.3]], 12), PASTELS[i % PASTELS.length]);
    const mesh = place(s.geometry(), scene);
    mesh.position.copy(cabins[i].position);
    return mesh;
  };
  const baskets = new Map();
  /** indices の番号のゴンドラだけを、かごに替える。 */
  const open = (indices) => {
    cabins.forEach((cabin, i) => {
      const on = indices.includes(i);
      cabin.visible = !on;
      if (on && !baskets.has(i)) baskets.set(i, basket(i));
      if (baskets.has(i)) baskets.get(i).visible = on;
    });
  };
  const turn = (time) => {
    const angle = time * WHEEL_SPEED;
    wheel.rotation.x = angle;
    cabins.forEach((cabin, i) => {
      const a = angle + (i / gondolas) * Math.PI * 2;
      cabin.position.set(x, hub + Math.cos(a) * radius, z + Math.sin(a) * radius);
      baskets.get(i)?.position.copy(cabin.position);
    });
  };
  turn(0);
  return { meshes: [base, wheel, ...cabins], wheel: /** @type {any} */ (wheel), cabins, turn, open };
}

function ringOnGround(color) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(ROAD_WIDTH / 2 - 0.4, ROAD_WIDTH / 2, 40), new THREE.MeshBasicMaterial({ color }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  return ring;
}

/** 道をまたぐ旗の門。くぐる向き(heading)に正面を向ける。 */
function flagGate({ heading }, banner) {
  const group = new THREE.Group();
  group.rotation.y = heading;
  const s = new Sculpture();
  const post = ROAD_WIDTH / 2 + 0.45;
  const cell = (post * 2) / 12;
  for (const edge of [-1, 1]) {
    s.add(rod(0.11, 0.14, 4, 10), CREAM, [edge * post, 2, 0]);
    s.add(box(1, 0.7, 0.08, 0.03), "#ff4f7d", [edge * (post + 0.55), 3.55, 0]);
    s.add(ball, YELLOW, [edge * post, 4.12, 0], { scale: [0.2, 0.2, 0.2] });
  }
  for (let i = 0; i < 12; i++) {
    for (let row = 0; row < 2; row++) s.add(box(cell, 0.3, 0.1, 0.02), banner[(i + row) % 2], [(i - 5.5) * cell, 3.25 + row * 0.3, 0]);
  }
  s.add(starGeometry(0.5), YELLOW, [0, 4.25, -0.04]);
  place(s.geometry(), group);
  group.add(ringOnGround("#ff5c8a"));
  return group;
}

export const flagMarker = (target) => flagGate(target, ["#ff5c8a", "#fff6e4"]);
export const goalMarker = (target) => flagGate(target, ["#4a4540", "#fff6e4"]);

/** 次の次の旗。いまの旗と取り違えないよう、低く小さくする。 */
export function nextFlagMarker({ heading }) {
  const group = new THREE.Group();
  group.rotation.y = heading;
  const s = new Sculpture();
  for (const edge of [-1, 1]) {
    s.add(rod(0.06, 0.07, 1.4, 8), CREAM, [edge * (ROAD_WIDTH / 2 + 0.35), 0.7, 0]);
    s.add(box(0.55, 0.36, 0.06, 0.02), "#ffb3c6", [edge * (ROAD_WIDTH / 2 + 0.65), 1.2, 0]);
  }
  place(s.geometry(), group);
  return group;
}

/** 飛んでいった風船。 */
export function balloonMarker() {
  const group = new THREE.Group();
  const s = new Sculpture();
  s.add(rod(0.012, 0.012, 0.6, 4), "#b3a08c", [0, 0.4, 0]);
  balloonAt(s, "#ff6f91", [0, 1.02, 0], 1.05);
  place(s.geometry(), group);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.44, 28), new THREE.MeshBasicMaterial({ color: "#ff5c8a" }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  group.add(ring);
  return group;
}

/** 演奏会の舞台。床の上の高さは area.ts の stage.deck と合わせる。 */
function concertStage(mark, scene) {
  const s = new Sculpture();
  const { r, deck } = stage;
  s.add(rod(r, r + 0.1, deck, 32), "#c99b6d", [0, deck / 2, 0]);
  s.add(rod(r - 0.15, r - 0.15, 0.02, 32), "#f3d9b0", [0, deck - 0.008, 0]);
  s.add(box(1.4, 0.15, 0.5, 0.04), WOOD, [0, 0.08, r + 0.15]);
  // 背の板は、演奏する子より後ろに、舞台の丸みの内側へ立てる
  s.add(box(2.8, 1.5, 0.14, 0.05), PURPLE, [0, deck + 0.75, -1.55]);
  for (const x of [-1.55, 1.55]) {
    s.add(rod(0.07, 0.08, 2.3, 8), CREAM, [x, deck + 1.15, -1.5]);
    s.add(ball, YELLOW, [x, deck + 2.38, -1.5], { scale: [0.16, 0.16, 0.16] });
  }
  const mesh = place(s.geometry(), scene, { x: mark.x, z: mark.z });
  sign(mesh, "演奏会", [0, deck + 1.15, -1.46], 1.8, 0.5);
  mesh.add(bulbs([-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2].map((x) => [x, deck + 1.55, -1.5]), 0.08));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.65, 32), new THREE.MeshBasicMaterial({ color: "#ff5c8a" }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(mark.x, 0.04, mark.z + FRONT);
  ring.material.userData.glow = true;
  scene.add(ring);
  return mesh;
}

function layGround(area, scene) {
  patches(["#c3da98", "#dbe9b6"], scene, area.half - 3);
  flat(new THREE.CircleGeometry(plaza.r + 0.3, 48).rotateX(-Math.PI / 2).translate(plaza.x, 0, plaza.z), "#e9bf95", 0.005, scene);
  // 広場は2色の放射模様
  for (let i = 0; i < 16; i++) {
    flat(new THREE.CircleGeometry(plaza.r, 4, (i / 16) * Math.PI * 2, Math.PI / 8).rotateX(-Math.PI / 2).translate(plaza.x, 0, plaza.z),
      i % 2 ? "#fbe3c4" : "#fdf0d8", 0.007, scene);
  }
  // 紙ふぶき
  for (let i = 0; i < 90; i++) {
    const a = i * 2.39996;
    const r = 5 + 18 * Math.sqrt(i / 90);
    const spot = { x: Math.cos(a) * r, z: Math.sin(a) * r, rx: 0.14, rz: 0.1 };
    if (area.distanceToRoad(spot) > ROAD_WIDTH / 2 + 0.4) flat(puddle(spot, 0, i), PASTELS[i % PASTELS.length], 0.012, scene);
  }
  paths(area, { trail: "#eadfb4", parking: "#e4cfa2", edge: "#d29a86", road: "#f6dfc4" }, scene);
}

function gateArch(scene) {
  const mesh = arch(gate, "お祭り広場", scene);
  const curve = Array.from({ length: 19 }, (_, i) => (i / 18) * Math.PI)
    .map((a) => [Math.cos(a) * gate.half, 2.6 + Math.sin(a) * gate.half * 0.62]);
  const posts = [0.5, 1, 1.5, 2, 2.5].flatMap((y) => [[-gate.half, y], [gate.half, y]]);
  // 門はどちらからも通るので、表と裏の両方に付ける
  mesh.add(bulbs([-0.3, 0.3].flatMap((z) => [...curve, ...posts].map(([x, y]) => [x, y, z])), 0.09));
  return mesh;
}

export const build = inSteps(function* (area, scene) {
  layGround(area, scene);
  yield;
  growGrass(area, scene, (p) => Math.hypot(p.x - plaza.x, p.z - plaza.z) > plaza.r + 0.5 && distanceToLine(p, PROMENADE.points) > 1.4,
    { reach: area.half + 3 });
  yield;
  forest(area, scene);
  yield;
  const strings = bunting();
  place(strings.geometry, scene, { ink: "#c2977f" });
  scene.add(bulbs(strings.lamps, 0.12));
  yield;

  const wheel = ferrisWheel(scene);
  const park = buildPark(scene);
  yield;
  scene.userData.tick = wheel.turn;
  scene.userData.wheel = wheel;
  pool(scene, ferris.x - 2, ferris.z, 6, "#4a2c48");
  pool(scene, plaza.x, plaza.z, 9, "#3c2a14");

  const builders = {
    stage: (mark) => concertStage(mark, scene),
    circus: (mark, turn) => {
      const mesh = place(circus(), scene, { x: mark.x, z: mark.z, turn });
      sign(mesh, "サーカス", [0, 3.02, 4.85], 2.4, 0.62);
      circusLights(mesh);
      return mesh;
    },
    tent: (mark, turn) => {
      const mesh = place(tent(mark), scene, { x: mark.x, z: mark.z, turn });
      mesh.add(bulbs(circle(10, 1.4, 0.93), 0.08));
      return mesh;
    },
    booth: (mark, turn) => {
      const mesh = booth(mark, scene, mark.x, mark.z, turn);
      boothLights(mesh);
      pool(scene, mark.x + Math.sin(turn) * 1.7, mark.z + Math.cos(turn) * 1.7, 2.1, "#6b4a1c");
      return mesh;
    },
    cart: (mark, turn) => place(cart(), scene, { x: mark.x, z: mark.z, turn }),
  };
  const plants = plantAll(area.plants, scene, {
    balloons: { shapes: [0, 1, 2].map(balloonsGeometry) },
    tub: { shapes: [0, 1, 2].map(tubGeometry) },
  });
  yield;
  const marks = [];
  for (const mark of area.landmarks.filter(({ kind }) => builders[kind])) {
    marks.push(breakable(scene, mark.id, builders[mark.kind](mark, mark.face)));
    yield;
  }
  return [...plants, ...marks, gateArch(scene), ...wheel.meshes, ...park];
});
