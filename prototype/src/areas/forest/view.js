// 大きな森の見た目。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { distanceToLine, HALF_SIZE, ROAD_WIDTH } from "../../layout.ts";
import { rememberCoarse } from "../../coarse.js";
import { glints } from "../../materials.js";
import { inSteps } from "../../piecemeal.ts";
import { forest as farWoods, ring } from "../../props/backdrop.js";
import { flat, growGrass, paths, puddle } from "../../props/ground.js";
import { glowDisc, litPane } from "../../props/night.js";
import { petal, plantAll } from "../../props/plants.js";
import { ball, bead, box, CREAM, DARK_WOOD, lathe, rod, WOOD } from "../../props/shapes.js";
import { place, Sculpture, signTexture } from "../../style.js";
import { undergrowth } from "./area.ts";
import { buildDeep } from "./deep-view.js";
import { buildSigns } from "./sign-view.js";

const MOSS = "#94bd5e";
const STEM = "#fff1d6";
const EYE = "#3d2f28";
// 葉と岩は数が多い。共通の ball のままだと、描く三角形が上限を超える
const puff = new THREE.SphereGeometry(1, 9, 6);
const leafShape = new THREE.SphereGeometry(1, 6, 3);

function layGround(area, scene) {
  flat(new THREE.CircleGeometry(area.half + 13, 64).rotateX(-Math.PI / 2), "#b7d083", 0.004, scene);
  // 木もれ日。明るい丸と木の影の丸を、重ならない高さでまぜる
  for (let i = 0; i < 150; i++) {
    const a = i * 2.39996;
    const r = (area.half + 1) * Math.sqrt((i + 0.5) / 150);
    const sunny = i % 3 !== 0;
    const size = sunny ? 0.45 + (i % 5) * 0.2 : 1.4 + (i % 4) * 0.5;
    flat(puddle({ x: Math.cos(a) * r, z: Math.sin(a) * r, rx: size * 1.25, rz: size }, 0.14, i),
      sunny ? (i % 2 ? "#dbe794" : "#cfe08c") : "#a6c479", sunny ? 0.0068 : 0.0052, scene);
  }
}

/** 輪になって重なる、こんもりした葉。 */
function crown(s, colors, [x, y, z], radius, height) {
  s.add(puff, colors[0], [x, y, z], { scale: [radius, height, radius] });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + y;
    s.add(puff, colors[1 + (i % 2)], [x + Math.cos(a) * radius * 0.78, y - height * 0.2 + (i % 3) * 0.25, z + Math.sin(a) * radius * 0.78],
      { scale: [radius * 0.55, height * 0.72, radius * 0.55] });
  }
}

function roots(s, color, radius, reach) {
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + 0.3;
    s.add(ball, color, [Math.cos(a) * radius, 0.12, Math.sin(a) * radius], { scale: [reach, 0.26, 0.3], rotate: [0, -a, 0] });
  }
}

/**
 * 太い大木。葉は、カメラをさえぎらないよう高い所だけに付ける。
 * 根元と上を分けるのは、1つの形にすると外接球が大きく、数m離れたカメラでも幹まで半透明になるため。
 */
function bigTree(type) {
  const s = new Sculpture();
  const top = new Sculpture();
  if (type === 0) {
    const bark = "#a97c55";
    s.add(lathe([[1.55, 0], [1.22, 0.5], [1.05, 2], [1.01, 3.5]], 20), bark);
    top.add(lathe([[1.01, 3.5], [0.95, 6], [1.2, 8], [0, 8.6]], 20), bark);
    roots(s, bark, 1.2, 0.75);
    for (const [a, lean] of [[0.4, 0.8], [2.6, 0.9], [4.5, 0.75]]) {
      top.add(rod(0.28, 0.5, 3.4, 9), bark, [Math.cos(a) * 1.5, 8.2, Math.sin(a) * 1.5], { rotate: [Math.sin(a) * lean, 0, -Math.cos(a) * lean] });
      crown(top, ["#93c372", "#a5cf7c", "#84b76c"], [Math.cos(a) * 3, 9.8, Math.sin(a) * 3], 2.5, 1.6);
    }
    crown(top, ["#9fcb78", "#90c070", "#b0d682"], [0, 11.3, 0], 3.2, 2);
    s.add(ball, "#5d422f", [0, 2.6, 0.98], { scale: [0.34, 0.48, 0.14] });
    s.add(new THREE.TorusGeometry(0.42, 0.1, 8, 18), "#c4966a", [0, 2.6, 1.02], { scale: [0.9, 1.2, 1] });
  } else if (type === 1) {
    const bark = "#b57f5f";
    s.add(lathe([[1.5, 0], [1.1, 0.7], [0.92, 3], [0.9, 3.5]], 18), bark);
    top.add(lathe([[0.9, 3.5], [0.62, 12], [0, 12.2]], 18), bark);
    roots(s, bark, 1.15, 0.7);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      s.add(rod(0.06, 0.1, 2.8, 5), "#9c6b50", [Math.cos(a) * 0.94, 2.1, Math.sin(a) * 0.94], { rotate: [-Math.sin(a) * 0.05, 0, Math.cos(a) * 0.05] });
    }
    for (const [y, radius] of [[8, 3.4], [10.1, 2.8], [12, 2.1], [13.5, 1.3]]) {
      crown(top, ["#6fab75", "#7fb87c", "#64a06e"], [0, y, 0], radius, radius * 0.42);
    }
  } else {
    const bark = "#94785a";
    for (let i = 0; i < 9; i++) {
      (i < 3 ? s : top).add(rod(1.08 - i * 0.04, 1.18 - i * 0.04, 1.15, 14), bark, [Math.sin(i * 0.8) * 0.22, 0.5 + i, Math.cos(i * 0.8) * 0.18 - 0.18]);
    }
    roots(s, bark, 1.2, 0.8);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      s.add(ball, MOSS, [Math.cos(a) * 1.04, 0.5 + (i % 5) * 0.85, Math.sin(a) * 1.04], { scale: [0.42, 0.5, 0.42] });
    }
    for (const [x, y, z, radius] of [[0, 10.4, 0, 3], [2.8, 9, 0.8, 2.2], [-2.6, 9.3, -1, 2.3], [-0.4, 8.6, 2.6, 1.9]]) {
      crown(top, ["#b9d57a", "#a8cc72", "#cadd86"], [x, y, z], radius, radius * 0.62);
    }
  }
  return [s.geometry(), top.geometry()];
}

/** 散らして植える、細めの木。 */
function woodGeometry(seed) {
  const s = new Sculpture();
  s.add(lathe([[0.42, 0], [0.26, 0.4], [0.2, 2.6], [0.15, 4.4], [0, 4.5]], 12), seed % 2 ? "#a97c55" : "#8f7057");
  const colors = [["#8fc073", "#9fcb7a", "#80b46c"], ["#73ad78", "#82b980", "#68a26f"], ["#b0d078", "#bfda84", "#a2c56e"]][seed];
  crown(s, colors, [0, 4.7 + seed * 0.3, 0], 1.3, 0.95);
  if (seed === 1) crown(s, colors, [0, 5.9, 0], 0.85, 0.7);
  return s.geometry();
}

/** きのこ。大きさ1で、かさの半径が1.4。 */
function mushroom(s, color, [x, z] = [0, 0], size = 1, turn = 0, sides = 12) {
  const at = ([px, py, pz]) => [x + px * size, py * size, z + pz * size];
  const scale = [size, size, size];
  s.add(lathe([[0.55, 0], [0.62, 0.22], [0.44, 0.9], [0.4, 1.7], [0, 1.75]], sides), STEM, at([0, 0, 0]), { scale });
  s.add(lathe([[0.2, 1.5], [1.36, 1.46], [1.44, 1.62], [1.2, 2.08], [0.7, 2.42], [0, 2.56]], sides + 4), color, at([0, 0, 0]), { scale });
  s.add(lathe([[0.3, 1.56], [1.3, 1.45], [1.3, 1.5]], sides + 4), "#f3dcb4", at([0, -0.04, 0]), { scale });
  for (let i = 0; i < (sides < 10 ? 3 : 7); i++) {
    const a = i * 2.4 + turn;
    const [reach, y] = i % 2 ? [1.17, 2.04] : [0.68, 2.39];
    s.add(sides < 10 ? petal : bead, CREAM, at([Math.cos(a) * reach, y, Math.sin(a) * reach]), { scale: [0.2 * size, 0.09 * size, 0.2 * size] });
  }
}

/** きのこの家。戸は+Z側。 */
function mushHouse({ color }) {
  const s = new Sculpture();
  s.add(lathe([[1.75, 0], [1.85, 0.2], [1.55, 1.2], [1.5, 2.3], [0, 2.4]], 30), STEM);
  s.add(lathe([[0.6, 2.05], [2.55, 1.95], [2.68, 2.2], [2.3, 3.1], [1.35, 3.8], [0, 4.1]], 34), color);
  s.add(lathe([[1.2, 2.14], [2.45, 1.94], [2.45, 2.02]], 34), "#f3dcb4", [0, -0.05, 0]);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const [reach, y] = i % 2 ? [2.27, 3.04] : [1.36, 3.74];
    s.add(ball, CREAM, [Math.cos(a) * reach, y, Math.sin(a) * reach], { scale: [0.33, 0.14, 0.33] });
  }
  s.add(box(0.9, 1.3, 0.3, 0.14), DARK_WOOD, [0, 0.66, 1.62]);
  s.add(ball, "#ffd86b", [0.26, 0.68, 1.79], { scale: [0.07, 0.07, 0.07] });
  s.add(box(1.2, 0.1, 0.5), "#c9c4ba", [0, 0.05, 1.95]);
  for (const a of [0.8, -0.8]) {
    s.add(rod(0.34, 0.34, 0.2, 18), WOOD, [Math.sin(a) * 1.55, 1.2, Math.cos(a) * 1.55], { rotate: [Math.PI / 2, 0, -a] });
    s.add(rod(0.25, 0.25, 0.24, 18), "#ffe7a0", [Math.sin(a) * 1.56, 1.2, Math.cos(a) * 1.56], { rotate: [Math.PI / 2, 0, -a] });
  }
  return s.geometry();
}

function bigShroom({ r, color }) {
  const s = new Sculpture();
  mushroom(s, color, [0, 0], r / 1.05);
  mushroom(s, color, [r * 0.75, r * 0.45], r * 0.32, 1);
  return s.geometry();
}

function toadstoolSculpture(seed, [large, small]) {
  const s = new Sculpture();
  const color = ["#ee7565", "#f5b84f", "#c79bd6"][seed];
  mushroom(s, color, [0, 0], 0.72, seed, large);
  mushroom(s, color, [0.66, 0.4], 0.36, seed + 2, small);
  mushroom(s, color, [-0.55, 0.55], 0.24, seed + 4, small);
  return s;
}

function toadstoolGeometry(seed) {
  const geometry = toadstoolSculpture(seed, [12, 12]).geometry();
  // 部品ごとに粗くしても4分の1しか減らない。遠くでは見えない水玉を減らし、小さい2本はもっと粗くする
  rememberCoarse(geometry, () => toadstoolSculpture(seed, [7, 4]).geometry());
  return geometry;
}

function mossyStone(s, [x, z], size) {
  s.add(puff, "#c3c2b6", [x, size * 0.45, z], { scale: [size, size * 0.8, size * 0.85] });
  s.add(puff, MOSS, [x - size * 0.08, size * 0.96, z], { scale: [size * 0.8, size * 0.34, size * 0.7] });
  s.add(puff, MOSS, [x + size * 0.45, size * 0.75, z + size * 0.3], { scale: [size * 0.45, size * 0.3, size * 0.4] });
}

function mossRockGeometry() {
  const s = new Sculpture();
  mossyStone(s, [0, 0], 0.85);
  mossyStone(s, [0.75, 0.35], 0.4);
  return s.geometry();
}

function boulder({ r }) {
  const s = new Sculpture();
  mossyStone(s, [0, 0], r * 1.05);
  mossyStone(s, [r * 0.85, r * 0.5], r * 0.45);
  s.add(puff, "#b6b5a8", [-r * 0.5, r * 1.05, -r * 0.2], { scale: [r * 0.6, r * 0.55, r * 0.55] });
  s.add(puff, MOSS, [-r * 0.5, r * 1.45, -r * 0.2], { scale: [r * 0.52, r * 0.24, r * 0.48] });
  return s.geometry();
}

/** 漂うほたる。数がいくつでも1回で描けるよう、点の集まりにする。昼は描かない。 */
function fireflies(spots) {
  const size = 16;
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const d = Math.hypot((i % size) - 7.5, Math.floor(i / size) - 7.5) / 7.5;
    pixels.set([255, 255, 255, 255 * Math.max(0, 1 - d) ** 1.5], i * 4);
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const { sprite: points, attribute: position } = glints(new Float32Array(spots.length * 3), {
    color: "#e4ff8a", map, size: 0.3, transparent: true,
  });
  const { material } = points;
  points.visible = false;
  const drift = (time) => {
    spots.forEach(([x, y, z], i) => position.setXYZ(i,
      x + Math.sin(time * 0.5 + i * 1.7) * 0.7, y + Math.sin(time * 0.9 + i * 2.9) * 0.3, z + Math.cos(time * 0.4 + i * 2.3) * 0.7));
    position.needsUpdate = true;
  };
  const night = (amount) => {
    material.opacity = Math.max(0, amount * 2 - 1);
    points.visible = material.opacity > 0;
  };
  drift(0);
  return { points, drift, night };
}

// 灯りが出っ張った分まで視線をさえぎる物に数えると、昼の半透明化の起き方が変わる
function lamp(mesh, shapes, night, day) {
  const pane = litPane(mergeGeometries(shapes), night, day);
  pane.raycast = () => {};
  mesh.add(pane);
}

function pool(scene, x, z, r, tone) {
  const disc = glowDisc(r, r, tone);
  disc.position.set(x, 0.05, z);
  scene.add(disc);
}

function houseLights(mesh, scene, { x, z, face }) {
  lamp(mesh, [0.8, -0.8].map((a) =>
    new THREE.CircleGeometry(0.25, 18).rotateY(a).translate(Math.sin(a) * 1.69, 1.2, Math.cos(a) * 1.69)), "#ffd57a", "#ffe7a0");
  pool(scene, x + Math.sin(face) * 2.4, z + Math.cos(face) * 2.4, 2, "#6b4a1c");
}

/** ラーメン屋の店の中と、ちょうちん。 */
function ramenLights(mesh, scene, { x, z, face }) {
  lamp(mesh, [new THREE.PlaneGeometry(3.9, 1.2).translate(0, 1.5, 0.11)], "#ffc66a", "#fff0cf");
  lamp(mesh, [-2.4, 2.4].map((px) => new THREE.SphereGeometry(1, 12, 8).scale(0.32, 0.44, 0.32).translate(px, 1.75, 1.55)), "#ff8a45", "#f0604d");
  pool(scene, x + Math.sin(face) * 2.4, z + Math.cos(face) * 2.4, 3.2, "#70421c");
}

/** 道ばたの小さいきのこのかさと、足元の明かり。 */
function glowingSprouts(area, scene) {
  const caps = [];
  const pools = [];
  /** @type {THREE.Mesh} */
  const base = glowDisc(1, 1, "#163c34");
  undergrowth.filter((p) => p.kind === "sprout" && area.distanceToRoad(p) < ROAD_WIDTH / 2 + 2.6).forEach(({ x, z, r, turn }) => {
    const s = new Sculpture();
    for (const [dx, dz, size] of [[0, 0, r * 0.55], [r * 0.75, r * 0.3, r * 0.34]]) {
      // かさの形（mushroom）をひと回り大きくして重ねる
      s.add(lathe([[1.42, 1.44], [1.5, 1.62], [1.25, 2.12], [0.72, 2.48], [0, 2.62]], 7), "#ffffff", [x + dx, 0, z + dz],
        { rotate: [0, turn, 0], scale: [size, size, size] });
      pools.push(base.geometry.clone().scale(size * 4, 1, size * 4).translate(x + dx, 0.05, z + dz));
    }
    caps.push(s.geometry());
  });
  base.geometry = mergeGeometries(pools);
  const glow = litPane(mergeGeometries(caps), "#8ff0d0", "#b0a890");
  glow.raycast = () => {};
  scene.add(glow, base);
}

// cluster.js がまとめ直せる大きさ（半径 WIDEST_METERS 以下）に収める
const PATCH_METERS = 9;

/**
 * シダ、小さいきのこ、花。当たり判定のない物は、近い物どうしでまとめて、描く回数を増やさない。
 * 森全体を1つにすると、画面の外の分も、遠くの分も、いつも細かい形のまま描くことになる。
 */
function greenery(scene) {
  /** @type {Map<string, Sculpture>} */
  const patches = new Map();
  undergrowth.forEach(({ kind, x, z, r, turn }, i) => {
    const key = `${Math.floor(x / PATCH_METERS)},${Math.floor(z / PATCH_METERS)}`;
    if (!patches.has(key)) patches.set(key, new Sculpture());
    const s = /** @type {Sculpture} */ (patches.get(key));
    if (kind === "fern") {
      for (let k = 0; k < 6; k++) {
        const a = turn + k * 1.047;
        for (const [reach, y, tilt, long] of [[0.26, 0.26, 0.55, 0.3], [0.66, 0.29, -0.35, 0.26]]) {
          s.add(leafShape, k % 2 ? "#6fae5c" : "#83bd66", [x + Math.cos(a) * reach * r * 1.7, y * r * 1.7, z + Math.sin(a) * reach * r * 1.7],
            { scale: [long * r * 1.7, 0.035, 0.11 * r * 1.7], rotate: [0, -a, tilt] });
        }
      }
    } else if (kind === "sprout") {
      const color = ["#ee7565", "#f5b84f", "#fff6e4", "#e890b4"][i % 4];
      mushroom(s, color, [x, z], r * 0.55, turn, 7);
      mushroom(s, color, [x + r * 0.75, z + r * 0.3], r * 0.34, turn + 1, 6);
    } else {
      const color = ["#ffffff", "#ff9fb5", "#ffe06b", "#b9a2e6"][i % 4];
      for (let k = 0; k < 3; k++) {
        const [fx, fz] = [x + Math.cos(turn + k * 2.1) * r * 0.8, z + Math.sin(turn + k * 2.1) * r * 0.8];
        const y = 0.2 + k * 0.05;
        s.add(rod(0.012, 0.012, y, 4), "#6fae5c", [fx, y / 2, fz]);
        for (let p = 0; p < 5; p++) {
          s.add(petal, color, [fx + Math.cos(p * 1.257) * 0.07, y, fz + Math.sin(p * 1.257) * 0.07], { scale: [0.06, 0.03, 0.06] });
        }
        s.add(petal, "#ffc53d", [fx, y + 0.025, fz], { scale: [0.04, 0.03, 0.04] });
      }
    }
  });
  for (const s of patches.values()) place(s.geometry(), scene, { ink: "#5f8552" }).castShadow = false;
}

/** 囲いの外に並ぶ大木。通路のところは空ける。 */
function outerTrunks(area, scene) {
  const trunks = ring();
  const count = Math.round((26 * area.half) / HALF_SIZE);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.07;
    const reach = area.half + 3 + (i % 3) * 1.6;
    const [x, z] = [Math.cos(a) * reach, Math.sin(a) * reach];
    if (area.toRiver?.({ x, z }) < 4 || area.passages.some((line) => distanceToLine({ x, z }, line) < 10)) continue;
    const girth = 0.75 + (i % 4) * 0.18;
    const s = trunks.at(x, z);
    s.add(rod(girth * 0.75, girth * 1.25, 9, 7), i % 2 ? "#a07a5c" : "#8f7560", [x, 4.5, z]);
    // 遠くにしか見えないので、葉はまとまり1つと両脇だけ
    for (const [dx, dz, k] of [[0, 0, 1], [2.2, 1, 0.7], [-2, -1.2, 0.7]]) {
      s.add(puff, i % 2 ? "#7fb07a" : "#8cbc82", [x + dx, 9.5 + (i % 3) - (1 - k) * 2, z + dz], { scale: [3.4 * k, 2.4 * k, 3.4 * k] });
    }
  }
  trunks.settle(scene, "#56735f");
}

/**
 * 森の奥の像。丸くて眠そうな、この町だけのスフィンクス。正面は+Z。
 * 体の外形は area.ts の四角の当たり判定に収める。
 */
function sphinxStatue() {
  const s = new Sculpture();
  const [stone, pale, shade, cloth] = ["#e6cc94", "#f3e0b0", "#c9a970", "#d8b377"];
  s.add(box(5.2, 0.5, 6.6, 0.18), "#c9c4b0", [0, 0.25, 0]);
  s.add(ball, stone, [0, 1.75, -0.8], { scale: [1.9, 1.55, 2.3] });
  for (const side of [-1, 1]) {
    s.add(ball, stone, [side * 1.55, 1.3, -1.7], { scale: [0.95, 1.05, 1.15] });
    s.add(ball, pale, [side * 1.65, 0.75, -0.75], { scale: [0.6, 0.35, 0.85] });
    s.add(ball, stone, [side * 1.05, 0.95, 1.7], { scale: [0.66, 0.55, 1.45] });
    s.add(ball, pale, [side * 1.05, 0.88, 2.82], { scale: [0.62, 0.45, 0.48] });
    for (const toe of [-0.22, 0.22]) s.add(ball, shade, [side * 1.05 + toe, 0.86, 3.27], { scale: [0.035, 0.26, 0.04] });
    // 頭の後ろに垂れる、丸い布の耳あて
    s.add(ball, cloth, [side * 1.55, 3.5, 0.45], { scale: [0.7, 1.35, 0.55], rotate: [0, 0, side * 0.22] });
    s.add(ball, stone, [side * 1.15, 6, 0.85], { scale: [0.5, 0.55, 0.3] });
    s.add(ball, "#f0b7a0", [side * 1.15, 6, 1.09], { scale: [0.28, 0.32, 0.12] });
  }
  s.add(ball, stone, [0, 2.5, 0.8], { scale: [1.35, 1.5, 1.05] });
  s.add(ball, cloth, [0, 4.55, 0.55], { scale: [1.95, 1.75, 1.45] });
  s.add(ball, pale, [0, 4.35, 1.2], { scale: [1.6, 1.42, 1.2] });
  for (const side of [-1, 1]) {
    // 閉じた目は、弓なりの線で描く
    s.add(new THREE.TorusGeometry(0.27, 0.055, 6, 14, Math.PI), "#7a5a3c", [side * 0.6, 4.45, 2.32], { rotate: [-0.08, side * 0.33, 0] });
    s.add(ball, "#f2a58f", [side * 0.98, 4.0, 2.05], { scale: [0.3, 0.18, 0.14], rotate: [0, side * 0.6, 0] });
    // 横じまの布にして、まるい動物ではなく像の頭巾に見せる
    for (const [y, x] of [[2.75, 1.72], [3.35, 1.6], [3.95, 1.45]]) {
      s.add(ball, "#7fb3b0", [side * x, y, 0.5], { scale: [0.66, 0.13, 0.62], rotate: [0, 0, side * 0.22] });
    }
  }
  s.add(new THREE.TorusGeometry(0.19, 0.045, 6, 12, Math.PI), "#7a5a3c", [0, 3.98, 2.42], { rotate: [Math.PI, 0, 0] });
  s.add(new THREE.TorusGeometry(1.62, 0.16, 8, 28, Math.PI), "#7fb3b0", [0, 4.5, 1.2], { scale: [1, 0.95, 1] });
  s.add(ball, shade, [0, 4.14, 2.41], { scale: [0.14, 0.1, 0.1] });
  for (let i = 0; i <= 5; i++) s.add(ball, stone, [1.2 + Math.sin(i * 0.6) * 0.85, 0.72 + i * 0.03, -2.7 + i * 0.22 - (i > 3 ? 0.1 : 0)], { scale: [0.3, 0.26, 0.3] });
  // 長い間ここにいるので、こけと花が乗っている
  for (const [x, y, z, k] of [[-0.9, 3.1, -1.2, 0.7], [0.8, 3.0, -0.4, 0.45], [-2.1, 0.55, 2.4, 0.5], [2.2, 0.55, -2.6, 0.55], [0.4, 6.22, 0.6, 0.6]]) {
    s.add(ball, MOSS, [x, y, z], { scale: [k, k * 0.35, k] });
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * Math.PI - Math.PI;
    const [x, y, z] = [Math.cos(a) * 1.2, 5.75 - Math.sin(a) * 0.42, 1.45 - Math.sin(a) * 0.4];
    s.add(ball, ["#ff9fb5", "#ffffff", "#ffe06b"][i % 3], [x, y, z], { scale: [0.21, 0.21, 0.16] });
  }
  return s.geometry();
}

/** ラーメン屋。正面は+Z。 */
function ramenShop() {
  const s = new Sculpture();
  const [wall, red] = ["#fff0cf", "#e0503f"];
  // 壁の前面とカウンターの間は、料理番が立てる分だけ空ける
  s.add(box(4.4, 2.3, 1.9), wall, [0, 1.15, -0.85]);
  for (const x of [-2.15, 2.15]) s.add(box(0.2, 2.3, 0.2), DARK_WOOD, [x, 1.15, 1.35]);
  // 厚みのある三角の屋根。薄い板だと裏の輪郭線が透けて黒ずむ
  const gable = new THREE.Shape([[-2.2, 0], [2.2, 0], [0.35, 1.25], [-0.35, 1.25]].map(([z, y]) => new THREE.Vector2(z, y)));
  s.add(new THREE.ExtrudeGeometry(gable, { depth: 5, bevelEnabled: false }), red, [-2.5, 2.3, -0.1], { rotate: [0, Math.PI / 2, 0] });
  s.add(rod(0.16, 0.16, 5.15, 10), "#b93c31", [0, 3.55, -0.1], { rotate: [0, 0, Math.PI / 2] });
  s.add(box(3.6, 0.9, 0.5), WOOD, [0, 0.45, 1.05]);
  s.add(box(3.9, 0.12, 0.8), "#d9a56c", [0, 0.96, 1.15]);
  for (const x of [-1.2, 0, 1.2]) {
    s.add(rod(0.26, 0.2, 0.18, 14), "#ffffff", [x, 1.11, 1.25]);
    s.add(rod(0.22, 0.22, 0.04, 14), "#f2c46a", [x, 1.2, 1.25]);
    s.add(ball, "#ffffff", [x + 0.08, 1.23, 1.22], { scale: [0.07, 0.03, 0.07] });
    s.add(ball, "#f07f86", [x - 0.08, 1.23, 1.28], { scale: [0.06, 0.03, 0.06] });
    s.add(rod(0.22, 0.22, 0.1, 14), red, [x, 0.55, 1.75]);
    s.add(rod(0.07, 0.11, 0.5, 8), DARK_WOOD, [x, 0.27, 1.75]);
  }
  s.add(rod(0.05, 0.05, 4.4, 8), DARK_WOOD, [0, 2.3, 1.45], { rotate: [0, 0, Math.PI / 2] });
  // のれんは、カウンターの中の料理番の帽子まで見える丈にする
  for (let i = 0; i < 5; i++) s.add(box(0.74, 0.4, 0.06, 0.02), "#d84a3b", [(i - 2) * 0.8, 2.08, 1.48]);
  for (const x of [-2.4, 2.4]) {
    s.add(ball, "#f0604d", [x, 1.75, 1.55], { scale: [0.3, 0.42, 0.3] });
    for (const y of [1.34, 2.16]) s.add(rod(0.16, 0.16, 0.1, 12), "#4a3a30", [x, y, 1.55]);
  }
  return s.geometry();
}

/** のれんと看板の文字は、裏返って見えないよう表だけに貼る。 */
function addSigns(mesh) {
  /** @type {(text: string, width: number, height: number, position: [number, number, number], options?: object) => void} */
  const label = (text, width, height, position, options) => {
    const map = signTexture(text, options);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map }));
    sign.position.set(...position);
    mesh.add(sign);
  };
  const board = new Sculpture().add(box(2.9, 0.86, 0.2), DARK_WOOD, [0, 0, 0]).geometry();
  place(board, mesh, { y: 3, z: 2.02 });
  label("ラーメン", 2.7, 0.7, [0, 3, 2.13], { width: 340 });
  ["ら", "ー", "め", "ん"].forEach((letter, i) => {
    label(letter, 0.4, 0.34, [(i - 1.5) * 0.8, 2.08, 1.52], { color: "#ffffff", background: "#d84a3b", width: 96 });
  });
}

/** かくれている子の体。帽子だけを変える。 */
function hider({ face }, body, hat) {
  const group = new THREE.Group();
  const s = new Sculpture();
  s.add(ball, body, [0, 0.34, 0], { scale: [0.32, 0.36, 0.3] });
  for (const side of [-1, 1]) {
    s.add(ball, body, [side * 0.13, 0.05, 0.08], { scale: [0.11, 0.07, 0.13] });
    s.add(ball, body, [side * 0.31, 0.3, 0.06], { scale: [0.07, 0.11, 0.07], rotate: [0, 0, side * 0.6] });
    s.add(ball, EYE, [side * 0.11, 0.43, 0.28], { scale: [0.042, 0.055, 0.03] });
    s.add(ball, "#ff9fae", [side * 0.19, 0.34, 0.25], { scale: [0.062, 0.036, 0.03] });
  }
  s.add(ball, "#b5655a", [0, 0.34, 0.3], { scale: [0.035, 0.025, 0.02] });
  hat(s);
  const mesh = place(s.geometry(), group, { size: 1.2 });
  mesh.rotation.y = face;
  return group;
}

const HATS = {
  "forest-acorn": ["#f4d3a1", (s) => {
    s.add(lathe([[0.36, 0.56], [0.33, 0.7], [0.2, 0.82], [0, 0.85]], 18), "#a9744a");
    s.add(rod(0.025, 0.035, 0.16, 6), DARK_WOOD, [0, 0.9, 0], { rotate: [0, 0, -0.4] });
  }],
  "forest-leaf": ["#d9efae", (s) => {
    s.add(ball, "#5fa852", [0.04, 0.72, 0], { scale: [0.42, 0.06, 0.28], rotate: [0, 0, 0.18] });
    s.add(rod(0.018, 0.018, 0.2, 5), "#4c8a42", [-0.32, 0.72, 0], { rotate: [0, 0, 1.2] });
  }],
  "forest-kinoko": ["#fff1d6", (s) => mushroom(s, "#ee6f5c", [0, 0], 0.32)],
  "forest-bud": ["#ffe0e8", (s) => {
    for (let i = 0; i < 6; i++) {
      s.add(ball, i % 2 ? "#ff8fab" : "#ffb3c6", [Math.cos(i * 1.047) * 0.14, 0.73, Math.sin(i * 1.047) * 0.14], { scale: [0.12, 0.2, 0.12] });
    }
    s.add(ball, "#ffd65c", [0, 0.8, 0], { scale: [0.09, 0.09, 0.09] });
  }],
  "forest-moss": ["#e4ecd0", (s) => {
    for (const [x, y, k] of [[0, 0.68, 0.24], [-0.17, 0.63, 0.15], [0.18, 0.64, 0.16]]) s.add(ball, MOSS, [x, y, 0], { scale: [k, k * 0.75, k] });
    s.add(rod(0.015, 0.015, 0.24, 5), "#4c8a42", [0, 0.92, 0]);
    for (const side of [-1, 1]) s.add(ball, "#6fbf57", [side * 0.08, 1.05, 0], { scale: [0.1, 0.035, 0.06], rotate: [0, 0, side * 0.45] });
  }],
};

export const markers = Object.fromEntries(Object.entries(HATS).map(([kind, [body, hat]]) => [kind, (target) => hider(target, body, hat)]));

export const build = inSteps(function* (area, scene) {
  layGround(area, scene);
  yield;
  paths(area, { trail: "#e6d9a4", parking: "#e2c999", edge: "#b08a5e", road: "#f3dfb4" }, scene);
  yield;
  growGrass(area, scene, undefined, { reach: area.half + 3 });
  yield;
  farWoods(area, scene);
  yield;
  outerTrunks(area, scene);
  yield;
  greenery(scene);
  yield;
  glowingSprouts(area, scene);
  yield;
  // 道のそばと木立の間に、まばらに飛ばす
  const fly = fireflies(Array.from({ length: 36 }, (_, i) => {
    const a = i * 2.39996;
    const r = (area.half - 6) * Math.sqrt((i + 0.5) / 36);
    return [Math.cos(a) * r, 0.7 + (i % 5) * 0.35, Math.sin(a) * r];
  }));
  scene.add(fly.points);
  scene.userData.tick = fly.drift;
  scene.userData.night = fly.night;

  const builders = { sphinx: sphinxStatue, ramen: ramenShop, mushhouse: mushHouse, bigshroom: bigShroom, boulder };
  const build = (mark) => {
    const at = { x: mark.x, z: mark.z, turn: mark.face ?? 0 };
    if (mark.kind === "bigtree") {
      const [trunk, top] = bigTree(mark.type).map((shape) => place(shape, scene, { ...at, size: mark.r / 1.4 }));
      // 大木の葉の影が重なると、道まで暗くなる
      top.castShadow = false;
      return [trunk, top];
    }
    const mesh = place(builders[mark.kind](mark), scene, at);
    if (mark.kind === "ramen") {
      addSigns(mesh);
      ramenLights(mesh, scene, mark);
    }
    if (mark.kind === "mushhouse") houseLights(mesh, scene, mark);
    return [mesh];
  };
  const tall = [...buildDeep(scene)];
  buildSigns(area.signs, scene);
  for (const mark of area.landmarks) {
    tall.push(...build(mark));
    yield;
  }
  const shapes = { wood: [], toadstool: [], mossrock: [mossRockGeometry()] };
  for (const i of [0, 1, 2]) {
    shapes.wood.push(woodGeometry(i));
    yield;
    shapes.toadstool.push(toadstoolGeometry(i));
    yield;
  }
  return [
    ...plantAll(area.plants, scene, {
      wood: { shapes: shapes.wood, leaf: "#8fc073" },
      toadstool: { shapes: shapes.toadstool, leaf: "#e8a07a", burst: ["#ee7565", "#f5b84f", "#c79bd6"] },
      mossrock: { shapes: shapes.mossrock },
    }),
    ...tall,
  ];
});
