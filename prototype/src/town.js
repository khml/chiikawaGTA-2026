import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { CIRCUITS, distanceToRoad, NODES, PARKING, ROAD_WIDTH, ROADS } from "./layout.js";
import { ARCH, ARCH_HALF_WIDTH, LANDMARKS, LOG, OBSTACLES, PLANTS, POND } from "./scenery.js";
import { place, Sculpture, signTexture, toon } from "./style.js";

export const SKY = "#dceff6";
const GRASS = "#cbe0a2";
const WOOD = "#c58f5e";
const DARK_WOOD = "#a06f47";
const CREAM = "#fffaf0";

const ball = new THREE.SphereGeometry(1, 12, 8);
// 花びら用。数が多く、小さくしか映らないので粗くする
const bead = new THREE.SphereGeometry(1, 5, 3);
const box = (w, h, d, r = 0.05) => new RoundedBoxGeometry(w, h, d, 2, r);
const rod = (r1, r2, h, n = 14) => new THREE.CylinderGeometry(r1, r2, h, n);
const lathe = (profile, n = 32) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), n);

// ---------- 地面 ----------

function flat(geometry, color, y, scene) {
  const mesh = new THREE.Mesh(geometry, toon(color));
  mesh.position.y = y;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

/** 点の列に沿った帯。手で描いたように見せるため、幅をわずかに揺らす。 */
function ribbon(points, half, wobble) {
  const positions = [];
  const indices = [];
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const left = { x: (b.z - a.z) / length, z: -(b.x - a.x) / length };
    for (const side of [1, -1]) {
      const w = half + wobble * (Math.sin(i * 0.9 + side) + Math.sin(i * 0.37 * side + p.x)) * 0.5;
      positions.push(p.x + left.x * w * side, 0, p.z + left.z * w * side);
    }
    if (i) indices.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function puddle({ x, z, rx, rz }, wobble = 0.06, seed = 0) {
  const shape = new THREE.Shape(Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    const k = 1 + wobble * (Math.sin(a * 3 + seed) + 0.6 * Math.sin(a * 5 + seed * 2));
    return new THREE.Vector2(Math.cos(a) * rx * k, Math.sin(a) * rz * k);
  }));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(x, 0, z);
}

function layGround(scene) {
  flat(new THREE.CircleGeometry(150, 48).rotateX(-Math.PI / 2), GRASS, 0, scene);
  for (let i = 0; i < 34; i++) {
    const a = i * 2.39996;
    const r = 27 * Math.sqrt((i + 0.5) / 34);
    const size = 1.6 + (i % 5) * 0.5;
    const spot = { x: Math.cos(a) * r, z: Math.sin(a) * r, rx: size * 1.4, rz: size };
    flat(puddle(spot, 0.1, i), i % 3 ? "#bfd894" : "#d8e8b4", 0.003 + (i % 3) * 0.0015, scene);
  }
  for (const { points } of CIRCUITS) flat(ribbon(points, 0.36, 0.06), "#e2e6b8", 0.008, scene);
  PARKING.forEach(({ x, z }, i) => flat(puddle({ x, z, rx: 2.1, rz: 2.1 }, 0.05, i), "#e4d0a6", 0.01, scene));

  // 縁をすべて敷いてから道を重ねるので、分かれ目に縁の線が残らない
  const layers = [[0.17, "#c9a679", 0.014], [0, "#efdcb8", 0.02]];
  for (const [extra, color, y] of layers) {
    const half = ROAD_WIDTH / 2 + extra;
    for (const { points } of ROADS) flat(ribbon(points, half, 0.12), color, y, scene);
    for (const { x, z } of Object.values(NODES)) {
      flat(new THREE.CircleGeometry(half + 0.25, 32).rotateX(-Math.PI / 2).translate(x, 0, z), color, y, scene);
    }
  }
  flat(puddle({ ...POND, rx: POND.rx + 0.3, rz: POND.rz + 0.3 }), "#7fa6a0", 0.012, scene);
  flat(puddle(POND), "#9fd8e6", 0.018, scene);
  flat(puddle({ x: POND.x - 0.6, z: POND.z - 0.4, rx: 2.2, rz: 1.2 }, 0.1, 2), "#c2ebf1", 0.022, scene);
}

/** 草と小さな花。数が多いので、まとめて1回で描く。 */
function growGrass(scene) {
  const blade = (x, lean) => [x - 0.018, 0, 0, x + 0.018, 0, 0, x + lean, 0.17, 0];
  const tuft = new THREE.BufferGeometry();
  tuft.setAttribute("position", new THREE.Float32BufferAttribute([...blade(-0.05, -0.05), ...blade(0, 0.01), ...blade(0.05, 0.06)], 3));

  const daisy = new Sculpture();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    daisy.add(bead, "#ffffff", [Math.cos(a) * 0.06, 0.03, Math.sin(a) * 0.06], { scale: [0.045, 0.015, 0.045] });
  }
  daisy.add(bead, "#ffd24d", [0, 0.045, 0], { scale: [0.035, 0.02, 0.035] });

  const spread = (geometry, material, count, offset, sizes) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    const pose = new THREE.Object3D();
    let placed = 0;
    for (let i = 0; placed < count && i < count * 4; i++) {
      const a = i * 2.39996 + offset;
      const r = 33 * Math.sqrt((i + 1) / (count * 1.6));
      const p = { x: Math.cos(a) * r, z: Math.sin(a) * r };
      const onPond = Math.hypot((p.x - POND.x) / (POND.rx + 0.5), (p.z - POND.z) / (POND.rz + 0.5)) < 1;
      if (onPond || distanceToRoad(p) < ROAD_WIDTH / 2 + 0.3) continue;
      pose.position.set(p.x, 0.01, p.z);
      pose.rotation.y = i * 1.7;
      pose.scale.setScalar(sizes[i % sizes.length]);
      pose.updateMatrix();
      mesh.setMatrixAt(placed++, pose.matrix);
    }
    mesh.count = placed;
    mesh.frustumCulled = false;
    scene.add(mesh);
  };
  spread(tuft, new THREE.MeshBasicMaterial({ color: "#7d9f5c", side: THREE.DoubleSide }), 900, 0, [0.8, 1.1, 1.4]);
  spread(daisy.geometry(), toon({ vertexColors: true }), 260, 1.1, [1, 1.3, 1.6]);
}

// ---------- 植物 ----------

/** もこもこの茂み。半径1で作り、置くときに拡大する。 */
function bushGeometry(seed) {
  const bush = new Sculpture();
  const leaf = ["#aecb8e", "#a3c384", "#b8d298"][seed];
  bush.add(ball, leaf, [0, 0.3, 0], { scale: [0.78, 0.72, 0.78] });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + seed;
    bush.add(ball, leaf, [Math.cos(a) * 0.68, 0.24, Math.sin(a) * 0.68], { scale: [0.34, 0.36, 0.34] });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + seed * 2 + 0.4;
    bush.add(ball, leaf, [Math.cos(a) * 0.42, 0.74, Math.sin(a) * 0.42], { scale: [0.34, 0.33, 0.34] });
  }
  bush.add(ball, leaf, [0, 0.95, 0], { scale: [0.34, 0.28, 0.34] });
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + seed;
    const [reach, y] = i % 2 ? [0.99, 0.32] : [0.72, 0.86];
    const color = (i + seed) % 3 ? "#f5a35c" : "#a78bd0";
    for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      bush.add(bead, color, [
        Math.cos(a) * reach - Math.sin(a) * u * 0.035, y + v * 0.035, Math.sin(a) * reach + Math.cos(a) * u * 0.035,
      ], { scale: [0.035, 0.035, 0.035] });
    }
  }
  return bush.geometry();
}

function treeGeometry(seed) {
  const tree = new Sculpture();
  const leaf = seed ? "#9cc487" : "#a9cd8d";
  tree.add(lathe([[0.3, 0], [0.2, 0.25], [0.17, 1], [0.22, 1.5]], 14), WOOD);
  tree.add(ball, leaf, [0, 2.15, 0], { scale: [0.85, 0.72, 0.85] });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + seed;
    tree.add(ball, leaf, [Math.cos(a) * 0.72, 1.85 + 0.16 * (i % 2), Math.sin(a) * 0.72], { scale: [0.44, 0.4, 0.44] });
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + seed + 0.5;
    tree.add(ball, leaf, [Math.cos(a) * 0.45, 2.55, Math.sin(a) * 0.45], { scale: [0.42, 0.36, 0.42] });
  }
  return tree.geometry();
}

function stumpGeometry() {
  const stump = new Sculpture();
  stump.add(lathe([[1.1, 0], [0.9, 0.2], [0.84, 0.75], [0.8, 0.8], [0, 0.8]], 18), "#b9805a");
  stump.add(rod(0.74, 0.74, 0.02, 20), "#f0d3a2", [0, 0.81, 0]);
  stump.add(new THREE.TorusGeometry(0.42, 0.025, 5, 24), "#cf9f6d", [0, 0.82, 0], { rotate: [Math.PI / 2, 0, 0] });
  for (const a of [0.4, 2.3, 4.4]) {
    stump.add(ball, "#b9805a", [Math.cos(a), 0.08, Math.sin(a)], { scale: [0.3, 0.16, 0.3] });
  }
  return stump.geometry();
}

const rockGeometry = () => new Sculpture()
  .add(ball, "#d6d3cb", [0, 0.35, 0], { scale: [1, 0.72, 0.85] })
  .add(ball, "#c8c5bd", [0.7, 0.16, 0.3], { scale: [0.45, 0.35, 0.4] }).geometry();

// ---------- 名所 ----------

function starGeometry(size) {
  const shape = new THREE.Shape(Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? size * 0.55 : size;
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  }));
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.08, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.06, bevelSegments: 3,
  });
}

function pudding() {
  const s = new Sculpture();
  const [bottom, top, height] = [3, 1.95, 3.9];
  s.add(lathe([
    [2.7, 0], [2.95, 0.08], [bottom, 0.3], [2.62, 1.6], [2.2, 3.1], [top + 0.06, 3.6], [top - 0.25, height], [0, height + 0.05],
  ], 48), "#f6a83f");
  // 上のふちに垂れるカラメル
  s.add(lathe([[top + 0.12, 3.35], [top + 0.13, 3.62], [top - 0.22, height + 0.05], [0, height + 0.1]], 48), "#e27f2b");
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    s.add(ball, "#e27f2b", [Math.cos(a) * 2.12, 3.3 - 0.12 * (i % 2), Math.sin(a) * 2.12], { scale: [0.36, 0.42, 0.2], rotate: [0, Math.PI / 2 - a, 0] });
  }
  const slope = Math.atan((bottom - top) / 3.3);
  for (let i = 0; i < 10; i++) {
    const a = i * 0.628 + (i % 2) * 0.1;
    const y = i % 2 ? 2.25 : 1.05;
    const r = bottom - (y - 0.3) * 0.285;
    s.add(starGeometry(0.44), "#ffe27a", [Math.sin(a) * r, y, Math.cos(a) * r], { rotate: [-slope * Math.cos(a), a, slope * Math.sin(a) * 0.2] });
  }
  return s.geometry();
}

function house({ color }) {
  const s = new Sculpture();
  s.add(lathe([[1.5, 0], [1.6, 0.12], [1.58, 0.9], [1.46, 1.35]], 36), "#fffdf6");
  s.add(lathe([[1.72, 1.22], [1.76, 1.32], [1.55, 1.75], [1.05, 2.3], [0.45, 2.62], [0, 2.7]], 36), color);
  s.add(ball, color, [0, 2.75, 0], { scale: [0.17, 0.17, 0.17] });
  s.add(box(0.8, 1.05, 0.16, 0.07), DARK_WOOD, [0, 0.52, 1.55]);
  s.add(ball, "#ffd86b", [0.25, 0.55, 1.65], { scale: [0.05, 0.05, 0.05] });
  for (const a of [0.85, -0.85]) {
    s.add(rod(0.27, 0.27, 0.12, 20), CREAM, [Math.sin(a) * 1.56, 0.82, Math.cos(a) * 1.56], { rotate: [Math.PI / 2, 0, -a] });
    s.add(rod(0.2, 0.2, 0.14, 20), "#a9dcec", [Math.sin(a) * 1.57, 0.82, Math.cos(a) * 1.57], { rotate: [Math.PI / 2, 0, -a] });
  }
  return s.geometry();
}

/** お店の小屋。店は-Z側を向く。 */
function hut() {
  const s = new Sculpture();
  s.add(box(3.4, 2, 2), "#f6e3bf", [0, 1, 0]);
  for (const x of [-1.62, 1.62]) s.add(box(0.2, 2.1, 0.2), WOOD, [x, 1.05, -1]);
  s.add(box(1.9, 0.85, 0.1), "#8a6242", [-0.45, 1.25, -1]);
  s.add(box(2.1, 0.12, 0.45), WOOD, [-0.45, 0.8, -1.15]);
  s.add(box(0.8, 1.5, 0.1), DARK_WOOD, [1.05, 0.75, -1]);
  for (let i = 0; i < 9; i++) {
    s.add(box(0.42, 0.06, 1), i % 2 ? "#ffffff" : "#62c5d3", [(i - 4) * 0.42, 2.08, -1.25], { rotate: [-0.35, 0, 0] });
  }
  s.add(box(3.8, 0.16, 2.5), "#e98a7a", [0, 2.35, 0.2]);
  [["#ff8fa3", -1.05], ["#ffd65c", -0.45], ["#9ad17f", 0.15]].forEach(([c, x]) =>
    s.add(ball, c, [x, 0.98, -1.2], { scale: [0.13, 0.13, 0.13] }));
  return s.geometry();
}

/** おにぎり屋さん。大きな日傘と木箱。 */
function stall() {
  const s = new Sculpture();
  s.add(rod(0.05, 0.05, 2.5, 10), WOOD, [0, 1.25, 0]);
  s.add(new THREE.ConeGeometry(1.7, 0.75, 8), CREAM, [0, 2.45, 0]);
  s.add(rod(1.72, 1.72, 0.06, 8), "#f3a6b4", [0, 2.08, 0]);
  [[-0.55, 0.55], [0.55, 0.5], [0, -0.55]].forEach(([x, z], i) => {
    s.add(box(0.85, 0.42, 0.6), WOOD, [x, 0.21, z]);
    for (const dx of [-0.2, 0.18]) {
      s.add(new THREE.CylinderGeometry(0.06, 0.19, 0.24, 3), "#ffffff", [x + dx, 0.54, z], { rotate: [0, i, 0] });
      s.add(box(0.13, 0.13, 0.2, 0.02), "#3c4a3e", [x + dx, 0.47, z + 0.04]);
    }
  });
  return s.geometry();
}

function table() {
  const s = new Sculpture();
  s.add(stumpGeometry(), "#c08a62");
  s.add(rod(0.74, 0.74, 0.03, 24), "#f3d9ab", [0, 0.83, 0]);
  s.add(rod(0.2, 0.26, 0.24, 16), "#f6a83f", [-0.25, 0.96, 0.1]);
  s.add(rod(0.21, 0.2, 0.06, 16), "#e27f2b", [-0.25, 1.1, 0.1]);
  s.add(rod(0.09, 0.08, 0.2, 12), "#ffffff", [0.3, 0.94, -0.15]);
  s.add(ball, "#f3a6b4", [0.2, 0.9, 0.3], { scale: [0.13, 0.08, 0.13] });
  return s.geometry();
}

function taiyaki() {
  const fish = new THREE.Shape();
  fish.moveTo(-1.35, 0.1);
  fish.bezierCurveTo(-1.2, 1.0, 0.2, 1.05, 0.85, 0.3);
  fish.bezierCurveTo(1.0, 0.75, 1.45, 0.95, 1.6, 0.7);
  fish.bezierCurveTo(1.4, 0.35, 1.4, -0.25, 1.6, -0.6);
  fish.bezierCurveTo(1.4, -0.85, 1.0, -0.6, 0.85, -0.2);
  fish.bezierCurveTo(0.2, -0.95, -1.2, -0.85, -1.35, 0.1);
  const s = new Sculpture();
  s.add(new THREE.ExtrudeGeometry(fish, { depth: 0.4, bevelEnabled: true, bevelSize: 0.13, bevelThickness: 0.16, bevelSegments: 4, curveSegments: 14 }), "#e3ab5e", [0, 1.05, -0.2]);
  for (const side of [-1, 1]) {
    const z = side * 0.37;
    s.add(ball, "#4b3527", [-0.85, 1.35, z], { scale: [0.09, 0.09, 0.04] });
    for (const [x, y] of [[-0.25, 1.35], [-0.25, 0.85], [0.15, 1.1], [0.5, 1.25], [0.5, 0.9]]) {
      s.add(new THREE.TorusGeometry(0.17, 0.028, 5, 12, Math.PI), "#b97d38", [x, y, z], { rotate: [0, 0, Math.PI / 2] });
    }
  }
  return s.geometry();
}

function log() {
  const s = new Sculpture();
  const { r, length } = LOG;
  s.add(rod(r, r, length, 24), "#d0a068", [0, r, 0], { rotate: [Math.PI / 2, 0, 0] });
  for (const side of [-1, 1]) {
    s.add(rod(r * 0.88, r * 0.88, 0.04, 24), "#f3d9ab", [0, r, (side * length) / 2], { rotate: [Math.PI / 2, 0, 0] });
    s.add(new THREE.TorusGeometry(r * 0.5, 0.025, 5, 20), "#cf9f6d", [0, r, side * (length / 2 + 0.03)]);
  }
  s.add(rod(0.12, 0.16, 0.35, 10), "#c08f58", [0.42, r * 1.55, 0.6], { rotate: [0, 0, -0.9] });
  return s.geometry();
}

/** 風船で飾った、道をまたぐ門。 */
function arch(scene) {
  const s = new Sculpture();
  const w = ARCH_HALF_WIDTH;
  for (const side of [-1, 1]) s.add(rod(0.16, 0.2, 2.6), CREAM, [side * w, 1.3, 0]);
  s.add(new THREE.TorusGeometry(w, 0.22, 8, 32, Math.PI), "#ffe49a", [0, 2.6, 0], { scale: [1, 0.62, 1] });
  const colors = ["#f59aae", "#8fc9ea", "#ffd65c", "#b7a1e0"];
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI;
    const [x, y] = [Math.cos(a) * w, 2.6 + Math.sin(a) * w * 0.62];
    s.add(ball, colors[i % 4], [x * 1.08, y + 0.3, 0], { scale: [0.27, 0.32, 0.27] });
  }
  [[-3.3, 4.6], [-2.7, 5.4], [3.1, 4.9], [3.6, 5.8], [2.5, 6]].forEach(([x, y], i) => {
    s.add(ball, colors[i % 4], [x, y, 0.2], { scale: [0.3, 0.36, 0.3] });
    s.add(rod(0.008, 0.008, 1.4, 4), "#8a7a6a", [x, y - 1.05, 0.2]);
  });
  const mesh = place(s.geometry(), scene, { x: ARCH.x, z: ARCH.z, turn: ARCH.heading });
  const map = signTexture("ちいかわタウン", { width: 420 });
  for (const turn of [0, Math.PI]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.54), new THREE.MeshBasicMaterial({ map }));
    sign.position.set(0, 3.55, turn ? -0.26 : 0.26);
    sign.rotation.y = turn;
    mesh.add(sign);
  }
  return mesh;
}

// ---------- 遠景 ----------

function backdrop(scene) {
  const forest = new Sculpture();
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    const r = 37 + ((i * 17) % 11);
    const h = 3.6 + ((i * 7) % 5) * 0.6;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const color = i % 2 ? "#7fa68a" : "#8bb092";
    for (const [k, y] of [[1, 0.36], [0.76, 0.6], [0.5, 0.84]]) {
      forest.add(new THREE.ConeGeometry(h * 0.27 * k, h * 0.42, 8), color, [x, h * y, z]);
    }
    forest.add(rod(0.16, 0.2, h * 0.2, 6), DARK_WOOD, [x, h * 0.08, z]);
  }
  const trees = place(forest.geometry(), scene, { ink: "#56735f" });
  trees.castShadow = false;

  const hills = new Sculpture();
  const far = new Sculpture();
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + 0.2;
    hills.add(new THREE.SphereGeometry(1, 24, 12), i % 2 ? "#c3dba0" : "#b6d29a",
      [Math.cos(a) * 66, -2, Math.sin(a) * 66], { scale: [21, 9 + (i % 3) * 2.5, 15], rotate: [0, -a + Math.PI / 2, 0] });
    far.add(new THREE.ConeGeometry(17 + (i % 3) * 5, 24 + (i % 4) * 5, 7), i % 2 ? "#bcd2e8" : "#c9dcee",
      [Math.cos(a + 0.24) * 118, 9, Math.sin(a + 0.24) * 118]);
  }
  place(hills.geometry(), scene, { ink: "#94b27c" }).castShadow = false;
  const unlit = (geometry) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    scene.add(mesh);
  };
  unlit(far.geometry());

  const clouds = new Sculpture();
  for (let i = 0; i < 12; i++) {
    const a = i * 0.55 + (i % 3) * 0.1;
    const [x, y, z] = [Math.cos(a) * 105, 36 + (i % 4) * 8, Math.sin(a) * 105];
    for (let k = -2; k <= 2; k++) {
      const size = 5.5 - Math.abs(k) * 1.2;
      clouds.add(ball, "#ffffff", [x - Math.sin(a) * k * 5, y + (k % 2 ? 0 : 1.2), z + Math.cos(a) * k * 5], { scale: [size, size * 0.72, size] });
    }
  }
  unlit(clouds.geometry());
}

export function createTown(scene) {
  // キャラクターを隠したときに半透明にする、大きな物
  const occluders = [];
  layGround(scene);
  growGrass(scene);
  backdrop(scene);

  const plants = {
    bush: [0, 1, 2].map(bushGeometry), tree: [0, 1].map(treeGeometry), stump: [stumpGeometry()], rock: [rockGeometry()],
  };
  PLANTS.forEach(({ kind, x, z, r, turn }, i) => {
    const shapes = plants[kind];
    const size = kind === "tree" ? r * 1.15 : r;
    const ink = kind === "bush" || kind === "tree" ? "#6f8f5c" : undefined;
    const mesh = place(shapes[i % shapes.length], scene, { x, z, size, turn, ink });
    if (kind === "tree" || kind === "bush") occluders.push(mesh);
  });

  const builders = { pudding, house, hut, stall, table, taiyaki };
  for (const mark of LANDMARKS) {
    occluders.push(place(builders[mark.kind](mark), scene, { x: mark.x, z: mark.z, turn: mark.face ?? 0 }));
  }
  occluders.push(arch(scene));
  place(log(), scene, { x: LOG.x, z: LOG.z, turn: LOG.heading });

  const lily = new THREE.CircleGeometry(0.34, 20, 0.3, Math.PI * 2 - 0.6).rotateX(-Math.PI / 2);
  [[-1.9, 1.1], [1.6, -1.2], [2.3, 0.7], [-0.4, 1.6]].forEach(([x, z]) =>
    flat(lily.clone().translate(POND.x + x, 0, POND.z + z), "#8fbf7a", 0.03, scene));

  return { obstacles: OBSTACLES, occluders };
}
