// 海辺の見た目。
import * as THREE from "three";
import { inSteps } from "../../piecemeal.ts";
import { forest } from "../../props/backdrop.js";
import { glowDisc, litPane } from "../../props/night.js";
import { flat, growGrass, patches, paths, puddle } from "../../props/ground.js";
import { breakable } from "../../props/breakable.ts";
import { plantAll } from "../../props/plants.js";
import { ball, bead, box, DARK_WOOD, lathe, rod, WOOD } from "../../props/shapes.js";
import { house, houseLights } from "../../props/things.js";
import { across } from "../../scenery.ts";
import { place, Sculpture } from "../../style.js";
import { water } from "../../water-surface.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SIZES } from "../../area-sizes.ts";
import { islet, LADDER_HALF, rope, shoreAt } from "./area.ts";
import { buildCape, buildOrnaments, buildSnackBar } from "./cape-view.js";
import { coastAt } from "./cape.ts";

const WIDE = 150;

/** 東西に長い帯。from と to は、x での北の端と南の端。 */
function band(from, to) {
  const xs = [-WIDE, -90, -SIZES.beach - 25, ...across(101, SIZES.beach + 10), SIZES.beach + 25, 90, WIDE];
  const shape = new THREE.Shape([...xs.map((x) => [x, from(x)]), ...xs.toReversed().map((x) => [x, to(x)])]
    .map(([x, z]) => new THREE.Vector2(x, -z)));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

function layGround(area, scene) {
  const sandEdge = (x) => -1.2 + 0.9 * Math.sin(x * 0.31) + 0.5 * Math.sin(x * 0.83);
  flat(band(sandEdge, (x) => shoreAt(x) + 0.6), "#f8e8c0", 0.008, scene);
  flat(band((x) => shoreAt(x) - 1.1, (x) => shoreAt(x) + 0.6), "#e9d0a0", 0.011, scene, 0.15);
  const depth = (d) => (x) => shoreAt(x) + d;
  water(band(depth(0), depth(4)), "#a9e6e2", 0.013, scene);
  water(band(depth(4), depth(12)), "#6fd2d8", 0.013, scene);
  water(band(depth(12), () => WIDE), "#3fb3cf", 0.013, scene);
  for (let i = 0; i < 26; i++) {
    const reach = area.half + 22;
    const x = -reach + ((i * 41) % (reach * 2));
    flat(puddle({ x, z: shoreAt(x) + 8 + ((i * 17) % 30), rx: 2 + (i % 3), rz: 0.16 }, 0.1, i), "#c9f1f0", 0.017, scene, 0);
  }
  for (const [extra, color, y, snow] of /** @type {const} */ ([[1.1, "#a9e6e2", 0.018, 0], [0.3, "#ffffff", 0.02, 0], [0.12, "#e9d0a0", 0.022, 0.15], [-0.35, "#f8e8c0", 0.024, 1]])) {
    flat(puddle({ ...islet, rx: islet.rx + extra, rz: islet.rz + extra }, 0.02, 2), color, y, scene, snow);
  }
  const { bridge } = area;
  flat(puddle({ x: bridge.x, z: bridge.z, rx: 9.4, rz: 3.5 }, 0.05), "#7fa6a0", 0.021, scene, 0);
  water(puddle({ x: bridge.x, z: bridge.z, rx: 9.1, rz: 3.2 }, 0.05), "#8fd9e2", 0.023, scene);
}

/** 寄せては返す波。 */
function surf(scene) {
  const foam = new THREE.Mesh(
    band((x) => shoreAt(x) - 0.16 + 0.1 * Math.sin(x * 1.7), (x) => shoreAt(x) + 0.2 + 0.12 * Math.sin(x * 2.3)),
    new THREE.MeshBasicMaterial({ color: "#ffffff" }));
  const second = foam.clone();
  scene.add(foam, second);
  return (time) => {
    foam.position.set(0, 0.02, 0.35 * Math.sin(time * 0.9));
    second.position.set(1.4, 0.019, 2.1 + 0.6 * Math.sin(time * 0.9 - 1));
  };
}

function palmGeometry(seed) {
  const s = new Sculpture();
  const lean = 0.5 + seed * 0.25;
  const at = (t) => [lean * t * t, 3.1 * t, 0];
  for (let i = 0; i < 6; i++) {
    const [x, y] = at((i + 0.5) / 6);
    s.add(rod(0.13 - i * 0.01, 0.17 - i * 0.012, 0.58, 9), i % 2 ? "#c79a68" : "#b98a5a", [x, y, 0], { rotate: [0, 0, -lean * 0.32 * ((i + 0.5) / 3)] });
  }
  const [x, y] = at(1);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + seed;
    const color = i % 2 ? "#7fbf6a" : "#94cc72";
    // 先へ行くほど細く、下へ垂れる葉
    for (const [reach, height, tilt, long, wide] of [[0.42, 0.12, -0.1, 0.48, 0.17], [1.05, 0, 0.5, 0.46, 0.2], [1.55, -0.42, 1, 0.4, 0.12]]) {
      s.add(ball, color, [x + Math.cos(a) * reach, y + height, Math.sin(a) * reach],
        { scale: [long, 0.06, wide], rotate: [0, -a, -tilt] });
    }
  }
  for (const a of [0.5, 2.6, 4.6]) s.add(ball, "#a8713f", [x + Math.cos(a) * 0.17, y - 0.12, Math.sin(a) * 0.17], { scale: [0.13, 0.14, 0.13] });
  return s.geometry();
}

function hibiscusGeometry(seed) {
  const s = new Sculpture();
  for (const [bx, bz, r] of [[-0.3, 0.1, 0.5], [0.32, 0.2, 0.46], [0, -0.3, 0.5]]) s.add(ball, "#a3d48a", [bx, r * 0.6, bz], { scale: [r, r * 0.8, r] });
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + seed;
    const [cx, cy, cz] = [Math.cos(a) * 0.5, 0.56 + 0.12 * (i % 2), Math.sin(a) * 0.5];
    const color = (i + seed) % 3 ? "#f0604d" : "#ff9a5c";
    for (let k = 0; k < 5; k++) {
      const b = (k / 5) * Math.PI * 2;
      s.add(bead, color, [cx + Math.cos(b) * 0.13, cy, cz + Math.sin(b) * 0.13], { scale: [0.12, 0.05, 0.12] });
    }
    s.add(bead, "#ffd95c", [cx, cy + 0.07, cz], { scale: [0.05, 0.08, 0.05] });
  }
  return s.geometry();
}

/** 海の家。わらの屋根。店は+Z側を向く。 */
function seahouse() {
  const s = new Sculpture();
  s.add(box(3, 0.16, 2.6), WOOD, [0, 0.08, 0]);
  for (const [x, z] of [[-1.35, 1.1], [1.35, 1.1], [-1.35, -1.1], [1.35, -1.1]]) s.add(rod(0.09, 0.1, 2.1, 10), DARK_WOOD, [x, 1.1, z]);
  s.add(box(2.8, 1.5, 0.12), "#fff3d6", [0, 0.95, -1.05]);
  s.add(box(2.5, 0.75, 0.4), "#e9b878", [0, 0.5, 0.95]);
  s.add(lathe([[2.35, 2], [2.3, 2.14], [1.4, 2.75], [0.3, 3.25], [0, 3.28]], 10), "#e8cd86");
  s.add(lathe([[2.5, 1.86], [2.42, 2.08], [2.2, 2.1]], 10), "#d4b46a");
  /** @type {const} */ ([["#ff8fa3", -0.8], ["#ffffff", 0], ["#8fd3f0", 0.8]]).forEach(([color, x]) => {
    s.add(new THREE.TorusGeometry(0.25, 0.1, 8, 18), color, [x, 1.18, -0.9]);
    s.add(new THREE.ConeGeometry(0.11, 0.2, 10), "#f2c98a", [x, 0.98, 1], { rotate: [Math.PI, 0, 0] });
    s.add(ball, color, [x, 1.13, 1], { scale: [0.13, 0.12, 0.13] });
  });
  return s.geometry();
}

function boat() {
  const s = new Sculpture();
  s.add(ball, "#fff6e4", [0, 0.42, 0], { scale: [0.82, 0.46, 1.75] });
  s.add(ball, "#5fb6cf", [0, 0.3, 0], { scale: [0.86, 0.36, 1.8] });
  s.add(ball, "#b98a5c", [0, 0.74, 0], { scale: [0.62, 0.18, 1.45] });
  for (const z of [-0.55, 0.5]) s.add(box(1.25, 0.07, 0.26), WOOD, [0, 0.93, z]);
  s.add(rod(0.035, 0.035, 2, 8), WOOD, [0.5, 0.98, 0], { rotate: [Math.PI / 2, 0, 0.12] });
  return s.geometry();
}

function castle() {
  const s = new Sculpture();
  s.add(lathe([[0.75, 0], [0.62, 0.22], [0, 0.24]], 20), "#ecd099");
  for (const [x, z, h] of [[0, 0, 0.75], [-0.34, 0.2, 0.5], [0.34, 0.2, 0.5], [0, -0.36, 0.5]]) {
    s.add(rod(0.15, 0.2, h, 12), "#f4dca8", [x, h / 2, z]);
    s.add(new THREE.ConeGeometry(0.19, 0.22, 12), "#ecd099", [x, h + 0.1, z]);
  }
  s.add(rod(0.012, 0.012, 0.36, 5), DARK_WOOD, [0, 1.1, 0]);
  s.add(box(0.2, 0.12, 0.02, 0.005), "#f0604d", [0.1, 1.2, 0]);
  return s.geometry();
}

function parasol({ color }) {
  const s = new Sculpture();
  s.add(rod(0.04, 0.04, 2.1, 8), "#ffffff", [0, 1.05, 0]);
  // 厚みのない布にすると、裏側の輪郭線が表へ透けて黒ずむ
  const cloth = [[0, 2.04], [0.8, 1.86], [1.24, 1.54], [1.3, 1.55], [0.84, 1.95], [0, 2.16]].map(([x, y]) => new THREE.Vector2(x, y));
  for (let i = 0; i < 10; i++) {
    s.add(new THREE.LatheGeometry(cloth, 1, (i / 10) * Math.PI * 2, Math.PI / 5), i % 2 ? "#fffaf0" : color);
  }
  s.add(box(0.8, 0.04, 1.6, 0.02), color, [0.95, 0.04, 0.1]);
  return s.geometry();
}

/** たき火。昼は薪だけで、炎は夜に灯せるよう分けておく。 */
function campfire() {
  const s = new Sculpture();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    s.add(ball, i % 2 ? "#c9c4ba" : "#b7b2a8", [Math.cos(a) * 0.52, 0.08, Math.sin(a) * 0.52], { scale: [0.15, 0.12, 0.13] });
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    s.add(rod(0.05, 0.06, 0.75, 8), i % 2 ? WOOD : DARK_WOOD, [Math.cos(a) * 0.14, 0.28, Math.sin(a) * 0.14], { rotate: [Math.sin(a) * 0.55, 0, -Math.cos(a) * -0.55] });
  }
  return s.geometry();
}

function pierGeometry({ half, from, to }) {
  const s = new Sculpture();
  const length = to - from;
  const planks = Math.round(length / 0.42);
  for (let i = 0; i < planks; i++) {
    s.add(box(half * 2 + 0.5, 0.06, 0.37, 0.015), i % 3 ? "#d9b184" : "#cba071", [0, 0.045, from + (i + 0.5) * (length / planks)]);
  }
  for (const edge of [-1, 1]) {
    for (let z = from + 2.4; z <= to; z += 1.86) {
      s.add(rod(0.09, 0.09, 0.95, 8), DARK_WOOD, [edge * (half + 0.2), 0.42, z]);
      s.add(ball, "#fff3d6", [edge * (half + 0.2), 0.92, z], { scale: [0.11, 0.09, 0.11] });
    }
    s.add(rod(0.035, 0.035, length - 2.6, 6), "#f3e2c0", [edge * (half + 0.2), 0.68, (from + to) / 2 + 1.2], { rotate: [Math.PI / 2, 0, 0] });
  }
  // 先端は、はしごの所だけ手すりを開ける
  const rail = half + 0.2 - LADDER_HALF;
  for (const edge of [-1, 1]) {
    s.add(rod(0.035, 0.035, rail, 6), "#f3e2c0", [edge * (LADDER_HALF + rail / 2), 0.68, to], { rotate: [0, 0, Math.PI / 2] });
    s.add(rod(0.07, 0.07, 0.95, 8), DARK_WOOD, [edge * LADDER_HALF, 0.42, to]);
    s.add(rod(0.045, 0.045, 1.35, 8), "#ffffff", [edge * 0.36, 0.1, to + 0.16]);
  }
  for (const y of [-0.3, -0.05, 0.2]) s.add(rod(0.035, 0.035, 0.72, 6), "#ffffff", [0, y, to + 0.16], { rotate: [0, 0, Math.PI / 2] });
  return s.geometry();
}

/** 泳げる範囲を囲む、浮きの付いたロープ。 */
function ropeGeometry() {
  const s = new Sculpture();
  const buoy = new THREE.SphereGeometry(1, 8, 6);
  const line = (from, to) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const middle = /** @type {[number, number, number]} */ ([(from[0] + to[0]) / 2, 0.06, (from[1] + to[1]) / 2]);
    s.add(rod(0.03, 0.03, length, 5), "#fff6e0", middle, { rotate: to[0] === from[0] ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2] });
    const count = Math.round(length / 1.5);
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      s.add(buoy, i % 2 ? "#ffffff" : "#ff7f6e", [from[0] + (to[0] - from[0]) * t, 0.07, from[1] + (to[1] - from[1]) * t], { scale: [0.2, 0.17, 0.2] });
    }
  };
  line([-rope.x, rope.z], [rope.x, rope.z]);
  for (const edge of [-1, 1]) line([edge * rope.x, shoreAt(edge * rope.x) + 0.6], [edge * rope.x, rope.z - 1.5]);
  return s.geometry();
}

function bridgeGeometry({ half, length }) {
  const s = new Sculpture();
  for (let i = 0; i < 20; i++) s.add(box(half * 2 - 0.2, 0.05, 0.42, 0.015), i % 2 ? "#d9b184" : "#cfa678", [0, 0.035, (i - 9.5) * (length / 20)]);
  for (const edge of [-1, 1]) {
    for (let i = 0; i <= 5; i++) {
      const z = (i / 5 - 0.5) * length;
      s.add(rod(0.11, 0.13, 1.05, 10), "#e9765f", [edge * half, 0.5, z]);
      s.add(ball, "#ffe49a", [edge * half, 1.08, z], { scale: [0.14, 0.14, 0.14] });
    }
    for (const y of [0.45, 0.85]) s.add(rod(0.06, 0.06, length, 8), "#f08c76", [edge * half, y, 0], { rotate: [Math.PI / 2, 0, 0] });
  }
  return s.geometry();
}

/** 沖に浮かぶ、岩山のある島。 */
function island() {
  const s = new Sculpture();
  s.add(new THREE.SphereGeometry(1, 24, 6), "#f5e2b4", [0, -0.6, 0], { scale: [19, 1.7, 9] });
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4;
    const r = Math.sqrt(i / 22);
    s.add(ball, ["#5fae6c", "#73bb74", "#4f9f66"][i % 3], [Math.cos(a) * r * 14, 1.4 + (1 - r) * 2.6, Math.sin(a) * r * 5.6], { scale: [3.4, 2.6, 2.8] });
  }
  for (const [x, z, h, r] of [[-7, 0, 11, 1.7], [-2.2, -1.5, 14, 2], [3.4, 0, 12.4, 1.8], [8, -0.6, 9.4, 1.5]]) {
    s.add(new THREE.CylinderGeometry(r * 0.82, r * 1.15, h, 9), "#d5dbe0", [x, h / 2, z]);
    for (const [dx, dy, k] of [[0, 0.3, 1.2], [r * 0.6, -0.3, 0.8], [-r * 0.6, -0.2, 0.8]]) {
      s.add(ball, "#62b06e", [x + dx, h + dy, z], { scale: [r * k, r * 0.7 * k, r * k] });
    }
  }
  return s.geometry();
}

/** 拾う貝がら。見つけやすいよう、輪を付ける。 */
export function shellMarker() {
  const group = new THREE.Group();
  const s = new Sculpture();
  for (let i = -3; i <= 3; i++) {
    s.add(ball, i % 2 ? "#ffd3dc" : "#ff9fb5", [Math.sin(i * 0.36) * 0.17, 0.09 + Math.cos(i * 0.36) * 0.13, 0], { scale: [0.055, 0.17, 0.06], rotate: [0, 0, -i * 0.36] });
  }
  place(s.geometry(), group, { size: 1.35 }).rotation.x = -0.5;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 28), new THREE.MeshBasicMaterial({ color: "#ff6f91" }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  group.add(ring);
  return group;
}

/** 貝のある所の水面。光る輪と、立ちのぼる泡。 */
export function bubbleMarker() {
  const group = new THREE.Group();
  const water = [0.95, 0.55].map((r) => new THREE.RingGeometry(r - 0.09, r, 32).rotateX(-Math.PI / 2).translate(0, 0.045, 0));
  const foam = Array.from({ length: 11 }, (_, i) => {
    const a = i * 2.4;
    const out = 0.12 + (i % 4) * 0.13;
    return new THREE.SphereGeometry(0.05 + (i % 3) * 0.035, 8, 6).translate(Math.cos(a) * out, 0.08 + i * 0.085, Math.sin(a) * out);
  });
  group.add(new THREE.Mesh(mergeGeometries([...water, ...foam]), new THREE.MeshBasicMaterial({ color: "#fffbe0" })));
  const s = new Sculpture();
  for (let i = -2; i <= 2; i++) s.add(ball, i % 2 ? "#ffd3dc" : "#ff8fab", [Math.sin(i * 0.5) * 0.2, 0.05, Math.cos(i * 0.5) * 0.2 - 0.1], { scale: [0.08, 0.03, 0.17], rotate: [0, i * 0.5, 0] });
  const shell = new THREE.Mesh(s.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true }));
  group.add(shell);
  return group;
}

/** 小島の、掘る場所の印。砂の山に×を描く。 */
export function digMarker() {
  const group = new THREE.Group();
  const s = new Sculpture();
  s.add(lathe([[0.72, 0], [0.5, 0.06], [0, 0.07]], 16), "#d9b97e");
  place(s.geometry(), group);
  const strokes = [-1, 1].map((side) => new THREE.PlaneGeometry(1.05, 0.2).rotateX(-Math.PI / 2).rotateY((side * Math.PI) / 4).translate(0, 0.09, 0));
  const ring = new THREE.RingGeometry(0.82, 0.9, 32).rotateX(-Math.PI / 2).translate(0, 0.05, 0);
  group.add(new THREE.Mesh(mergeGeometries([...strokes, ring]), new THREE.MeshBasicMaterial({ color: "#f0503c" })));
  return group;
}

/** ほり出した宝箱。ふたを開けて、掘った砂の上に置く。 */
export function treasureMarker() {
  const group = new THREE.Group();
  const s = new Sculpture();
  s.add(lathe([[0.62, 0], [0.45, 0.07], [0, 0.08]], 14), "#d9b97e");
  s.add(box(0.66, 0.34, 0.44), "#a8673a", [0, 0.23, 0]);
  s.add(box(0.66, 0.12, 0.44), "#8a5230", [0, 0.6, -0.3], { rotate: [-1.15, 0, 0] });
  for (const x of [-0.22, 0.22]) s.add(box(0.07, 0.36, 0.46, 0.01), "#f2c14e", [x, 0.23, 0]);
  // 陸から歩いて来る人に中身が見えるよう、口を北へ向ける
  place(s.geometry(), group, { size: 1.1, turn: Math.PI });
  // 夜の砂浜でも見失わないよう、光を受けない色で輪ときらめきを足す
  const gold = new THREE.MeshBasicMaterial({ color: "#ffe27a", side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.8, 32), gold);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  const coins = Array.from({ length: 9 }, (_, i) =>
    new THREE.SphereGeometry(1, 8, 6).scale(0.09, 0.06, 0.09).translate(((i % 5) - 2) * 0.12, 0.46 + (i % 2) * 0.05, ((i % 3) - 1) * 0.1));
  const sparkles = [[-0.18, 0.76, 1], [0.2, 0.92, 0.7], [0.04, 1.12, 0.5]]
    .map(([x, y, k]) => new THREE.OctahedronGeometry(0.09 * k).scale(0.6, 1.4, 0.6).translate(x, y, 0));
  const treasure = new THREE.Mesh(mergeGeometries([...coins.map((c) => c.toNonIndexed()), ...sparkles]), gold);
  group.add(ring, treasure);
  return group;
}

/** たき火の炎。根元は黄色、先は赤い舌を何枚か重ねる。 */
function flames() {
  const base = new THREE.Color("#ffe78a");
  const tip = new THREE.Color("#f4511e");
  const color = new THREE.Color();
  const tongues = [[0, 0, 0.19, 0.95], [0.17, 0.08, 0.12, 0.6], [-0.16, 0.1, 0.11, 0.66], [0.02, -0.17, 0.12, 0.54], [-0.05, 0.19, 0.09, 0.44]]
    .map(([x, z, r, h]) => {
      const shape = [[0, 0], [r * 0.8, h * 0.08], [r, h * 0.25], [r * 0.6, h * 0.55], [0, h]].map(([a, b]) => new THREE.Vector2(a, b));
      const geometry = new THREE.LatheGeometry(shape, 8);
      const at = geometry.attributes.position;
      const colors = new Float32Array(at.count * 3);
      for (let i = 0; i < at.count; i++) color.copy(base).lerp(tip, Math.min(1, at.getY(i) / h * 1.25)).toArray(colors, i * 3);
      geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      return geometry.translate(x, 0, z);
    });
  const mesh = litPane(mergeGeometries(tongues), "#ffffff", "#ffffff");
  mesh.material.vertexColors = true;
  mesh.material.fog = false;
  mesh.position.y = 0.2;
  return mesh;
}

/** 海の家の、部屋の明かりと軒の提灯。海の家の mesh の子にする。 */
function seahouseLights() {
  const windows = mergeGeometries([
    // 店の奥の壁の内側と、海の側の外の窓
    new THREE.PlaneGeometry(2.3, 0.8).translate(0, 1.22, -0.98),
    ...[-0.6, 0.6].map((x) => new THREE.PlaneGeometry(0.6, 0.5).rotateY(Math.PI).translate(x, 1.05, -1.12)),
  ]);
  const lanterns = mergeGeometries([-1.5, -0.5, 0.5, 1.5]
    .map((x) => new THREE.SphereGeometry(0.15, 10, 8).scale(1, 1.3, 1).translate(x, 1.68, 1.5)));
  const group = new THREE.Group();
  group.add(litPane(windows), litPane(lanterns, "#ff9d5c"));
  return group;
}

/** 海面のかすかな光。波より沖に、細い光の筋を散らす。 */
function glimmer(scene) {
  // 36本目までは、いまの60m四方の前の海。残りは、広げた東西の沖
  const streaks = Array.from({ length: 56 }, (_, i) => {
    const x = i < 36 ? -34 + ((i * 29) % 68) : (i % 2 ? 1 : -1) * (36 + ((i * 7) % 22));
    return { i, x, z: coastAt(shoreAt, x) + 3 + ((i * 13) % 17) };
  }).filter(({ x, z }) => Math.hypot((x - islet.x) / (islet.rx + 1.4), (z - islet.z) / (islet.rz + 0.8)) > 1)
    .map(({ i, x, z }) => new THREE.CircleGeometry(1, 8).rotateX(-Math.PI / 2).scale(0.3 + (i % 4) * 0.16, 1, 0.05).translate(x, 0, z));
  const mesh = litPane(mergeGeometries(streaks), "#7fa9c9", "#000000");
  Object.assign(mesh.material, { transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  mesh.position.y = 0.03;
  scene.add(mesh);
  return (time) => {
    mesh.position.x = 0.5 * Math.sin(time * 0.6);
    mesh.material.opacity = 0.75 + 0.25 * Math.sin(time * 1.7);
  };
}

/** 沖へ伸びる、月の光の帯。揺れる水面で切れ切れになった形にする。 */
function moonPath(scene) {
  const streaks = Array.from({ length: 44 }, (_, i) => {
    const out = 5 + i * 0.7;
    const spread = 0.3 + out * 0.05;
    return new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2).scale(spread * (0.4 + ((i * 7) % 5) * 0.13), 1, 0.035 + out * 0.004)
      .translate(-6 + Math.sin(i * 2.4) * spread * 0.8, 0, shoreAt(-6) + out);
  });
  const mesh = litPane(mergeGeometries(streaks), "#8f9a86", "#000000");
  Object.assign(mesh.material, { transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  mesh.position.y = 0.032;
  scene.add(mesh);
  return (time) => {
    mesh.position.x = 0.14 * Math.sin(time * 1.1);
    mesh.material.opacity = 0.8 + 0.2 * Math.sin(time * 1.3 + 1);
  };
}

export const build = inSteps(function* (area, scene) {
  layGround(area, scene);
  yield;
  // 砂浜には草むらの色を敷かない
  const meadow = new THREE.Group();
  patches(["#bfd894", "#d8e8b4"], meadow, area.half - 3);
  scene.add(.../** @type {THREE.Mesh[]} */ (meadow.children).filter((o) => o.geometry.computeBoundingBox() ?? o.geometry.boundingBox.max.z < -2));
  paths(area, { trail: "#eadfb4", parking: "#e4cfa2", edge: "#cfab7c", road: "#f1dfbd" }, scene);
  yield;
  growGrass(area, scene, ({ z }) => z < -2, { reach: area.half + 3, tufts: 1800, daisies: 480 });
  yield;
  const waves = surf(scene);
  const shine = glimmer(scene);
  const moonlight = moonPath(scene);
  forest(area, scene, ({ z }) => z < 2);
  yield;
  buildCape(shoreAt, scene);
  buildSnackBar(scene);
  buildOrnaments(scene);
  yield;

  const { pier, bridge } = area;
  place(pierGeometry(pier), scene, { x: pier.x });
  place(ropeGeometry(), scene).castShadow = false;
  place(bridgeGeometry(bridge), scene, { x: bridge.x, z: bridge.z, ink: "#a9805a" });
  place(island(), scene, { x: -24, z: 78, ink: "#4d7a6a" }).castShadow = false;
  yield;

  const builders = { seahouse, boat, castle, parasol, campfire, house };
  const fire = flames();
  const placed = [];
  for (const mark of area.landmarks) {
    const mesh = place(builders[mark.kind](mark), scene, { x: mark.x, z: mark.z, turn: mark.face ?? 0 });
    if (mark.kind === "house") mesh.add(houseLights());
    if (mark.kind === "seahouse") mesh.add(seahouseLights());
    const lights = [];
    if (mark.kind === "campfire" || mark.kind === "seahouse") {
      const [r, tone] = mark.kind === "campfire" ? [3.4, "#86481c"] : [3, "#5c4020"];
      const glow = glowDisc(r, r, tone);
      glow.position.set(mark.x, 0.05, mark.z);
      scene.add(glow);
      lights.push(glow);
    }
    if (mark.kind === "campfire") mesh.add(fire);
    placed.push(breakable(scene, mark.id, mesh, { lights }));
    yield;
  }

  let night = 0;
  scene.userData.night = (amount) => (night = amount);
  scene.userData.tick = (time) => {
    waves(time);
    shine(time);
    moonlight(time);
    // 炎は、夜が深まるにつれて立ち上がる
    const height = night * (1 + 0.13 * Math.sin(time * 9) + 0.08 * Math.sin(time * 14.3));
    fire.scale.set(night * (1 + 0.05 * Math.sin(time * 11)), height, night);
    fire.rotation.y = time * 1.3;
  };

  return [
    ...plantAll(area.plants, scene, {
      palm: { shapes: [0, 1, 2].map(palmGeometry), leaf: "#8cc870" },
      hibiscus: { shapes: [0, 1].map(hibiscusGeometry), burst: ["#f0604d", "#ff9a5c"] },
    }),
    ...placed,
  ];
});
