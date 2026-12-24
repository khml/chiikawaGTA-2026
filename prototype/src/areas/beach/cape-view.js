// 岬、潮だまり、海の家の台といすの見た目。座標は cape.ts が決める。
// 動かない物は少ない形にまとめ、描く回数を抑える。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { flat, puddle, ribbon } from "../../props/ground.js";
import { ball, bead, box, DARK_WOOD, lathe, rod, WOOD } from "../../props/shapes.js";
import { place, Sculpture, signTexture } from "../../style.js";
import { water } from "../../water-surface.js";
import { bulgeAt, coastAt, fencePosts, POOLS, ROCKS, SEATS, STALL, TRAIL } from "./cape.ts";
import { ORNAMENTS } from "./outer.ts";
import { tideOf } from "./tidepool.ts";

const rock = new THREE.IcosahedronGeometry(1, 0);

/** 北の端 from(x) と南の端 to(x) の間の面。 */
function band(left, right, from, to) {
  const xs = Array.from({ length: 55 }, (_, i) => left + ((right - left) * i) / 54);
  const shape = new THREE.Shape([...xs.map((x) => [x, from(x)]), ...xs.toReversed().map((x) => [x, to(x)])]
    .map(([x, z]) => new THREE.Vector2(x, -z)));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

/** いまの海の上に重ねるので、高さは波打ち際の白い筋（0.022）より上にする。 */
function layCape(shoreAt, scene) {
  const coast = (x) => coastAt(shoreAt, x);
  water(band(-57, -30, shoreAt, (x) => coast(x) + Math.min(2.5, bulgeAt(x))), "#a9e6e2", 0.015, scene);
  flat(band(-57, -30, (x) => shoreAt(x) - 0.5, coast), "#f4e0b0", 0.026, scene);
  flat(band(-52, -35, (x) => shoreAt(x) + 0.5, (x) => Math.max(shoreAt(x) + 0.5, coast(x) - 3.5)), "#cfe0a0", 0.028, scene);
  flat(ribbon(TRAIL, 0.8, 0.12), "#eadfb4", 0.03, scene);
  water(mergeGeometries(POOLS.map((pool, i) => puddle({ x: pool.x, z: pool.z, rx: pool.r, rz: pool.r }, 0.08, i))), "#6fd2d8", 0.04, scene);
}

function rocksGeometry(shoreAt) {
  const s = new Sculpture();
  const tones = ["#b9b6ad", "#a9a69d", "#c8c3b6"];
  ROCKS.forEach(({ x, z, r }, i) => {
    s.add(rock, tones[i % 3], [x, r * 0.45, z], { scale: [r, r * 0.8, r * 0.9], rotate: [0, i * 1.3, 0.2] });
    s.add(rock, tones[(i + 1) % 3], [x + r * 0.55, r * 0.2, z + r * 0.35], { scale: [r * 0.45, r * 0.4, r * 0.45], rotate: [0.3, i, 0] });
  });
  POOLS.forEach(({ x, z, r }, pool) => {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + pool;
      const size = 0.16 + (i % 3) * 0.05;
      s.add(rock, tones[i % 3], [x + Math.cos(a) * (r + 0.1), 0.06, z + Math.sin(a) * (r + 0.1)], { scale: [size, size * 0.7, size], rotate: [0, i, 0] });
    }
  });
  const posts = fencePosts(shoreAt);
  posts.forEach((p, i) => {
    s.add(rod(0.07, 0.09, 0.8, 7), DARK_WOOD, [p.x, 0.4, p.z]);
    s.add(bead, "#fff3d6", [p.x, 0.84, p.z], { scale: [0.1, 0.08, 0.1] });
    const next = posts[i + 1];
    if (!next) return;
    const [dx, dz] = [next.x - p.x, next.z - p.z];
    s.add(rod(0.03, 0.03, 1, 5), "#f3e2c0", [p.x + dx / 2, 0.62, p.z + dz / 2],
      { rotate: [0, Math.atan2(-dz, dx), Math.PI / 2], scale: [1, Math.hypot(dx, dz), 1] });
  });
  return s.geometry();
}

export function buildCape(shoreAt, scene) {
  layCape(shoreAt, scene);
  // 岬じゅうに散る1つの形なので、区画ごとにはまとめ直されない
  place(rocksGeometry(shoreAt), scene, { ink: "#7a7266" });
}

/** 食べ物の台と、海を向くいす。 */
export function buildSnackBar(scene) {
  const s = new Sculpture();
  const front = Math.cos(STALL.face);
  s.add(box(1.5, 0.8, 0.6), "#e9b878", [STALL.x, 0.4, STALL.z]);
  s.add(box(1.7, 0.08, 0.8), WOOD, [STALL.x, 0.84, STALL.z]);
  for (const dx of [-0.75, 0.75]) s.add(rod(0.05, 0.05, 1.9, 8), DARK_WOOD, [STALL.x + dx, 0.95, STALL.z - front * 0.3]);
  for (let i = 0; i < 6; i++) {
    s.add(box(0.31, 0.06, 1.1, 0.01), i % 2 ? "#ffffff" : "#62b8d8", [STALL.x - 0.775 + i * 0.31, 1.95, STALL.z], { rotate: [front * 0.2, 0, 0] });
  }
  // 台の上の、氷の山と焼き台
  s.add(ball, "#eef9ff", [STALL.x - 0.45, 1.05, STALL.z], { scale: [0.18, 0.2, 0.18] });
  s.add(bead, "#ff8fa3", [STALL.x - 0.45, 1.22, STALL.z], { scale: [0.12, 0.08, 0.12] });
  s.add(box(0.55, 0.1, 0.4, 0.02), "#6f7378", [STALL.x + 0.35, 0.93, STALL.z]);
  for (const dx of [0.2, 0.35, 0.5]) s.add(rod(0.05, 0.05, 0.3, 8), "#f2c14e", [STALL.x + dx, 1.02, STALL.z], { rotate: [Math.PI / 2, 0, 0] });

  for (const { x, z } of SEATS) {
    s.add(box(0.6, 0.07, 0.55, 0.02), "#fff3d6", [x, 0.17, z]);
    s.add(box(0.6, 0.5, 0.07, 0.02), "#62b8d8", [x, 0.45, z - 0.33], { rotate: [-0.2, 0, 0] });
    for (const dx of [-0.24, 0.24]) for (const dz of [-0.2, 0.2]) s.add(rod(0.03, 0.03, 0.16, 6), DARK_WOOD, [x + dx, 0.08, z + dz]);
  }
  place(s.geometry(), scene);

  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.33), new THREE.MeshBasicMaterial({ map: signTexture("かきごおり") }));
  sign.position.set(STALL.x, 1.66, STALL.z + front * 0.56);
  sign.rotation.y = STALL.face;
  scene.add(sign);
}

const ORNAMENT_SHAPES = {
  bench(s) {
    s.add(box(1.4, 0.09, 0.45, 0.02), "#f3e2c0", [0, 0.34, 0]);
    for (const x of [-0.55, 0.55]) s.add(box(0.12, 0.32, 0.4), DARK_WOOD, [x, 0.16, 0]);
    for (const x of [-0.42, 0, 0.42]) s.add(ball, "#ffb3c1", [x, 0.62, -0.22], { scale: [0.22, 0.24, 0.06] });
  },
  shell(s) {
    s.add(rod(0.55, 0.7, 0.35, 10), "#c8c3b6", [0, 0.17, 0]);
    for (const [y, r, x] of [[0.6, 0.55, 0], [1.02, 0.4, 0.1], [1.34, 0.27, 0.18], [1.56, 0.16, 0.24]]) {
      s.add(ball, y > 1.2 ? "#ffd9b0" : "#f7b7a3", [x, y, 0], { scale: [r, r * 0.7, r] });
    }
  },
  driftwood(s) {
    s.add(rod(0.16, 0.24, 1.6, 8), "#c9ad8a", [0, 0.24, 0], { rotate: [0, 0, 1.52] });
    s.add(rod(0.06, 0.11, 0.8, 7), "#bfa07c", [0.3, 0.55, 0.1], { rotate: [0.3, 0, -0.7] });
    s.add(ball, "#ff9a5c", [-0.45, 0.46, 0.05], { scale: [0.12, 0.08, 0.12] });
  },
  skiff(s) {
    s.add(ball, "#fff6e4", [0, 0.36, 0], { scale: [0.66, 0.4, 1.3] });
    s.add(ball, "#e8705f", [0, 0.26, 0], { scale: [0.7, 0.3, 1.34] });
    s.add(ball, "#b98a5c", [0, 0.64, 0], { scale: [0.5, 0.15, 1.05] });
    s.add(box(1, 0.06, 0.22), WOOD, [0, 0.8, -0.2]);
  },
  floats(s) {
    s.add(rod(0.06, 0.08, 1.5, 8), DARK_WOOD, [0, 0.75, 0]);
    for (const [x, y, z, color] of [[0.24, 0.25, 0.1, "#62b8d8"], [-0.22, 0.25, -0.05, "#ff7f6e"], [0.02, 0.25, -0.26, "#f5c95c"], [0.08, 0.66, 0.12, "#8fd0c0"], [0, 1.6, 0, "#ff7f6e"]]) {
      s.add(ball, color, [x, y, z], { scale: [0.24, 0.24, 0.24] });
    }
  },
  streamer(s) {
    s.add(rod(0.05, 0.07, 2.8, 8), "#ffffff", [0, 1.4, 0]);
    ["#ff8fa3", "#62b8d8", "#f5c95c"].forEach((color, i) => {
      s.add(new THREE.ConeGeometry(0.17, 0.7, 8), color, [0.42, 2.65 - i * 0.45, 0], { rotate: [0, 0, -Math.PI / 2] });
    });
  },
};

/** 外側の休む所と目印。まとめて1つの形にする。 */
export function buildOrnaments(scene) {
  place(mergeGeometries(ORNAMENTS.map(({ kind, x, z, face }) => {
    const s = new Sculpture();
    ORNAMENT_SHAPES[kind](s);
    return s.geometry().rotateY(face).translate(x, 0, z);
  })), scene);
}

const eyes = (s, x, y, z) => [-x, x].forEach((dx) => s.add(bead, "#5b4636", [dx, y, z], { scale: [0.018, 0.018, 0.018] }));

/** 正面は +Z。大きさは、歩く子の目から分かるよう、実物より大きい。 */
const CREATURE_SHAPES = {
  star(s, { main, sub }) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      s.add(new THREE.ConeGeometry(0.07, 0.22, 6), main, [Math.sin(a) * 0.12, 0.03, Math.cos(a) * 0.12], { rotate: [Math.PI / 2, 0, -a], scale: [1, 1, 0.45] });
    }
    s.add(bead, sub, [0, 0.05, 0], { scale: [0.08, 0.04, 0.08] });
    eyes(s, 0.035, 0.085, 0.04);
  },
  anemone(s, { main, sub }) {
    s.add(rod(0.11, 0.13, 0.12, 10), main, [0, 0.06, 0]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      s.add(rod(0.012, 0.028, 0.14, 5), sub, [Math.cos(a) * 0.09, 0.17, Math.sin(a) * 0.09], { rotate: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5] });
    }
    eyes(s, 0.04, 0.08, 0.125);
  },
  hermit(s, { main, sub }) {
    s.add(new THREE.ConeGeometry(0.13, 0.26, 10), main, [0, 0.14, -0.05], { rotate: [-0.7, 0, 0] });
    s.add(ball, sub, [0, 0.06, 0.08], { scale: [0.08, 0.055, 0.07] });
    for (const x of [-1, 1]) s.add(bead, sub, [x * 0.11, 0.04, 0.12], { scale: [0.045, 0.035, 0.045] });
    eyes(s, 0.035, 0.11, 0.13);
  },
  crab(s, { main, sub }) {
    s.add(ball, main, [0, 0.08, 0], { scale: [0.14, 0.07, 0.1] });
    for (const x of [-1, 1]) {
      s.add(bead, main, [x * 0.17, 0.12, 0.08], { scale: [0.06, 0.06, 0.05] });
      for (const z of [-0.06, 0]) s.add(rod(0.012, 0.012, 0.12, 4), sub, [x * 0.16, 0.04, z], { rotate: [0, 0, x * 1] });
    }
    eyes(s, 0.04, 0.16, 0.06);
  },
  slug(s, { main, sub }) {
    s.add(ball, main, [0, 0.05, 0], { scale: [0.08, 0.06, 0.18] });
    for (const x of [-1, 1]) s.add(rod(0.008, 0.02, 0.09, 5), sub, [x * 0.04, 0.13, 0.11]);
    for (const [x, z] of [[0.02, -0.02], [-0.03, -0.09], [0.03, -0.12]]) s.add(bead, sub, [x, 0.11, z], { scale: [0.03, 0.025, 0.03] });
    eyes(s, 0.03, 0.07, 0.17);
  },
  urchin(s, { main, sub }) {
    s.add(ball, main, [0, 0.1, 0], { scale: [0.1, 0.09, 0.1] });
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      const tilt = 0.25 + (i / 16) * 1.3;
      const out = [Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a)];
      s.add(bead, sub, [out[0] * 0.16, 0.1 + out[1] * 0.14, out[2] * 0.16], { scale: [0.018, 0.018, 0.018] });
    }
    eyes(s, 0.035, 0.11, 0.1);
  },
};

function creatureGeometry(id) {
  const { look } = tideOf(id);
  const s = new Sculpture();
  CREATURE_SHAPES[look.shape](s, look);
  return s.geometry();
}

/** 見つけたときに、頭の上に見せる形。 */
export function tideModel(id) {
  const group = new THREE.Group();
  place(creatureGeometry(id), group);
  return group;
}

/** 1つの池の生き物をまとめた形。原点は池の中心で、隠れるときは丸ごと沈める。 */
export function poolCreatures({ r, creatures }) {
  const group = new THREE.Group();
  place(mergeGeometries(creatures.map((id, i) => {
    const a = (i / creatures.length) * Math.PI * 2 + 0.6;
    return creatureGeometry(id).rotateY(i * 2.1).translate(Math.cos(a) * r * 0.5, 0, Math.sin(a) * r * 0.5);
  })), group).castShadow = false;
  return group;
}

const SNACK_SHAPES = {
  kakigori(s) {
    s.add(rod(0.11, 0.07, 0.1, 12), "#62b8d8");
    s.add(ball, "#eef9ff", [0, 0.1, 0], { scale: [0.11, 0.11, 0.11] });
    s.add(bead, "#ff6f91", [0, 0.2, 0], { scale: [0.075, 0.04, 0.075] });
  },
  corn(s) {
    s.add(rod(0.055, 0.065, 0.24, 9), "#f2c14e", [0, 0.06, 0], { rotate: [0, 0, 1.2] });
    s.add(rod(0.014, 0.014, 0.12, 5), DARK_WOOD, [0.15, 0.0, 0], { rotate: [0, 0, 1.2] });
  },
  yakisoba(s) {
    s.add(lathe([[0, 0], [0.12, 0], [0.17, 0.05]], 14), "#ffffff");
    s.add(ball, "#b9743a", [0, 0.05, 0], { scale: [0.12, 0.05, 0.12] });
    s.add(bead, "#7fbf6a", [0.04, 0.1, 0.02], { scale: [0.04, 0.02, 0.04] });
    s.add(bead, "#e8453c", [-0.05, 0.1, 0], { scale: [0.035, 0.02, 0.035] });
  },
};

export function snackModel(id) {
  const s = new Sculpture();
  SNACK_SHAPES[id](s);
  const group = new THREE.Group();
  place(s.geometry(), group);
  return group;
}
