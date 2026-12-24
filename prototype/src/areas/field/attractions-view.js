// 牧場と花の迷路の見た目。座標はエリアの中心が原点。
import * as THREE from "three";
import { InkMaterial } from "../../materials.js";
import { ball, bead, box, CREAM, DARK_WOOD, rod, WOOD } from "../../props/shapes.js";
import { INK, place, Sculpture, signTexture, toon } from "../../style.js";
import { HEDGE_HEIGHT, WALL } from "./maze.ts";
import { ANIMALS } from "./ranch.ts";
import { HAY_PILE, MAZE, OUTER_SPOTS, PEN, PEN_GATE, TRAILS, TROUGH } from "./wide-plan.ts";

const LEAF = "#7fb356";
const BLOOMS = ["#ff9fbf", "#fff27a", "#ffffff", "#c9a7f0"];
const HAY = "#e8d27a";

function fence(s) {
  const { minX, maxX, minZ, maxZ } = PEN;
  const middle = (minZ + maxZ) / 2;
  const run = (x1, z1, x2, z2) => {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const count = Math.ceil(length / 1.8);
    for (let i = 0; i <= count; i++) {
      s.add(box(0.14, 0.75, 0.14, 0.03), DARK_WOOD, [x1 + ((x2 - x1) * i) / count, 0.37, z1 + ((z2 - z1) * i) / count]);
    }
    for (const y of [0.32, 0.6]) {
      s.add(box(length, 0.09, 0.07, 0.02), WOOD, [(x1 + x2) / 2, y, (z1 + z2) / 2], { rotate: [0, -Math.atan2(z2 - z1, x2 - x1), 0] });
    }
  };
  run(minX, minZ, maxX, minZ);
  run(maxX, minZ, maxX, maxZ);
  run(maxX, maxZ, minX, maxZ);
  run(minX, maxZ, minX, middle + PEN_GATE / 2);
  run(minX, middle - PEN_GATE / 2, minX, minZ);
}

function trough(s) {
  const { x, z, halfX, halfZ } = TROUGH;
  s.add(box(halfX * 2, 0.34, halfZ * 2, 0.08), WOOD, [x, 0.2, z]);
  s.add(box(halfX * 1.6, 0.06, halfZ * 1.8, 0.02), "#8fd0ee", [x, 0.37, z]);
}

function hay(s) {
  const { x, z, r } = HAY_PILE;
  s.add(ball, HAY, [x, r * 0.25, z], { scale: [r, r * 0.6, r] });
  for (let i = 0; i < 24; i++) {
    const a = i * 2.39996;
    const out = r * 0.8 * Math.sqrt((i + 0.5) / 24);
    s.add(rod(0.025, 0.025, 0.55, 4), i % 2 ? HAY : "#d9bd5c", [x + Math.cos(a) * out, 0.62 - out * 0.3, z + Math.sin(a) * out],
      { rotate: [Math.PI / 2 + Math.sin(i) * 0.4, a, 0] });
  }
}

/** 花の垣根。上に花を散らして、生け垣や壁と見分ける。 */
function hedges(s) {
  MAZE.walls.forEach(({ minX, maxX, minZ, maxZ }, n) => {
    const [wide, deep] = [maxX - minX, maxZ - minZ];
    s.add(box(wide, HEDGE_HEIGHT, deep, Math.min(0.14, wide / 3, deep / 3)), LEAF, [(minX + maxX) / 2, HEDGE_HEIGHT / 2, (minZ + maxZ) / 2]);
    const count = Math.floor(Math.max(wide, deep) / 0.55);
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const off = (i % 2 ? 1 : -1) * WALL * 0.2;
      s.add(bead, BLOOMS[(n + i) % BLOOMS.length],
        wide > deep ? [minX + wide * t, HEDGE_HEIGHT, (minZ + maxZ) / 2 + off] : [(minX + maxX) / 2 + off, HEDGE_HEIGHT, minZ + deep * t],
        { scale: [0.11, 0.08, 0.11] });
    }
  });
}

/** 出入り口の両わきの柱と札。柱は垣根の端に立て、札は片方の柱に載せて、通る所を空ける。 */
function gateMark(s, parent, { at, heading }, text, color) {
  for (const side of [-1.2, 1.2]) {
    s.add(rod(0.08, 0.1, 1.5, 8), CREAM, [at.x, 0.75, at.z + side]);
    s.add(ball, color, [at.x, 1.55, at.z + side], { scale: [0.17, 0.17, 0.17] });
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.34), new THREE.MeshBasicMaterial({ map: signTexture(text, { width: 260 }) }));
  // 裏は描かないので、外から来る人に表を向ける
  sign.position.set(at.x, 1.92, at.z - 1.2);
  sign.rotation.y = heading;
  parent.add(sign);
}

function trails(parent) {
  const positions = [];
  for (const line of TRAILS) {
    line.slice(1).forEach((b, i) => {
      const a = line[i];
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      const [x, z] = [(-(b.z - a.z) / length) * 0.7, ((b.x - a.x) / length) * 0.7];
      const corners = [[a.x + x, a.z + z], [a.x - x, a.z - z], [b.x + x, b.z + z], [b.x - x, b.z - z]];
      for (const k of [0, 2, 1, 1, 2, 3]) positions.push(corners[k][0], 0.012, corners[k][1]);
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  parent.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: "#e4e3a4", side: THREE.DoubleSide })));
}

const SPOT_SHAPES = {
  /** 丸い葉を重ねた大きな木。 */
  tree(s, { x, z, r }) {
    s.add(rod(r * 0.55, r * 0.75, 1.9, 9), DARK_WOOD, [x, 0.95, z]);
    for (const [dx, y, dz, size] of [[0, 3, 0, 1.8], [1.1, 2.5, 0.4, 1.1], [-1, 2.6, -0.5, 1.2], [0.1, 4.2, 0.2, 1.1]]) {
      s.add(ball, LEAF, [x + dx, y, z + dz], { scale: [size, size * 0.8, size] });
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.39996;
      s.add(bead, BLOOMS[i % 2], [x + Math.cos(a) * 1.6, 2.7 + (i % 3) * 0.5, z + Math.sin(a) * 1.6], { scale: [0.14, 0.14, 0.14] });
    }
  },
  /** こけと花の乗った大きな岩。 */
  rock(s, { x, z, r }) {
    s.add(ball, "#b9b4a8", [x, r * 0.45, z], { scale: [r, r * 0.85, r * 0.9] });
    s.add(ball, "#a9a498", [x + r * 0.6, r * 0.2, z + r * 0.35], { scale: [r * 0.55, r * 0.45, r * 0.5] });
    s.add(ball, LEAF, [x - r * 0.15, r * 1.17, z], { scale: [r * 0.6, r * 0.2, r * 0.55] });
    for (let i = 0; i < 4; i++) s.add(bead, BLOOMS[i], [x - r * 0.4 + i * r * 0.18, r * 1.34, z + (i % 2) * 0.2], { scale: [0.09, 0.07, 0.09] });
  },
  /** 丸太の腰かけと、花の鉢。 */
  bench(s, { x, z }) {
    s.add(rod(0.24, 0.24, 1.5, 12), WOOD, [x, 0.4, z], { rotate: [0, 0, Math.PI / 2] });
    for (const dx of [-0.5, 0.5]) s.add(rod(0.16, 0.19, 0.3, 8), DARK_WOOD, [x + dx, 0.15, z]);
    s.add(rod(0.2, 0.15, 0.35, 10), "#d98b66", [x + 1, 0.18, z]);
    for (let i = 0; i < 5; i++) s.add(bead, BLOOMS[i % BLOOMS.length], [x + 1 + Math.cos(i * 2.4) * 0.14, 0.45, z + Math.sin(i * 2.4) * 0.14], { scale: [0.09, 0.09, 0.09] });
  },
};

/** 動かない物。牧場、迷路、外側の岩と腰かけは1つずつの形にまとめて、描く回数を抑える。 */
export function buildFixtures(parent) {
  const pen = new Sculpture();
  fence(pen);
  trough(pen);
  hay(pen);
  const maze = new Sculpture();
  hedges(maze);
  gateMark(maze, parent, MAZE.entrance, "いりぐち", "#ff9fbf");
  gateMark(maze, parent, MAZE.exit, "でぐち", "#ffc61a");
  trails(parent);
  const rests = new Sculpture();
  for (const spot of OUTER_SPOTS.filter(({ kind }) => kind !== "tree")) SPOT_SHAPES[spot.kind](rests, spot);
  const low = [pen, maze, rests].map((shape) => {
    const mesh = place(shape.geometry(), parent);
    mesh.userData.low = true;
    return mesh;
  });
  // 木は背が高く、後ろの子を隠す。透かせるように1本ずつ置く
  const trees = OUTER_SPOTS.filter(({ kind }) => kind === "tree").map((spot) => {
    const shape = new Sculpture();
    SPOT_SHAPES.tree(shape, { ...spot, x: 0, z: 0 });
    return place(shape.geometry(), parent, { x: spot.x, z: spot.z });
  });
  return [...low, ...trees];
}

function bodyGeometry() {
  const s = new Sculpture();
  s.add(ball, CREAM, [0, 0.48, -0.05], { scale: [0.34, 0.3, 0.4] });
  for (let i = 0; i < 14; i++) {
    const a = i * 2.39996;
    s.add(ball, "#ffffff", [Math.cos(a) * 0.24, 0.52 + (i % 3) * 0.09, -0.05 + Math.sin(a) * 0.28], { scale: [0.14, 0.13, 0.14] });
  }
  s.add(ball, CREAM, [0, 0.72, 0.34], { scale: [0.23, 0.21, 0.2] });
  s.add(ball, "#fff0dc", [0, 0.67, 0.5], { scale: [0.11, 0.08, 0.07] });
  for (const x of [-0.09, 0.09]) {
    s.add(ball, "#4a382c", [x, 0.75, 0.53], { scale: [0.032, 0.042, 0.022] });
    s.add(ball, "#ffb3c1", [x * 1.6, 0.68, 0.51], { scale: [0.038, 0.025, 0.015] });
  }
  s.add(ball, "#ffffff", [0, 0.55, -0.47], { scale: [0.11, 0.11, 0.11] });
  return s.geometry();
}

/** 耳と足は付け根を原点にして、付け根で振る。 */
function earGeometry() {
  return new Sculpture().add(ball, CREAM, [0, -0.13, 0], { scale: [0.07, 0.17, 0.045] }).geometry();
}

function legGeometry() {
  return new Sculpture().add(rod(0.065, 0.075, 0.26, 8), "#f2ddc0", [0, -0.13, 0]).geometry();
}

function tuftGeometry() {
  const s = new Sculpture();
  for (let i = 0; i < 5; i++) s.add(rod(0.005, 0.03, 0.24, 4), LEAF, [(i - 2) * 0.05, 0.12, (i % 2) * 0.04], { rotate: [0, 0, (2 - i) * 0.2] });
  return s.geometry();
}

/** 同じ形の写し。輪郭線は、塗りと同じ位置の並びを使う。 */
function copies(parent, geometry, count, center, radius) {
  const fill = new THREE.InstancedMesh(geometry, toon({ vertexColors: true }), count);
  const line = new THREE.InstancedMesh(geometry, new InkMaterial(INK), count);
  line.instanceMatrix = fill.instanceMatrix;
  fill.castShadow = fill.receiveShadow = true;
  line.raycast = () => {};
  // 動くたびに囲みを計り直さないよう、歩ける所の全体を囲みにする
  fill.boundingSphere = line.boundingSphere = new THREE.Sphere(center, radius);
  parent.add(fill, line);
  return { fill, line };
}

/** 動物たち。体、耳、足、くわえる草を、部品ごとにまとめて描く。 */
export function createFlock(parent, ranch) {
  const { minX, maxX, minZ, maxZ } = PEN;
  const center = new THREE.Vector3((minX + maxX) / 2, 0.5, (minZ + maxZ) / 2);
  const radius = Math.hypot(maxX - minX, maxZ - minZ) / 2 + 1;
  const count = ranch.animals.length;
  const make = (geometry, each) => copies(parent, geometry, count * each, center, radius);
  const body = make(bodyGeometry(), 1);
  const ears = make(earGeometry(), 2);
  const legs = make(legGeometry(), 4);
  const tufts = make(tuftGeometry(), 1);
  ANIMALS.forEach(({ tint }, i) => body.fill.setColorAt(i, new THREE.Color(tint)));

  const root = new THREE.Object3D();
  const part = new THREE.Object3D();
  const matrix = new THREE.Matrix4();
  const nothing = new THREE.Matrix4().makeScale(0, 0, 0);
  const put = (mesh, index, x, y, z, tiltX = 0, tiltZ = 0) => {
    part.position.set(x, y, z);
    part.rotation.set(tiltX, 0, tiltZ);
    part.updateMatrix();
    mesh.fill.setMatrixAt(index, matrix.multiplyMatrices(root.matrix, part.matrix));
  };
  let time = 0;
  let last = 0;

  function update(now = performance.now() / 1000) {
    time += Math.min(0.1, Math.max(0, now - last));
    last = now;
    ranch.animals.forEach((a, i) => {
      const hop = a.mood === "happy" ? Math.abs(Math.sin(time * 7 + i)) * 0.12 : 0;
      // 食べる間は、頭を下げて口を動かす
      const bow = a.mood === "eating" ? 0.22 + Math.sin(time * 9) * 0.05 : 0;
      root.position.set(a.x, hop, a.z);
      root.rotation.set(0, a.heading, 0);
      root.updateMatrix();
      put(body, i, 0, 0, 0, bow);
      const flap = a.mood === "happy" ? Math.sin(time * 12) * 0.45 : a.mood === "shy" ? 0.7 : Math.sin(time * 1.5 + i * 2) * 0.08;
      [-1, 1].forEach((side, k) => put(ears, i * 2 + k, side * 0.2, 0.9 - bow * 0.5, 0.3 + bow * 0.4, bow, side * (0.6 + flap)));
      const swing = a.moving ? Math.sin(a.walked * 11) * 0.55 : 0;
      for (let k = 0; k < 4; k++) {
        put(legs, i * 4 + k, k % 2 ? 0.17 : -0.17, 0.27, k < 2 ? 0.18 : -0.26, k === 0 || k === 3 ? swing : -swing);
      }
      if (a.mood === "eating") put(tufts, i, 0, 0.18, 0.72);
      else tufts.fill.setMatrixAt(i, nothing);
    });
    for (const { fill } of [body, ears, legs, tufts]) fill.instanceMatrix.needsUpdate = true;
  }
  update();
  return { update, meshes: [body, ears, legs, tufts].flatMap(({ fill, line }) => [fill, line]) };
}
