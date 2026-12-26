// 天気と季節の見た目の部品。三角形を増やさないよう、色の塗り替えと、同じ形のまとめ描きで表す。
import * as THREE from "three";
import { whenCoarse } from "../coarse.js";
import { roadHalfOf } from "../layout.ts";
import { addInk, rememberColors, Sculpture, toon } from "../style.js";
import { groundAt, isHilly, slopeAt } from "../terrain.ts";
import { dropAt } from "../weather.ts";

// 木と茂みと遠くの森の色（props/plants.js, area-view.js, props/backdrop.js）を、季節の色へ読み替える
const FOLIAGE = {
  "#aecb8e": { spring: "#b9d992", summer: "#93c172", autumn: "#dfba5c", winter: "#adc0a8" },
  "#a3c384": { spring: "#aed488", summer: "#86b766", autumn: "#d4934c", winter: "#a1b69e" },
  "#b8d298": { spring: "#c4e09d", summer: "#a0c97d", autumn: "#e4c86c", winter: "#b8c9b2" },
  "#9cc487": { spring: "#f4bccd", summer: "#7db368", autumn: "#e0713f", winter: "#a2b8a2" },
  "#a9cd8d": { spring: "#fbd3df", summer: "#8abd6e", autumn: "#ecaa3e", winter: "#b0c4ac" },
  "#a9c889": { spring: "#b6d88f", summer: "#8fbc6e", autumn: "#d9a852", winter: "#a9bda5" },
  "#a3c988": { spring: "#f6c6d4", summer: "#83b86a", autumn: "#e58e40", winter: "#a9bea6" },
  "#7fa68a": { spring: "#86b08a", summer: "#6c9c78", autumn: "#b08a58", winter: "#8aa09c" },
  "#8bb092": { spring: "#95ba92", summer: "#78a780", autumn: "#bfa262", winter: "#96aba6" },
};
const SNOW = new THREE.Color("#f7fbff");
// 起動のたびに何万もの点を塗るので、色の名前は先に読み解いておく
const palette = Object.entries(FOLIAGE).map(([hex, seasons]) => ({
  from: new THREE.Color(hex),
  seasons: Object.fromEntries(Object.entries(seasons).map(([season, name]) => [season, new THREE.Color(name)])),
}));
// 地面の草の株（props/ground.js）
const TUFT = new THREE.Color("#7d9f5c");
// これより低い面は、道や敷物なので雪を載せない
const SNOW_HEIGHT = 0.6;

const sameColor = (c, r, g, b) => Math.abs(c.r - r) + Math.abs(c.g - g) + Math.abs(c.b - b) < 0.01;

/** エリアの形の色を、季節の葉の色にして、上を向いた面に雪を載せる。何度呼んでも、元の色から塗る。 */
export function createPainter(groups) {
  const targets = [];
  const flats = [];
  const tufts = [];
  const seen = new Set();
  /** いまの季節と積もり方。あとからできた粗い形も、同じ色に塗る。 */
  let now;
  function recolor({ color, base, leaves, tops }, { season, cover }) {
    const { array } = color;
    array.set(base);
    for (const { from, to, seasons } of leaves) {
      const { r, g, b } = seasons[season];
      for (let at = from; at < to; at += 3) {
        array[at] = r;
        array[at + 1] = g;
        array[at + 2] = b;
      }
    }
    const thick = cover * 0.92;
    if (thick) {
      for (const at of tops) {
        array[at] += (SNOW.r - array[at]) * thick;
        array[at + 1] += (SNOW.g - array[at + 1]) * thick;
        array[at + 2] += (SNOW.b - array[at + 2]) * thick;
      }
    }
    color.needsUpdate = true;
  }
  function collect(geometry, matrixWorld) {
    const { color, normal, position } = geometry.attributes;
    if (!color || !normal || seen.has(geometry)) return;
    seen.add(geometry);
    const base = color.array.slice();
    const leaves = [];
    const tops = [];
    let leaf;
    const m = matrixWorld.elements;
    for (let i = 0; i < color.count; i++) {
      const at = i * 3;
      // 部品ごとに同じ色が続くので、色が変わった所でだけ探す
      if (!i || base[at] !== base[at - 3] || base[at + 1] !== base[at - 2] || base[at + 2] !== base[at - 1]) {
        leaf = palette.find(({ from }) => sameColor(from, base[at], base[at + 1], base[at + 2]));
        if (leaf) leaves.push({ from: at, to: at, seasons: leaf.seasons });
      }
      if (leaf) leaves.at(-1).to = at + 3;
      if (normal.getY(i) > 0.55 && m[1] * position.getX(i) + m[5] * position.getY(i) + m[9] * position.getZ(i) + m[13] > SNOW_HEIGHT) tops.push(at);
    }
    if (!leaves.length && !tops.length) return;
    rememberColors(color, base);
    const target = { color, base, leaves, tops };
    targets.push(target);
    if (now) recolor(target, now);
  }
  function add(group) {
    group.updateMatrixWorld(true);
    group.traverse((mesh) => {
      // 遠くの木と茂みの簡略な形
      if (mesh.isInstancedMesh) {
        const { color } = mesh.material;
        if (sameColor(TUFT, color.r, color.g, color.b)) return tufts.push(mesh.material);
        const leaf = palette.find(({ from }) => sameColor(from, color.r, color.g, color.b));
        if (leaf) return flats.push({ material: mesh.material, seasons: leaf.seasons });
      }
      if (!mesh.geometry || !mesh.material.vertexColors) return;
      // 遠くで差し替わる粗い形も塗らないと、離れた所だけ季節が変わらない
      collect(mesh.geometry, mesh.matrixWorld);
      whenCoarse(mesh.geometry, (coarse) => collect(coarse, mesh.matrixWorld));
    });
  }
  const tintTuft = (material) => material.color.copy(TUFT).lerp(SNOW, now.cover * 0.6);
  const tintFlat = ({ material, seasons }) => material.color.set(seasons[now.season]).lerp(SNOW, now.cover * 0.45);
  groups.forEach(add);
  return Object.assign((season, cover) => {
    now = { season, cover };
    for (const target of targets) recolor(target, now);
    tufts.forEach(tintTuft);
    flats.forEach(tintFlat);
  }, {
    /** あとからできた景色を、いまの季節と積もり方に塗る。 */
    add(group) {
      const [tuft, flat] = [tufts.length, flats.length];
      add(group);
      if (!now) return;
      tufts.slice(tuft).forEach(tintTuft);
      flats.slice(flat).forEach(tintFlat);
    },
  });
}

const pose = new THREE.Object3D();
const UP = new THREE.Vector3(0, 1, 0);
const normal = new THREE.Vector3();
const lean = new THREE.Quaternion();
const TOWN_CENTER = { x: 0, z: 0 };

function instances(geometry, material, count) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  return mesh;
}

/** 0個でも見せておくと、描く準備の計算が1つ分かかる。 */
function showOnly(mesh, count) {
  mesh.count = count;
  mesh.visible = count > 0;
}

/** 地面から y だけ上に、坂に沿わせて置く。origin は、x と z の原点の、町の座標での位置。 */
function put(mesh, i, x, y, z, { turn = 0, scale = 1, stretch = 1, origin = TOWN_CENTER } = {}) {
  pose.position.set(x, y, z);
  pose.rotation.set(0, turn, 0);
  if (isHilly()) {
    const at = { x: x + origin.x, z: z + origin.z };
    const slope = slopeAt(at.x, at.z);
    pose.position.y += groundAt(at.x, at.z);
    pose.quaternion.premultiply(lean.setFromUnitVectors(UP, normal.set(-slope.x, 1, -slope.z).normalize()));
  }
  pose.scale.set(scale, scale, scale * stretch);
  pose.updateMatrix();
  mesh.setMatrixAt(i, pose.matrix);
}

const flatDisc = (radius, sides) => new THREE.CircleGeometry(radius, sides).rotateX(-Math.PI / 2);

/** 雨粒や雪。update に渡した視点のまわりにだけ、地面の高さから上に降らせる。 */
export function createFalling(scene, { width, height, turn = 0, color, opacity = 1, fall }, capacity) {
  const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
  const mesh = instances(new THREE.PlaneGeometry(width, height).rotateZ(turn), material, capacity);
  mesh.visible = false;
  scene.add(mesh);
  const ahead = new THREE.Vector3();
  const center = { x: 0, z: 0 };
  const drop = { x: 0, y: 0, z: 0 };
  const facing = new THREE.Matrix4();
  const { array } = mesh.instanceMatrix;
  return {
    mesh,
    // 毎刻み、数百の粒を置き直す。向きは全部の粒で同じなので、1粒ずつの姿の計算はせず、行列へ直に書く
    update(time, camera, count) {
      mesh.count = Math.min(count, capacity);
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) return;
      camera.getWorldDirection(ahead).setY(0).normalize();
      const { x: eyeX, y: eyeY, z: eyeZ } = camera.position;
      center.x = eyeX + ahead.x * 7;
      center.z = eyeZ + ahead.z * 7;
      const { elements } = facing.makeRotationFromQuaternion(camera.quaternion);
      for (let i = 0; i < mesh.count; i++) {
        const { x, y: above, z } = dropAt(i, time, center, fall, drop);
        const y = above + groundAt(x, z);
        // 目の前を通る粒は、画面をふさぐほど大きく映るので消す
        const size = (x - eyeX) ** 2 + (y - eyeY) ** 2 + (z - eyeZ) ** 2 < 14 ? 0 : 1;
        const at = i * 16;
        for (let k = 0; k < 11; k++) array[at + k] = elements[k] * size;
        array[at + 12] = x;
        array[at + 13] = y;
        array[at + 14] = z;
        array[at + 15] = 1;
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** 道のわきの水たまり。amount は0〜1で、乾くにつれて小さくなる。origin はエリアの中心。 */
export function createPuddles(area, group, origin) {
  const spots = area.roads.flatMap((road, r) => [0.3, 0.72].map((at, i) => {
    const { points } = road;
    const k = Math.floor(points.length * at);
    const [a, b] = [points[k], points[k + 1]];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const side = ((r + i) % 2 ? 1 : -1) * roadHalfOf(road) * 0.6;
    return { x: a.x + ((b.z - a.z) / length) * side, z: a.z - ((b.x - a.x) / length) * side, turn: Math.atan2(b.x - a.x, b.z - a.z), size: 0.5 + ((r * 3 + i) % 3) * 0.14 };
  }));
  const mesh = instances(flatDisc(1, 10), new THREE.MeshBasicMaterial({ color: "#a5cbdc" }), spots.length);
  mesh.visible = false;
  group.add(mesh);
  let shown = 0;
  return (amount) => {
    mesh.visible = amount > 0.05;
    if (!mesh.visible || Math.abs(amount - shown) < 0.02) return;
    shown = amount;
    spots.forEach(({ x, z, turn, size }, i) => put(mesh, i, x, 0.027, z, { turn, scale: size * amount, stretch: 1.6, origin }));
    mesh.instanceMatrix.needsUpdate = true;
  };
}

// 雪が溶けて出てきた地面に、跡だけが青く残らないよう、薄くできるようにする
const printMaterial = () => new THREE.MeshBasicMaterial({ color: "#b4c6de", transparent: true, depthWrite: false });

/** 雪の上の足跡。古いものから順に使い回す。 */
export function createFootprints(scene, capacity = 90) {
  const mesh = instances(flatDisc(0.085, 5), printMaterial(), capacity);
  showOnly(mesh, 0);
  scene.add(mesh);
  const walkers = new Map();
  let next = 0;
  return {
    mesh,
    /** who が前の足跡から一歩ぶん進んでいたら、足跡を残す。 */
    walk(who, { x, z }) {
      const last = walkers.get(who);
      if (!last) return walkers.set(who, { x, z, side: 1 });
      const [dx, dz] = [x - last.x, z - last.z];
      const far = Math.hypot(dx, dz);
      if (far < 0.4) return;
      // 交代や乗り降りで飛んだ分は、歩いた跡にしない
      if (far < 1.5) {
        const turn = Math.atan2(dx, dz);
        last.side *= -1;
        put(mesh, next, x + Math.cos(turn) * 0.11 * last.side, 0.04, z - Math.sin(turn) * 0.11 * last.side, { turn, stretch: 1.5 });
        next = (next + 1) % capacity;
        showOnly(mesh, Math.min(capacity, mesh.count + 1));
        mesh.instanceMatrix.needsUpdate = true;
      }
      Object.assign(last, { x, z });
    },
    clear() {
      next = 0;
      showOnly(mesh, 0);
      walkers.clear();
    },
  };
}

/** 雪の上の、車の跡。古いものから順に使い回す。 */
export function createTracks(scene, capacity = 240) {
  const stripe = new THREE.PlaneGeometry(0.16, 0.62).rotateX(-Math.PI / 2);
  const mesh = instances(stripe, printMaterial(), capacity);
  showOnly(mesh, 0);
  scene.add(mesh);
  const last = new Map();
  let next = 0;
  return {
    mesh,
    /** car が前の跡から半歩ぶん進んでいたら、左右の車輪の跡を残す。 */
    roll(car, { x, z }) {
      const from = last.get(car);
      const [dx, dz] = from ? [x - from.x, z - from.z] : [0, 0];
      const far = Math.hypot(dx, dz);
      if (from && far < 0.55) return;
      last.set(car, { x, z });
      // 別の場所へ移した分は、走った跡にしない
      if (!from || far > 2.5) return;
      const turn = Math.atan2(dx, dz);
      for (const side of [1, -1]) {
        put(mesh, next, x + Math.cos(turn) * 0.55 * side, 0.035, z - Math.sin(turn) * 0.55 * side, { turn, stretch: far / 0.6 });
        next = (next + 1) % capacity;
      }
      showOnly(mesh, Math.min(capacity, mesh.count + 2));
      mesh.instanceMatrix.needsUpdate = true;
    },
    clear() {
      next = 0;
      showOnly(mesh, 0);
      last.clear();
    },
  };
}

/** 小さな花を、積もるにつれて雪に埋める。 */
export function createBurial(groups) {
  const beds = [];
  const add = (group) => beds.push(...group.children.filter((o) => o.userData.flowers).map((mesh) => ({ mesh, all: mesh.count })));
  groups.forEach(add);
  return Object.assign((cover) => {
    for (const { mesh, all } of beds) {
      showOnly(mesh, Math.round(all * (1 - cover)));
      // 映る分だけを選ぶ物（scattered.js）は、本数を毎コマ決め直す
      mesh.userData.buried = cover;
    }
  }, { add });
}

const UMBRELLAS = ["#8fc3e6", "#f7a8b8", "#f9d977", "#b9d99a"];

/** 住人がさす傘。top は傘のてっぺんの高さ。 */
export function createUmbrella(i, top) {
  const group = new THREE.Group();
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.24, 8, 1, true),
    toon({ color: UMBRELLAS[i % UMBRELLAS.length], side: THREE.DoubleSide }));
  canopy.position.y = top - 0.12;
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, top - 0.6, 4, 1, true), toon("#a06f47"));
  stick.position.y = (top + 0.6) / 2 - 0.1;
  addInk(canopy);
  group.add(canopy, stick);
  group.position.x = 0.16;
  group.visible = false;
  return group;
}

/** 冬の木に下げる灯り。昼は色の玉、夜は光って見える。tree は木の形の mesh。 */
export function hangLights(tree) {
  lights ??= (() => {
    const s = new Sculpture();
    const bulb = new THREE.OctahedronGeometry(0.11);
    // 木の形（props/plants.js）の葉の、すぐ外側
    const rings = [[1.25, 1.82], [1.22, 2.08], [1.08, 2.4], [0.9, 2.68]];
    for (let i = 0; i < 14; i++) {
      const [r, y] = rings[i % rings.length];
      const a = i * 2.39996;
      s.add(bulb, ["#ffe27a", "#ff8f86", "#8fd0ff", "#fff6e0"][i % 4], [Math.cos(a) * r, y, Math.sin(a) * r]);
    }
    return s.geometry();
  })();
  // 隠れる木を半透明にする処理（camera.js）は素材を書き換えるので、木ごとに素材を分ける
  const material = new THREE.MeshBasicMaterial({ vertexColors: true });
  material.userData.glow = true;
  const mesh = new THREE.Mesh(lights, material);
  mesh.raycast = () => {};
  tree.add(mesh);
  return mesh;
}
let lights;

/** 木の根元に散る、春の花と秋の落ち葉。area と group はエリアの座標で、origin はその中心。 */
export function createScatter(area, group, origin) {
  const spots = area.plants.filter(({ kind }) => kind === "tree").flatMap(({ x, z, r }, t) =>
    Array.from({ length: 7 }, (_, i) => {
      const a = i * 2.39996 + t;
      const reach = r * 0.7 + 0.25 + (i % 3) * 0.32;
      return { x: x + Math.cos(a) * reach, z: z + Math.sin(a) * reach, turn: a * 3, i };
    })).filter((p) => area.roadGap(p) > 0.15);
  const make = (geometry, colors, y, scale) => {
    const mesh = instances(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), spots.length);
    const color = new THREE.Color();
    spots.forEach(({ x, z, turn, i }, k) => {
      put(mesh, k, x, y, z, { turn, scale: scale + (i % 3) * scale * 0.2, origin });
      mesh.setColorAt(k, color.set(colors[i % colors.length]));
    });
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  };
  const flowers = make(flatDisc(1, 5), ["#ffffff", "#ff9fb5", "#ffe06b", "#ffc2d4"], 0.09, 0.09);
  const leaves = make(flatDisc(1, 4), ["#e0713f", "#ecaa3e", "#c9583f", "#d9b04c"], 0.036, 0.1);
  return (season) => {
    flowers.visible = season === "spring";
    leaves.visible = season === "autumn";
  };
}
