// 水車の里の見た目。scene の原点はエリアの中心。
import * as THREE from "three";
import { distanceToLine, ROAD_WIDTH } from "../../layout.ts";
import { forest } from "../../props/backdrop.js";
import { flat, growGrass, paths, pondWater, puddle, ribbon } from "../../props/ground.js";
import { glowDisc, litPane } from "../../props/night.js";
import { plantAll } from "../../props/plants.js";
import { ball, bead, box, CREAM, DARK_WOOD, lathe, rod, WOOD } from "../../props/shapes.js";
import { house, houseLights } from "../../props/things.js";
import { place, Sculpture, signTexture, toon } from "../../style.js";
import { water as waterSurface } from "../../water-surface.js";
import { SEASONS } from "../../weather.ts";
import { buildFarm } from "./farm-view.js";
import { canal, fields, millPond, pierPath, wheel } from "./area.ts";

const STONE = "#d6d3cb";
const STRAW = "#e8c873";

// 木と茂みは数が多いので、共通の形より少ない三角形で作る。葉の色は、季節の塗り替え（props/weather.js）が読む色にする
const puff = new THREE.SphereGeometry(1, 8, 6);
const TREE_LEAF = ["#a9cd8d", "#9cc487"];
const BUSH_LEAF = "#aecb8e";

function tree(seed) {
  const s = new Sculpture();
  s.add(rod(0.16, 0.24, 1.5, 7), WOOD, [0, 0.75, 0]);
  const leaf = TREE_LEAF[seed];
  s.add(puff, leaf, [0, 2.1, 0], { scale: [0.9, 0.75, 0.9] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + seed;
    s.add(puff, leaf, [Math.cos(a) * 0.65, 1.85 + 0.2 * (i % 2), Math.sin(a) * 0.65], { scale: [0.5, 0.45, 0.5] });
  }
  s.add(puff, leaf, [0.1, 2.65, 0], { scale: [0.5, 0.4, 0.5] });
  return s.geometry();
}

function bush(seed) {
  const s = new Sculpture();
  s.add(puff, BUSH_LEAF, [0, 0.35, 0], { scale: [0.8, 0.7, 0.8] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + seed;
    s.add(puff, BUSH_LEAF, [Math.cos(a) * 0.62, 0.25, Math.sin(a) * 0.62], { scale: [0.4, 0.36, 0.4] });
  }
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + seed;
    s.add(bead, seed % 2 ? "#fff0a8" : "#ffffff", [Math.cos(a) * 0.7, 0.5 + (i % 3) * 0.14, Math.sin(a) * 0.7], { scale: [0.07, 0.07, 0.07] });
  }
  return s.geometry();
}

/** 水車小屋。戸は+Z側で、当たり判定の円（半径2.4）の中に壁を収める。 */
function mill({ color }) {
  const s = new Sculpture();
  s.add(box(3.5, 0.6, 3, 0.1), STONE, [0, 0.3, 0]);
  s.add(box(3.3, 1.9, 2.8, 0.08), "#fbf1da", [0, 1.55, 0]);
  const gable = new THREE.Shape([new THREE.Vector2(-1.65, 0), new THREE.Vector2(1.65, 0), new THREE.Vector2(0, 1.35)]);
  s.add(new THREE.ExtrudeGeometry(gable, { depth: 2.8, bevelEnabled: false }), "#fbf1da", [0, 2.5, -1.4]);
  for (const side of [-1, 1]) {
    s.add(box(2.35, 0.16, 3.25, 0.05), color, [side * 0.91, 3.2, 0], { rotate: [0, 0, -side * 0.685] });
    s.add(box(0.14, 1.9, 0.08, 0.02), DARK_WOOD, [side * 1.55, 1.55, 1.42]);
  }
  s.add(box(0.14, 0.14, 3.3, 0.04), DARK_WOOD, [0, 3.93, 0]);
  s.add(box(0.95, 1.5, 0.16, 0.08), DARK_WOOD, [0, 0.95, 1.43]);
  s.add(ball, "#ffd86b", [0.3, 0.95, 1.53], { scale: [0.06, 0.06, 0.06] });
  s.add(box(1.3, 0.12, 0.5, 0.04), STONE, [0, 0.06, 1.72]);
  s.add(rod(0.36, 0.36, 0.1, 16), WOOD, [0, 2.9, 1.42], { rotate: [Math.PI / 2, 0, 0] });
  s.add(rod(0.28, 0.28, 0.14, 16), "#a9dcec", [0, 2.9, 1.43], { rotate: [Math.PI / 2, 0, 0] });
  s.add(box(0.45, 0.9, 0.45, 0.06), STONE, [1.05, 3.55, -0.7]);
  return s.geometry();
}

const MILL_WINDOWS = [[-1.05, 1.55, 1.45], [1.05, 1.55, 1.45]];

/** 水車の輪。軸は Z。回すので、ほかの部品とは分けて1つの形にする。 */
function wheelShape() {
  const s = new Sculpture();
  const { radius } = wheel;
  for (const z of [-0.3, 0.3]) {
    s.add(new THREE.TorusGeometry(radius - 0.3, 0.09, 6, 28), DARK_WOOD, [0, 0, z]);
    for (let i = 0; i < 4; i++) s.add(box((radius - 0.3) * 2, 0.11, 0.08, 0.02), WOOD, [0, 0, z], { rotate: [0, 0, (i * Math.PI) / 4] });
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    s.add(box(0.5, 0.09, 0.78, 0.02), "#c99a6a", [Math.cos(a) * (radius - 0.24), Math.sin(a) * (radius - 0.24), 0], { rotate: [0, 0, a] });
  }
  s.add(rod(0.22, 0.22, 0.8, 12), DARK_WOOD, [0, 0, 0], { rotate: [Math.PI / 2, 0, 0] });
  return s.geometry();
}

const HUB_Y = 1.55;

/** 車軸と、それを支える脚。車軸は小屋の壁の中まで通す。 */
function axle() {
  const s = new Sculpture();
  s.add(rod(0.1, 0.1, 2.8, 8), DARK_WOOD, [0, HUB_Y, -0.8], { rotate: [Math.PI / 2, 0, 0] });
  for (const x of [-0.5, 0.5]) s.add(rod(0.08, 0.1, 1.75, 7), WOOD, [x * 0.55, HUB_Y / 2, 0.62], { rotate: [0, 0, x * 0.6] });
  return s.geometry();
}

function well() {
  const s = new Sculpture();
  s.add(lathe([[0.82, 0], [0.82, 0.62], [0.6, 0.66], [0.6, 0.3]], 20), STONE);
  s.add(new THREE.CircleGeometry(0.6, 20).rotateX(-Math.PI / 2), "#8fd0e2", [0, 0.45, 0]);
  for (const x of [-0.7, 0.7]) s.add(rod(0.06, 0.07, 1.6, 8), DARK_WOOD, [x, 1.2, 0]);
  s.add(new THREE.ConeGeometry(1.1, 0.6, 4), "#e99a5c", [0, 2.25, 0], { rotate: [0, Math.PI / 4, 0] });
  s.add(rod(0.14, 0.11, 0.24, 10), WOOD, [0.2, 1.05, 0]);
  return s.geometry();
}

/** 粉ぶくろを積んだ荷車。 */
function cart() {
  const s = new Sculpture();
  s.add(box(1.2, 0.14, 0.8, 0.03), WOOD, [0, 0.42, 0]);
  for (const z of [-0.45, 0.45]) {
    s.add(rod(0.32, 0.32, 0.09, 16), DARK_WOOD, [-0.2, 0.32, z], { rotate: [Math.PI / 2, 0, 0] });
    s.add(box(0.8, 0.06, 0.06, 0.02), DARK_WOOD, [0.85, 0.5, z * 0.7], { rotate: [0, 0, 0.12] });
  }
  for (const [x, y, z] of [[-0.28, 0.72, -0.14], [0.22, 0.72, 0.12], [-0.02, 1.08, 0]]) {
    s.add(puff, CREAM, [x, y, z], { scale: [0.3, 0.24, 0.26] });
    s.add(rod(0.04, 0.07, 0.1, 7), "#d9c39a", [x, y + 0.26, z]);
  }
  return s.geometry();
}

function bench() {
  const s = new Sculpture();
  s.add(box(1.4, 0.1, 0.45, 0.03), WOOD, [0, 0.44, 0]);
  s.add(box(1.4, 0.36, 0.08, 0.03), WOOD, [0, 0.76, -0.22]);
  for (const x of [-0.55, 0.55]) s.add(box(0.1, 0.42, 0.4, 0.02), DARK_WOOD, [x, 0.21, 0]);
  return s.geometry();
}

function scarecrow() {
  const s = new Sculpture();
  s.add(rod(0.05, 0.07, 1.4, 7), DARK_WOOD, [0, 0.7, 0]);
  s.add(rod(0.04, 0.04, 1.1, 6), DARK_WOOD, [0, 1.05, 0], { rotate: [0, 0, Math.PI / 2] });
  s.add(box(0.5, 0.55, 0.28, 0.1), "#8fb6da", [0, 0.95, 0]);
  s.add(puff, "#f8e3b8", [0, 1.45, 0], { scale: [0.22, 0.22, 0.2] });
  for (const x of [-0.07, 0.07]) s.add(bead, "#4b3426", [x, 1.48, 0.2], { scale: [0.025, 0.035, 0.025] });
  s.add(rod(0.42, 0.42, 0.04, 14), STRAW, [0, 1.62, 0]);
  s.add(new THREE.ConeGeometry(0.24, 0.26, 12), STRAW, [0, 1.76, 0]);
  return s.geometry();
}

function signpost() {
  const s = new Sculpture();
  s.add(rod(0.08, 0.1, 1.4, 8), DARK_WOOD, [0, 0.7, 0]);
  s.add(box(1.5, 0.48, 0.08, 0.03), WOOD, [0, 1.42, 0]);
  return s.geometry();
}

function lanternPost() {
  const s = new Sculpture();
  s.add(rod(0.06, 0.09, 1.4, 8), DARK_WOOD, [0, 0.7, 0]);
  s.add(box(0.42, 0.1, 0.42, 0.03), WOOD, [0, 1.8, 0]);
  s.add(box(0.26, 0.28, 0.26, 0.03), CREAM, [0, 1.6, 0]);
  return s.geometry();
}

function lettering(mesh, text) {
  const map = signTexture(text, { width: 420 });
  // 裏から見ても文字が反転しないよう、両面に貼る
  for (const turn of [0, Math.PI]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.38), new THREE.MeshBasicMaterial({ map }));
    face.position.set(0, 1.42, turn ? -0.046 : 0.046);
    face.rotation.y = turn;
    mesh.add(face);
  }
}

/** 水路と道の橋。歩く所は地面と同じ高さにして、欄干だけを立てる。 */
function bridges(area, scene) {
  const s = new Sculpture();
  for (let z = -1.45; z <= 1.46; z += 0.29) s.add(box(2, 0.08, 0.26, 0.02), "#c99a6a", [canal.footbridge, 0.05, canal.z + z]);
  for (const x of [-1.1, 1.1]) {
    for (const z of [-1.4, 0, 1.4]) s.add(rod(0.07, 0.08, 0.8, 7), DARK_WOOD, [canal.footbridge + x, 0.4, canal.z + z]);
    s.add(box(0.1, 0.1, 3, 0.03), "#d9675c", [canal.footbridge + x, 0.82, canal.z]);
  }
  const { x } = area.roads.flatMap(({ points }) => points)
    .filter((p) => Math.abs(p.x - canal.roadBridge) < 4)
    .reduce((best, p) => (Math.abs(p.z - canal.z) < Math.abs(best.z - canal.z) ? p : best));
  for (const side of [-1, 1]) {
    const edge = x + side * (ROAD_WIDTH / 2 + 0.45);
    s.add(box(0.36, 0.5, 3, 0.08), STONE, [edge, 0.25, canal.z]);
    for (const z of [-1.5, 1.5]) {
      s.add(box(0.5, 0.8, 0.45, 0.1), STONE, [edge, 0.4, canal.z + z]);
      s.add(puff, "#c8c5bd", [edge, 0.88, canal.z + z], { scale: [0.2, 0.16, 0.2] });
    }
  }
  // 池から水路へ出る所の水門
  for (const z of [-1.15, 1.15]) s.add(box(0.2, 1.3, 0.2, 0.04), DARK_WOOD, [canal.from + 0.4, 0.65, canal.z + z]);
  s.add(box(0.14, 0.16, 2.6, 0.04), WOOD, [canal.from + 0.4, 1.3, canal.z]);
  s.add(box(0.1, 0.5, 1.9, 0.02), "#c99a6a", [canal.from + 0.4, 0.55, canal.z]);
  return place(s.geometry(), scene);
}

/** 同じ形を、並べた場所へまとめて置く。spots は { x, z, turn, size, y }。 */
function scatterInstances(geometry, spots, scene, material = toon({ vertexColors: true })) {
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
  const pose = new THREE.Object3D();
  spots.forEach(({ x, z, turn = 0, size = 1, y = 0 }, i) => {
    pose.position.set(x, y, z);
    pose.rotation.y = turn;
    pose.scale.setScalar(size);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
  });
  // 既定では1個分の大きさで画面の外と判断され、まとめて消える
  mesh.computeBoundingSphere();
  scene.add(mesh);
  return mesh;
}

function hedgerow(plants, scene) {
  const s = new Sculpture();
  const leaf = new THREE.SphereGeometry(1, 7, 5);
  s.add(leaf, BUSH_LEAF, [0, 0.35, 0], { scale: [0.85, 0.75, 0.85] });
  for (const [x, z] of [[0.6, 0.2], [-0.5, 0.45], [-0.15, -0.65]]) s.add(leaf, "#a3c384", [x, 0.25, z], { scale: [0.5, 0.45, 0.5] });
  s.add(leaf, "#b8d298", [0.1, 0.9, 0], { scale: [0.45, 0.35, 0.45] });
  const geometry = s.geometry();
  // 映らない区画は描かないように、4つに分ける
  for (const [west, north] of [[true, true], [true, false], [false, true], [false, false]]) {
    const group = plants.filter(({ x, z }) => (x < 0) === west && (z < 0) === north);
    scatterInstances(geometry, group.map(({ x, z, r, turn }) => ({ x, z, turn, size: r })), scene);
  }
}

/** 水辺と広場の花の株の場所。道と橋の上には置かない。 */
function bloomSpots(area) {
  const banks = Array.from({ length: 200 }, (_, i) => ({
    x: canal.from + 1 + ((i * 0.618) % 1) * (canal.to + 2), z: canal.z + (i % 2 ? 1 : -1) * (1.35 + ((i * 7) % 5) * 0.2),
  }));
  const shore = Array.from({ length: 90 }, (_, i) => {
    const a = i * 2.39996;
    const k = 1.15 + ((i * 3) % 4) * 0.1;
    return { x: millPond.x + Math.cos(a) * millPond.rx * k, z: millPond.z + Math.sin(a) * millPond.rz * k };
  });
  // 南の入口から水車までの間の、花畑
  const meadows = [[-4.5, 8.5, 2.2, 60], [9.5, 8, 2, 50], [7, -6.3, 2, 60], [-8.5, -15, 2.5, 50], [22, 7, 2.6, 50]].flatMap(([x, z, r, count]) =>
    Array.from({ length: count }, (_, i) => {
      const a = i * 2.39996;
      const reach = r * Math.sqrt((i + 0.5) / count);
      return { x: x + Math.cos(a) * reach, z: z + Math.sin(a) * reach };
    }));
  return [...banks, ...shore, ...meadows]
    .filter((p) => area.distanceToRoad(p) > ROAD_WIDTH / 2 + 0.6 && Math.abs(p.x - canal.footbridge) > 1.4)
    .map((p, i) => ({ ...p, turn: i * 2.4, size: 0.85 + (i % 4) * 0.14 }));
}

// 花の色は季節で替える。冬は雪の下になるので出さない
const BLOOMS = { spring: ["#f7a9c4", "#fffaf0"], summer: ["#ffd94f", "#8fc3e6"], autumn: ["#e98ab8", "#f6a35c"], winter: null };

function flowers(area, scene) {
  const s = new Sculpture();
  s.add(rod(0.016, 0.016, 0.26, 3), "#6f9a52", [0, 0.13, 0]);
  s.add(new THREE.OctahedronGeometry(1), "#ffffff", [0, 0.31, 0], { scale: [0.2, 0.09, 0.2] });
  const spots = bloomSpots(area);
  const meshes = [0, 1].map((k) => scatterInstances(s.geometry(), spots.filter((_, i) => i % 2 === k), scene));
  return (season) => meshes.forEach((mesh, k) => {
    mesh.visible = Boolean(BLOOMS[season]);
    if (BLOOMS[season]) mesh.material.color.set(BLOOMS[season][k]);
  });
}

const CROPS = { spring: "#a5cf6a", summer: "#6fae55", autumn: "#ee9440", winter: null };

/** 野菜の畑。うねは地面に敷き、実りは季節の色にする。 */
function crops(scene) {
  const rows = fields.flatMap(({ x, z, r }) => [-0.6, 0, 0.6].map((k) => ({ x, z: z + k * r, half: r * 0.8 })));
  for (const { x, z, r } of fields) flat(puddle({ x, z, rx: r * 1.1, rz: r * 0.95 }, 0.05, x), "#c9a27a", 0.009, scene);
  for (const { x, z, half } of rows) {
    flat(new THREE.PlaneGeometry(half * 2, 0.45).rotateX(-Math.PI / 2).translate(x, 0, z), "#b58a62", 0.013, scene);
  }
  const s = new Sculpture();
  s.add(new THREE.OctahedronGeometry(1), "#ffffff", [0, 0.14, 0], { scale: [0.2, 0.17, 0.2] });
  s.add(new THREE.ConeGeometry(0.06, 0.18, 4), "#8fbf66", [0, 0.34, 0]);
  const mesh = scatterInstances(s.geometry(), rows.flatMap(({ x, z, half }) =>
    Array.from({ length: 5 }, (_, i) => ({ x: x + (i - 2) * half * 0.42, z, turn: i }))), scene);
  return (season) => {
    mesh.visible = Boolean(CROPS[season]);
    if (CROPS[season]) mesh.material.color.set(CROPS[season]);
  };
}

/** 季節の置き物。どれも小さく、通れる飾りにする。 */
const DECOR = {
  spring(s) {
    s.add(rod(0.03, 0.04, 1.9, 6), WOOD, [0, 0.95, 0]);
    ["#f7a9c4", "#fffaf0", "#8fc3e6"].forEach((color, i) =>
      s.add(box(0.5, 0.2, 0.04, 0.02), color, [0.27, 1.8 - i * 0.27, 0]));
  },
  summer(s) {
    s.add(rod(0.3, 0.26, 0.36, 12), WOOD, [0, 0.18, 0]);
    s.add(rod(0.26, 0.26, 0.03, 12), "#9fd8e6", [0, 0.37, 0]);
    s.add(puff, "#6f9b4c", [-0.08, 0.43, 0.04], { scale: [0.14, 0.12, 0.14] });
    s.add(puff, "#f28b82", [0.11, 0.42, -0.06], { scale: [0.1, 0.09, 0.1] });
  },
  autumn(s) {
    for (const [x, z] of [[-0.2, 0], [0.2, 0.05], [0, -0.18]]) {
      s.add(new THREE.ConeGeometry(0.17, 0.75, 7), STRAW, [x, 0.38, z], { rotate: [z * 0.8, 0, -x * 0.8] });
    }
    s.add(rod(0.14, 0.14, 0.09, 10), "#c9785a", [0, 0.42, 0]);
  },
  winter(s) {
    s.add(puff, "#f8fbff", [0, 0.27, 0], { scale: [0.32, 0.29, 0.32] });
    s.add(puff, "#f8fbff", [0, 0.68, 0], { scale: [0.21, 0.21, 0.21] });
    s.add(rod(0.22, 0.22, 0.07, 12), "#5d8f86", [0, 0.53, 0]);
    for (const x of [-0.07, 0.07]) s.add(bead, "#4a3b30", [x, 0.72, 0.19], { scale: [0.028, 0.028, 0.028] });
  },
};
const DECOR_SPOTS = [[-4.5, 17.5], [6.5, 17.5], [-6.5, 4.2], [9, 4.3], [11.8, -5], [22.5, 17]];

/** 夜に水路の上を舞う、ほたる。冬はいない。 */
function fireflies(scene) {
  const material = new THREE.MeshBasicMaterial({ color: "#f4ff9a" });
  material.userData.glow = true;
  const home = Array.from({ length: 24 }, (_, i) => ({
    x: i < 8 ? millPond.x + Math.cos(i * 2.4) * 4 : canal.from + 1 + ((i * 0.618) % 1) * (canal.to - 1),
    z: i < 8 ? millPond.z + Math.sin(i * 2.4) * 3 : canal.z + Math.sin(i * 1.7) * 2,
    y: 0.6 + (i % 5) * 0.22,
  }));
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.05), material, home.length);
  const pose = new THREE.Object3D();
  const drift = (t) => {
    home.forEach(({ x, y, z }, i) => {
      pose.position.set(x + Math.sin(t * 0.5 + i) * 0.7, y + Math.sin(t * 1.3 + i * 2) * 0.2, z + Math.cos(t * 0.4 + i * 3) * 0.6);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  drift(0);
  mesh.computeBoundingSphere();
  mesh.visible = false;
  scene.add(mesh);
  return { mesh, drift };
}

function layWater(scene) {
  const course = Array.from({ length: 40 }, (_, i) => ({ x: canal.from - 0.6 + ((canal.to - canal.from + 0.6) * i) / 39, z: canal.z }));
  // 遠くからも水路が分かるように、縁を地面に敷いておく
  flat(ribbon(course, canal.half + 0.3, 0.08), "#8fb0a2", 0.0105, scene, 0);
  waterSurface(ribbon(course, canal.half, 0.06), "#9fd8e6", 0.024, scene);
  pondWater(millPond, scene);
}

export function build(area, scene) {
  flat(puddle({ x: 0, z: 8, rx: 14, rz: 10 }, 0.08), "#dbe6ab", 0.003, scene);
  flat(puddle({ x: -2, z: -4, rx: 7, rz: 6 }, 0.08, 2), "#e2d8b4", 0.006, scene);
  paths(area, { trail: "#e4e3b4", parking: "#e4d0a6", edge: "#c9a679", road: "#efdcb8" }, scene);
  // 水路は、道より下に敷く所と上に敷く所があるので、道の橋の所は道を上に重ね直す
  layWater(scene);
  for (const { points } of area.roads) {
    const deck = points.filter((p) => Math.abs(p.z - canal.z) < canal.half + 0.9 && Math.abs(p.x - canal.roadBridge) < 4);
    if (deck.length > 1) flat(ribbon(deck, ROAD_WIDTH / 2, 0.08), "#e6d3ae", 0.03, scene, 0.5);
  }
  flat(ribbon(pierPath, 1.1, 0.14), "#e9d6ac", 0.011, scene, 0.6);
  const clearOfWater = (p) => Math.abs(p.z - canal.z) > canal.half + 0.4 || p.x < canal.from;
  const inPond = (p) => Math.hypot((p.x - millPond.x) / (millPond.rx + 0.5), (p.z - millPond.z) / (millPond.rz + 0.5)) < 1;
  growGrass(area, scene, (p) => clearOfWater(p) && !inPond(p) && distanceToLine(p, pierPath) > 1.4, { reach: area.half, tufts: 500, daisies: 90 });
  // 東の外は川が通るので、森を置かない
  forest(area, scene, ({ x }) => x < area.half - 3);

  const builders = { mill, well, cart, bench, scarecrow, sign: signpost };
  const marks = area.landmarks.filter(({ kind }) => kind !== "lantern").map((mark) => {
    const at = { x: mark.x, z: mark.z, turn: mark.face };
    if (mark.kind === "house") {
      const mesh = place(house(mark), scene, at);
      const lights = houseLights();
      lights.raycast = () => {};
      mesh.add(lights);
      return mesh;
    }
    const mesh = place(builders[mark.kind](mark), scene, at);
    if (mark.kind === "sign") lettering(mesh, mark.text);
    if (mark.kind === "mill") {
      for (const [x, y, z] of MILL_WINDOWS) {
        const pane = litPane(new THREE.CircleGeometry(0.26, 16).translate(x, y, z - 0.03));
        pane.raycast = () => {};
        mesh.add(pane);
      }
    }
    return mesh;
  });

  const lanterns = area.landmarks.filter(({ kind }) => kind === "lantern").map(({ x, z }) => {
    const mesh = place(lanternPost(), scene, { x, z });
    const lamp = litPane(new THREE.BoxGeometry(0.28, 0.3, 0.28).translate(0, 1.6, 0), "#ffcf6e", "#f6e7b8");
    lamp.raycast = () => {};
    mesh.add(lamp);
    const pool = glowDisc(1.7, 1.7, "#5c4420");
    pool.position.set(x, 0.06, z);
    scene.add(pool);
    return mesh;
  });

  const spin = place(wheelShape(), scene, { x: wheel.x, y: HUB_Y, z: wheel.z });
  const frame = place(axle(), scene, { x: wheel.x, z: wheel.z });
  const splash = scatterInstances(new Sculpture().add(bead, "#f2fbff", [0, 0, 0], { scale: [0.11, 0.08, 0.11] }).geometry(),
    Array.from({ length: 10 }, (_, i) => ({ x: wheel.x - 1.3 + i * 0.13, z: wheel.z + (i % 2 ? 0.45 : -0.45), y: 0.08, size: 0.7 + (i % 3) * 0.25 })), scene);
  const fly = fireflies(scene);
  scene.userData.tick = (t) => {
    spin.rotation.z = t * 0.55;
    splash.position.y = Math.abs(Math.sin(t * 3)) * 0.07;
    fly.drift(t);
  };

  const decor = SEASONS.flatMap((season) => {
    const s = new Sculpture();
    DECOR[season](s);
    const geometry = s.geometry();
    return DECOR_SPOTS.map(([x, z]) => Object.assign(place(geometry, scene, { x, z }), { userData: { season } }));
  });
  const bloom = flowers(area, scene);
  const harvest = crops(scene);
  const farm = buildFarm(scene, scatterInstances);
  let season = "spring";
  let dark = false;
  const showFlies = () => (fly.mesh.visible = dark && season !== "winter");
  scene.userData.season = (next) => {
    season = next;
    for (const mesh of decor) mesh.visible = mesh.userData.season === season;
    bloom(season);
    harvest(season);
    farm.season(season);
    showFlies();
  };
  scene.userData.night = (amount) => {
    dark = amount >= 0.5;
    showFlies();
  };
  scene.userData.season(season);
  hedgerow(area.plants.filter(({ fence }) => fence), scene);

  return [
    ...plantAll(area.plants.filter(({ fence }) => !fence), scene, {
      tree: { shapes: [tree(0), tree(1)], leaf: TREE_LEAF[0], burst: TREE_LEAF[0] },
      bush: { shapes: [bush(0), bush(1)], leaf: BUSH_LEAF, burst: BUSH_LEAF },
    }),
    ...marks, ...farm.solid, ...lanterns, bridges(area, scene), spin, frame,
  ];
}

const RING = "#ff5c8a";

/** 目的地に置く物。草や道と見分けられるよう、足元に輪を付ける。 */
function marker(shape, radius = 0.55) {
  return () => {
    const group = new THREE.Group();
    const s = new Sculpture();
    shape(s);
    place(s.geometry(), group, { size: 1.15 });
    const circle = new THREE.Mesh(new THREE.RingGeometry(radius, radius + 0.12, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: RING }));
    circle.position.y = 0.06;
    group.add(circle);
    return group;
  };
}

export const markers = {
  tealeaf: marker((s) => {
    s.add(rod(0.24, 0.18, 0.2, 10), WOOD, [0, 0.12, 0]);
    for (const [x, z] of [[0, 0.08], [0.1, -0.06], [-0.1, -0.05]]) s.add(puff, "#9ccc5e", [x, 0.3, z], { scale: [0.09, 0.2, 0.05], rotate: [z * 3, x * 9, -x * 4] });
  }, 0.45),
  gear: marker((s) => {
    s.add(new THREE.TorusGeometry(0.22, 0.07, 6, 16), "#c9a25e", [0, 0.36, 0]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      s.add(box(0.11, 0.11, 0.1, 0.02), "#c9a25e", [Math.cos(a) * 0.31, 0.36 + Math.sin(a) * 0.31, 0], { rotate: [0, 0, a] });
    }
    s.add(bead, DARK_WOOD, [0, 0.36, 0], { scale: [0.07, 0.07, 0.09] });
  }, 0.45),
  // 川の上の目印は、舟の上から見えるよう大きくする
  hat: marker((s) => {
    s.add(rod(0.52, 0.52, 0.06, 16), "#f5cd6b", [0, 0.14, 0]);
    s.add(puff, "#f5cd6b", [0, 0.24, 0], { scale: [0.3, 0.26, 0.3] });
    s.add(rod(0.31, 0.31, 0.08, 16), "#d9675c", [0, 0.22, 0]);
  }, 0.8),
  riverlamp: marker((s) => {
    s.add(rod(0.42, 0.46, 0.12, 12), WOOD, [0, 0.08, 0]);
    s.add(box(0.36, 0.44, 0.36, 0.04), "#ffd86b", [0, 0.38, 0]);
    s.add(box(0.5, 0.09, 0.5, 0.02), DARK_WOOD, [0, 0.66, 0]);
  }, 0.8),
  flour: marker((s) => {
    s.add(ball, CREAM, [0, 0.3, 0], { scale: [0.3, 0.3, 0.26] });
    s.add(rod(0.06, 0.1, 0.14, 8), "#d9c39a", [0, 0.64, 0]);
    s.add(box(0.2, 0.16, 0.02, 0.005), "#5d8f86", [0, 0.3, 0.26]);
  }),
  petal: marker((s) => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      s.add(ball, "#ff86ab", [Math.cos(a) * 0.19, 0.3, Math.sin(a) * 0.19], { scale: [0.16, 0.06, 0.11], rotate: [0, -a, 0] });
    }
    s.add(ball, "#ffd94f", [0, 0.33, 0], { scale: [0.11, 0.08, 0.11] });
  }, 0.45),
};
