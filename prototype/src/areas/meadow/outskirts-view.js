// 広げた草原の外側の街並みの見た目。配置は outskirts.js が決める。
// 描く回数を抑えるため、同じ形は地区ごとにまとめて描き、建物は近くどうしを1つの形にする。
// 起動が延びるので、角の丸い箱は使わず、部品の形は1つを使い回す。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { coarseOf, rememberCoarse } from "../../coarse.js";
import { HALF_SIZE, outward, PASSAGE_LENGTH, PASSAGE_ROAD_HALF, SIDES } from "../../layout.js";
import { PASSAGE_HALF } from "../../scenery.js";
import { InkMaterial } from "../../materials.js";
import { flat, growGrass, puddle, ribbon } from "../../props/ground.js";
import { glowDisc, litPane } from "../../props/night.js";
import { DARK_WOOD, WOOD } from "../../props/shapes.js";
import { house, houseLights } from "../../props/things.js";
import { place, Sculpture, toon } from "../../style.js";
import { buildNooks } from "./nooks-view.js";
import { busStopSigns } from "./bus-view.js";
import { districtOf } from "./outskirts.js";
import { buildShopping } from "./shopping-view.js";
import { buildTower } from "./tower-view.js";

const WHITE = "#fffaf0";
const STONE = "#d6d3cb";

const cube = new THREE.BoxGeometry(1, 1, 1);
const puff = new THREE.IcosahedronGeometry(1, 1);
const pebble = new THREE.IcosahedronGeometry(1, 0);
const petal = new THREE.OctahedronGeometry(1);
const post = new THREE.CylinderGeometry(1, 1, 1, 6);
const spike = new THREE.ConeGeometry(1, 1, 6);
const tent = new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4);

const block = (s, color, size, at, rotate) => s.add(cube, color, at, { scale: size, rotate });
const pole = (s, color, r, height, at, rotate) => s.add(post, color, at, { scale: [r, height, r], rotate });
const ball = (s, color, size, at) => s.add(puff, color, at, { scale: size });
const cone = (s, color, r, height, at, rotate) => s.add(spike, color, at, { scale: [r, height, r], rotate });
const roof = (s, color, width, height, at) => s.add(tent, color, at, { scale: [width, height, width] });

// 地区ごとに木と花の姿を変え、歩いていて今どこにいるか分かるようにする。葉の色は季節で塗り替わる色にそろえる
const TREES = {
  houses: (s) => {
    pole(s, DARK_WOOD, 0.14, 1.3, [0, 0.65, 0]);
    ball(s, "#9cc487", [0.8, 0.75, 0.8], [0, 1.85, 0]);
    ball(s, "#aecb8e", [0.5, 0.48, 0.5], [0.15, 2.5, 0.1]);
  },
  park: (s) => {
    pole(s, DARK_WOOD, 0.15, 1.4, [0, 0.7, 0]);
    ball(s, "#f4bccb", [0.95, 0.62, 0.95], [0, 1.85, 0]);
    ball(s, "#f9d3dc", [0.62, 0.5, 0.62], [-0.15, 2.35, 0.1]);
  },
  water: (s) => {
    pole(s, DARK_WOOD, 0.13, 1.8, [0, 0.9, 0]);
    ball(s, "#b8d298", [0.62, 0.55, 0.62], [0, 2.3, 0]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ball(s, "#a9cd8d", [0.2, 0.7, 0.2], [Math.cos(a) * 0.6, 1.75, Math.sin(a) * 0.6]);
    }
  },
  farm: (s) => {
    pole(s, DARK_WOOD, 0.16, 1, [0, 0.5, 0]);
    ball(s, "#a3c384", [0.95, 0.85, 0.95], [0, 1.6, 0]);
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4;
      s.add(pebble, "#f59a45", [Math.cos(a) * 0.84, 1.45 + (i % 3) * 0.25, Math.sin(a) * 0.84], { scale: [0.14, 0.14, 0.14] });
    }
  },
};

const BLOOMS = {
  houses: ["#f59aae", "#ffffff"],
  park: ["#ffd65c", "#b7a1e0"],
  water: ["#8f8fe0", "#ffffff"],
  farm: ["#ffd24d", "#f5a35c"],
};

function flowerTuft([main, other]) {
  const s = new Sculpture();
  s.add(pebble, "#a3c384", [0, 0.05, 0], { scale: [0.4, 0.14, 0.4] });
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4;
    const r = 0.1 + (i % 3) * 0.11;
    s.add(petal, i % 3 ? main : other, [Math.cos(a) * r, 0.24 + (i % 2) * 0.07, Math.sin(a) * r], { scale: [0.08, 0.06, 0.08] });
  }
  return s.geometry();
}

const shape = (build) => {
  const s = new Sculpture();
  build(s);
  return s.geometry();
};

const pose = new THREE.Object3D();
function matrixOf({ x, y = 0, z, turn = 0, size = 1 }) {
  pose.position.set(x, y, z);
  pose.rotation.set(0, turn, 0);
  pose.scale.setScalar(size);
  pose.updateMatrix();
  return pose.matrix.clone();
}

/**
 * 同じ形を spots の場所にまとめて描く。ink を渡すと輪郭線を付ける。
 * @param {THREE.Object3D} scene
 * @param {THREE.BufferGeometry} geometry
 * @param {{ x: number, z: number, turn?: number, size?: number }[]} spots
 * @param {{ ink?: string, shadow?: boolean }} [options]
 */
function scatterShape(scene, geometry, spots, { ink, shadow = false } = {}) {
  if (!spots.length) return;
  const mesh = new THREE.InstancedMesh(geometry, toon({ vertexColors: true }), spots.length);
  spots.forEach((spot, i) => mesh.setMatrixAt(i, matrixOf(spot)));
  mesh.computeBoundingSphere();
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  scene.add(mesh);
  if (!ink) return;
  const line = new THREE.InstancedMesh(geometry, new InkMaterial(ink), spots.length);
  line.instanceMatrix = mesh.instanceMatrix;
  line.boundingSphere = mesh.boundingSphere;
  scene.add(line);
}

/** 置き場所の違う形を1つにまとめる。items は [形, 行列] の並び。遠くで使う粗い形も引き継ぐ。 */
function joined(items) {
  const merge = (pick) => {
    const merged = mergeGeometries(items.map(([geometry, matrix]) => new THREE.BufferGeometry().copy(pick(geometry)).applyMatrix4(matrix)));
    merged.computeBoundingSphere();
    return merged;
  };
  const merged = merge((geometry) => geometry);
  rememberCoarse(merged, () => merge((geometry) => coarseOf(geometry) ?? geometry));
  return merged;
}

/**
 * 地区ごとに分ける。古い端末に無いので、Object.groupBy は使わない。
 * @template {{ x: number, z: number }} T
 * @param {T[]} spots
 */
function byDistrict(spots) {
  /** @type {Map<string, T[]>} */
  const groups = new Map();
  for (const spot of spots) {
    const id = districtOf(spot);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(spot);
  }
  return groups;
}

/** 粗い形への差し替えと半透明化が効くよう、近い家だけを1つの組にする。 */
function neighbours(houses) {
  const groups = [];
  for (const spot of houses) {
    const group = groups.find(([first]) => Math.hypot(first.x - spot.x, first.z - spot.z) < 7);
    if (group) group.push(spot);
    else groups.push([spot]);
  }
  return groups;
}

function* houses(spots, scene) {
  const shapes = new Map();
  const shapeOf = (color) => shapes.get(color) ?? shapes.set(color, house({ color })).get(color);
  const panes = houseLights().geometry;
  const meshes = [];
  for (const group of neighbours(spots)) {
    const matrices = group.map(({ x, z, face }) => matrixOf({ x, z, turn: face }));
    const mesh = place(joined(group.map(({ color }, i) => [shapeOf(color), matrices[i]])), scene);
    mesh.add(litPane(mergeGeometries(matrices.map((matrix) => panes.clone().applyMatrix4(matrix)))));
    meshes.push(mesh);
    yield;
  }
  return meshes;
}

// 大きな建物。正面は +Z
const BUILDINGS = {
  gazebo: (s) => {
    for (const x of [-1.5, 1.5]) for (const z of [-1.5, 1.5]) pole(s, WHITE, 0.14, 2.4, [x, 1.2, z]);
    roof(s, "#8fc3e6", 2.9, 1.3, [0, 3.05, 0]);
    ball(s, "#ffd65c", [0.18, 0.18, 0.18], [0, 3.8, 0]);
    block(s, "#eadfb4", [3.6, 0.08, 3.6], [0, 0.04, 0]);
  },
  mill: (s) => {
    block(s, "#fbf3df", [2.4, 2.2, 2.2], [0, 1.1, 0]);
    roof(s, "#6fae97", 2.1, 1.4, [0, 2.9, 0]);
    block(s, DARK_WOOD, [0.7, 1.2, 0.08], [-0.55, 0.6, 1.12]);
    // 水車
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      block(s, WOOD, [0.1, 0.34, 0.5], [1.32, 1 + Math.cos(a) * 0.85, Math.sin(a) * 0.85], [a, 0, 0]);
      block(s, DARK_WOOD, [0.08, 0.85, 0.08], [1.3, 1 + Math.cos(a) * 0.42, Math.sin(a) * 0.42], [a, 0, 0]);
    }
  },
  barn: (s) => {
    block(s, "#e9765f", [3.4, 2.2, 2.6], [0, 1.1, 0]);
    pole(s, "#a85a4a", 1.5, 3.6, [0, 2.2, 0], [0, 0, Math.PI / 2]);
    block(s, WHITE, [1.3, 1.6, 0.08], [0, 0.8, 1.32]);
    for (const turn of [0.9, -0.9]) block(s, "#e9765f", [0.1, 1.9, 0.06], [0, 0.8, 1.37], [0, 0, turn]);
  },
  windmill: (s) => {
    s.add(new THREE.CylinderGeometry(0.7, 1.35, 5.4, 10), "#fbf3df", [0, 2.7, 0]);
    cone(s, "#e98a7a", 1, 1.2, [0, 6, 0]);
    block(s, DARK_WOOD, [0.6, 1, 0.3], [0, 0.5, 1.2]);
    pole(s, DARK_WOOD, 0.18, 0.7, [0, 5.1, 0.9], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.5;
      block(s, WOOD, [0.1, 2.9, 0.08], [-Math.sin(a) * 1.45, 5.1 + Math.cos(a) * 1.45, 1.25], [0, 0, a]);
      block(s, WHITE, [0.55, 2.1, 0.04], [-Math.sin(a) * 1.75 + Math.cos(a) * 0.3, 5.1 + Math.cos(a) * 1.75 + Math.sin(a) * 0.3, 1.24], [0, 0, a]);
    }
  },
};
const WINDOWS = {
  mill: [[0.5, 1.3, 1.11, 0.55, 0.5]],
  barn: [[-1.15, 1.35, 1.31, 0.45, 0.45], [1.15, 1.35, 1.31, 0.45, 0.45]],
  windmill: [[0, 2.4, 1.11, 0.4, 0.5]],
};

// 小さな置物。地区ごとに1つの形にまとめ、描く手間のかかる影と輪郭線は付けない
const FURNITURE = {
  swing: (s) => {
    for (const x of [-1.4, 1.4]) pole(s, "#62c5d3", 0.1, 2.3, [x, 1.15, 0]);
    pole(s, "#62c5d3", 0.09, 2.9, [0, 2.3, 0], [0, 0, Math.PI / 2]);
    for (const x of [-0.55, 0.55]) {
      for (const dx of [-0.25, 0.25]) pole(s, "#8a7a6a", 0.02, 1.7, [x + dx, 1.45, 0]);
      block(s, "#f59aae", [0.65, 0.08, 0.3], [x, 0.58, 0]);
    }
  },
  slide: (s) => {
    block(s, "#ffd65c", [0.7, 0.1, 2.1], [0, 0.85, 0.35], [0.6, 0, 0]);
    block(s, "#e9765f", [0.8, 0.1, 0.7], [0, 1.45, -0.85]);
    for (const x of [-0.35, 0.35]) pole(s, "#e9765f", 0.07, 2, [x, 1, -1.15]);
    for (let i = 1; i < 5; i++) block(s, WOOD, [0.7, 0.07, 0.14], [0, i * 0.3, -1.2]);
  },
  bench: (s) => {
    block(s, WOOD, [1.4, 0.12, 0.5], [0, 0.45, 0]);
    block(s, WOOD, [1.4, 0.4, 0.1], [0, 0.82, -0.24]);
    for (const x of [-0.55, 0.55]) block(s, DARK_WOOD, [0.12, 0.45, 0.45], [x, 0.22, 0]);
  },
  scarecrow: (s) => {
    pole(s, WOOD, 0.08, 1.7, [0, 0.85, 0]);
    block(s, "#8fa8dc", [0.6, 0.6, 0.3], [0, 1.15, 0]);
    pole(s, WOOD, 0.06, 1.5, [0, 1.35, 0], [0, 0, Math.PI / 2]);
    ball(s, "#f6e3bf", [0.27, 0.27, 0.27], [0, 1.72, 0]);
    cone(s, "#e3ab5e", 0.5, 0.35, [0, 2.05, 0]);
  },
  hay: (s) => {
    pole(s, "#eac96f", 0.75, 1, [0, 0.75, 0], [Math.PI / 2, 0, 0]);
    for (const z of [-0.25, 0.25]) pole(s, "#cfa64f", 0.77, 0.08, [0, 0.75, z], [Math.PI / 2, 0, 0]);
  },
};

/** @param {{ kind: string, x: number, z: number, face?: number }[]} spots */
function props(spots, scene) {
  const big = spots.filter(({ kind }) => BUILDINGS[kind]).map(({ kind, x, z, face = 0 }) => {
    const mesh = place(shape(BUILDINGS[kind]), scene, { x, z, turn: face });
    const panes = WINDOWS[kind]?.map(([px, py, pz, w, h]) => new THREE.PlaneGeometry(w, h).translate(px, py, pz));
    if (panes) mesh.add(litPane(mergeGeometries(panes)));
    return mesh;
  });
  const shapes = new Map();
  const shapeOf = (kind) => shapes.get(kind) ?? shapes.set(kind, shape(FURNITURE[kind])).get(kind);
  for (const [, group] of byDistrict(spots.filter(({ kind }) => FURNITURE[kind]))) {
    place(joined(group.map(({ kind, x, z, face = 0 }) => [shapeOf(kind), matrixOf({ x, z, turn: face })])), scene, { ink: "" }).castShadow = false;
  }
  return big;
}

/** 夜に灯る玉と、足元の明かり。昼は描かれない。 */
function lights(spots, scene, { height, size, night, day, reach }) {
  const bulbs = mergeGeometries(spots.map(({ x, z }) => new THREE.IcosahedronGeometry(size, 1).translate(x, height, z)));
  scene.add(litPane(bulbs, night, day));
  if (!reach) return;
  const pool = glowDisc(reach, reach);
  pool.geometry = /** @type {any} */ (mergeGeometries(spots.map(({ x, z }) => pool.geometry.clone().translate(x, 0.05, z))));
  scene.add(pool);
}

function lamps(outskirts, scene) {
  const streetPost = shape((s) => {
    pole(s, "#6f7f8a", 0.08, 2.5, [0, 1.25, 0]);
    cone(s, "#5b6b76", 0.34, 0.24, [0, 2.86, 0]);
  });
  scatterShape(scene, streetPost, outskirts.lamps);
  lights(outskirts.lamps, scene, { height: 2.63, size: 0.17, night: "#ffdf8a", day: "#f4efe0", reach: 2.2 });
  const lantern = shape((s) => {
    pole(s, STONE, 0.12, 0.6, [0, 0.3, 0]);
    block(s, STONE, [0.46, 0.08, 0.46], [0, 0.62, 0]);
    roof(s, "#a99fb4", 0.42, 0.26, [0, 1.07, 0]);
  });
  scatterShape(scene, lantern, outskirts.lanterns);
  lights(outskirts.lanterns, scene, { height: 0.8, size: 0.16, night: "#ffc46b", day: "#efe6cf", reach: 1.4 });
}

/** 畑の土と、並んだ作物。畑ごとに育てる物を変える。 */
function fields(boxes, scene) {
  const crops = [
    (s) => {
      for (const x of [-0.16, 0.16]) cone(s, "#9cc487", 0.12, 0.45, [x, 0.22, 0], [0, 0, -x]);
      ball(s, "#f5893c", [0.13, 0.11, 0.13], [0, 0.07, 0]);
    },
    (s) => {
      ball(s, "#b8d298", [0.34, 0.26, 0.34], [0, 0.18, 0]);
      ball(s, "#d5e8b4", [0.2, 0.2, 0.2], [0, 0.36, 0]);
    },
    (s) => {
      pole(s, "#7fae70", 0.04, 0.8, [0, 0.4, 0]);
      s.add(petal, "#ffd24d", [0, 0.86, 0], { scale: [0.3, 0.12, 0.3] });
      ball(s, "#8a6242", [0.1, 0.1, 0.1], [0, 0.9, 0]);
    },
  ];
  boxes.forEach(({ minX, maxX, minZ, maxZ }, k) => {
    const soil = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ).rotateX(-Math.PI / 2).translate((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    flat(soil, "#c9a679", 0.009, scene);
    const upright = maxZ - minZ > maxX - minX;
    const [long, short] = upright ? [maxZ - minZ, maxX - minX] : [maxX - minX, maxZ - minZ];
    const rows = Math.floor(short / 1.3);
    const each = Math.floor(long / 0.95);
    const spots = [];
    for (let row = 0; row < rows; row++) {
      const across = (row + 0.5) * (short / rows);
      const ridge = upright
        ? new THREE.PlaneGeometry(0.62, long - 0.3).rotateX(-Math.PI / 2).translate(minX + across, 0, (minZ + maxZ) / 2)
        : new THREE.PlaneGeometry(long - 0.3, 0.62).rotateX(-Math.PI / 2).translate((minX + maxX) / 2, 0, minZ + across);
      flat(ridge, "#a9825c", 0.012, scene);
      for (let i = 0; i < each; i++) {
        const along = (i + 0.5) * (long / each);
        spots.push({ x: upright ? minX + across : minX + along, z: upright ? minZ + along : minZ + across, turn: (i + row) * 1.9 });
      }
    }
    scatterShape(scene, shape(crops[k % crops.length]), spots);
  });
}

function reeds(ponds, scene) {
  const reed = shape((s) => {
    for (const [x, z, h] of [[0, 0, 0.9], [0.14, 0.06, 0.65], [-0.12, 0.08, 0.75]]) {
      cone(s, "#8fbf7a", 0.05, h, [x, h / 2, z]);
    }
    pole(s, "#a06f47", 0.05, 0.2, [0, 0.86, 0]);
  });
  const spots = ponds.flatMap(({ x, z, rx, rz }, k) => Array.from({ length: 14 }, (_, i) => {
    const a = i * 0.45 + k * 2 + (i > 6 ? 1.6 : 0);
    return { x: x + Math.cos(a) * (rx + 0.25), z: z + Math.sin(a) * (rz + 0.25), turn: i, size: 0.8 + (i % 3) * 0.18 };
  }));
  scatterShape(scene, reed, spots);
}

const THEMES = {
  // 野原：背の高い草むらと干し草
  field: { ground: "#b3cf7f", shapes: [
    (s) => { for (let i = 0; i < 7; i++) cone(s, i % 2 ? "#9dbd63" : "#c6d27c", 0.18, 1.8 + (i % 3) * 0.4, [Math.cos(i * 2.4) * 0.45, 0.95, Math.sin(i * 2.4) * 0.45]); },
    FURNITURE.hay,
  ] },
  // お祭り：ちょうちんの柱と旗
  festival: { ground: "#ead6b0", shapes: [
    (s) => {
      pole(s, "#e9765f", 0.09, 3, [0, 1.5, 0]);
      block(s, DARK_WOOD, [0.9, 0.08, 0.08], [0, 2.9, 0]);
      for (const x of [-0.42, 0.42]) ball(s, "#ff8f6b", [0.22, 0.3, 0.22], [x, 2.5, 0]);
    },
    (s) => {
      pole(s, WOOD, 0.07, 2.6, [0, 1.3, 0]);
      ["#f59aae", "#8fc9ea", "#ffd65c"].forEach((color, i) => cone(s, color, 0.24, 0.55, [0.3, 2.45 - i * 0.55, 0], [0, 0, -Math.PI / 2]));
    },
  ] },
  // 大きな森：背の高い木ときのこ
  forest: { ground: "#9dbd84", shapes: [
    (s) => {
      pole(s, DARK_WOOD, 0.2, 1.2, [0, 0.6, 0]);
      [[1.3, 1.8, 1.7], [1, 1.6, 2.7], [0.7, 1.3, 3.6]].forEach(([r, h, y]) => cone(s, "#6f9a72", r, h, [0, y, 0]));
    },
    (s) => {
      pole(s, WHITE, 0.16, 0.6, [0, 0.3, 0]);
      cone(s, "#e8786a", 0.55, 0.45, [0, 0.8, 0]);
      pole(s, WHITE, 0.09, 0.35, [0.55, 0.17, 0.2]);
      cone(s, "#f5a35c", 0.3, 0.26, [0.55, 0.45, 0.2]);
    },
  ] },
  // 海辺：やしの木と日傘
  beach: { ground: "#f6e6bd", shapes: [
    (s) => {
      for (let i = 0; i < 4; i++) pole(s, i % 2 ? "#c79a68" : "#b98a5a", 0.14, 0.75, [i * i * 0.05, 0.35 + i * 0.7, 0], [0, 0, -i * 0.12]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        s.add(puff, i % 2 ? "#7fbf6a" : "#94cc72", [0.45 + Math.cos(a) * 0.7, 2.85, -Math.sin(a) * 0.7], { scale: [0.85, 0.08, 0.24], rotate: [0, a, 0] });
      }
    },
    (s) => {
      pole(s, WHITE, 0.06, 1.8, [0, 0.9, 0]);
      cone(s, "#62c5d3", 1.1, 0.5, [0, 1.9, 0]);
      ball(s, "#ffd3dc", [0.22, 0.14, 0.22], [0.8, 0.12, 0.5]);
    },
  ] },
};

/** 通路の両脇と道の先に、となりのエリアの物を少しずつ増やす。 */
function transitions(spots, scene) {
  for (const [name, { ground, shapes }] of Object.entries(THEMES)) {
    const own = spots.filter(({ theme }) => theme === name);
    shapes.forEach((build, i) => scatterShape(scene, shape(build), own.filter((_, k) => (k >> 1) % 2 === i)
      .map(({ x, z, size, t }, k) => ({ x, z, size, turn: t * 9 + k }))));
    // 地面の色も、町から離れるほど広く、となりのエリアの色にする
    for (const { x, z, t, edge } of own) flat(puddle({ x, z, rx: 1.4 + t * 2.2, rz: 1.4 + t * 2.2 }, 0.14, t * 7 + edge), ground, 0.0065 + t * 0.001, scene);
  }
  // 歩ける所にも、同じ色を道の両脇へ少しずつ敷く
  for (const { side, theme } of spots.filter(({ t, edge }) => t === 0 && edge === 1)) {
    for (let i = 0; i < 6; i++) {
      for (const edge of [-1, 1]) {
        const at = outward(side, 48 + i * 2.2, edge * (PASSAGE_ROAD_HALF + 0.9));
        const r = 0.35 + i * 0.16;
        flat(puddle({ ...at, rx: r, rz: r }, 0.16, i + edge), THEMES[theme].ground, 0.0105, scene);
      }
    }
  }
}

const slab = ({ minX, maxX, minZ, maxZ }) =>
  new THREE.PlaneGeometry(maxX - minX, maxZ - minZ).rotateX(-Math.PI / 2).translate((minX + maxX) / 2, 0, (minZ + maxZ) / 2);

/** 駐車場と、あとで建てる所のつなぎの飾り。飾りは歩いて通れるので、建てるときに外すだけでよい。 */
function openSpaces(outskirts, scene) {
  const { lots, flowerbeds, reserved } = outskirts;
  for (const lot of lots) {
    flat(slab(lot), "#ddd6c6", 0.0125, scene, 0.5);
    for (let x = lot.minX + 0.4; x < lot.maxX; x += 2.7) {
      flat(slab({ minX: x, maxX: x + 0.14, minZ: lot.minZ + 0.5, maxZ: lot.minZ + 3.8 }), WHITE, 0.0135, scene, 0.5);
    }
  }
  const { shopping, tower, busStops, boulevard, alleys } = reserved;
  flat(slab(shopping), "#ead9ae", 0.0115, scene, 0.5);
  for (const { x, z, r } of flowerbeds) flat(puddle({ x, z, rx: r, rz: r }, 0.05), "#cfae86", 0.0118, scene);
  flat(puddle({ ...tower, rx: tower.r, rz: tower.r }, 0.03), "#ead9ae", 0.0118, scene);
  for (const { x, z } of busStops) flat(puddle({ x, z, rx: 1.3, rz: 1.3 }, 0.03), "#d8d2c4", 0.0128, scene, 0.5);
  for (const { minX, maxX, minZ, maxZ } of Object.values(alleys)) {
    const upright = maxZ - minZ > maxX - minX;
    const long = upright ? maxZ - minZ : maxX - minX;
    for (let i = 0; i < long / 1.1; i++) {
      const at = upright ? { x: (minX + maxX) / 2 + (i % 2) * 0.2, z: minZ + 0.6 + i * 1.1 }
        : { x: minX + 0.6 + i * 1.1, z: (minZ + maxZ) / 2 + (i % 2) * 0.2 };
      flat(puddle({ ...at, rx: 0.45, rz: 0.45 }, 0.1, i), STONE, 0.0122, scene, 0.6);
    }
  }
  // 大通りになる直線の、中央の点線
  for (let x = boulevard.from.x + 2; x < boulevard.to.x; x += 3.4) {
    if (Math.abs(x - boulevard.junction.x) < 4) continue;
    flat(slab({ minX: x, maxX: x + 1.6, minZ: boulevard.from.z - 0.08, maxZ: boulevard.from.z + 0.08 }), WHITE, 0.021, scene, 0.5);
  }

  const ring = (center, r, count) => Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    return { x: center.x + Math.cos(a) * r, z: center.z + Math.sin(a) * r, turn: i };
  });
  const beds = [
    ...flowerbeds.flatMap((bed) => [...ring(bed, bed.r - 0.4, Math.round(bed.r * 6)), ...ring(bed, bed.r - 1.2, Math.round(bed.r * 3))]),
    ...[2.9, -2.9].flatMap((side) => Array.from({ length: 26 }, (_, i) => ({ x: boulevard.from.x + 2 + i * 2.9, z: boulevard.from.z + side * 1.35, turn: i }))
      .filter(({ x }) => Math.abs(x - boulevard.junction.x) > 4.5)),
  ];
  scatterShape(scene, flowerTuft(["#f59aae", "#ffd65c"]), beds);
}

/**
 * 町全体の下の草地（town/build.js）は影を受けないので、外れでも車とキャラの影が出るように、同じ色の地面を重ねる。
 * 草地そのものに影を受けさせると、遠い丘の下まで影を調べることになるので、歩ける範囲だけにする。
 */
function shadowGround(half, scene) {
  flat(slab({ minX: -half, maxX: half, minZ: -half, maxZ: half }), "#cbe0a2", 0.0015, scene);
  for (const side of Object.keys(SIDES)) {
    const [a, b] = [outward(side, half, -PASSAGE_HALF), outward(side, half + PASSAGE_LENGTH, PASSAGE_HALF)];
    flat(slab({ minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z) }), "#cbe0a2", 0.0015, scene);
  }
}

/** 外側の街並みを置き、キャラクターを隠したら半透明にする物を返す。 */
export function* buildOutskirts(area, scene) {
  const { outskirts } = area;
  const outside = (p) => Math.max(Math.abs(p.x), Math.abs(p.z)) > HALF_SIZE - 2;
  shadowGround(area.half, scene);
  const paved = [...outskirts.fields, ...outskirts.lots, outskirts.reserved.shopping];
  const patches = Math.round((area.half / HALF_SIZE) ** 2 * 30);
  for (let i = 0; i < patches; i++) {
    const a = i * 2.39996;
    const r = area.half * Math.sqrt((i + 0.5) / patches);
    const size = 1.8 + (i % 5) * 0.6;
    const spot = { x: Math.cos(a) * r, z: Math.sin(a) * r, rx: size * 1.4, rz: size };
    if (outside(spot)) flat(puddle(spot, 0.1, i), i % 3 ? "#bfd894" : "#d8e8b4", 0.003 + (i % 3) * 0.0015, scene);
  }
  yield;
  // いまの草原の草の生え方を変えないよう、外側だけに別に生やす
  const grows = (p) => outside(p) && !paved.some(({ minX, maxX, minZ, maxZ }) => p.x > minX && p.x < maxX && p.z > minZ && p.z < maxZ);
  growGrass(area, scene, grows, { reach: area.half - 3, tufts: Math.round(area.half * 30), daisies: 0 });
  yield;

  flat(ribbon(outskirts.creek, 0.95, 0.2), "#7fa6a0", 0.0112, scene, 0);
  flat(ribbon(outskirts.creek, 0.7, 0.15), "#9fd8e6", 0.0116, scene, 0);
  openSpaces(outskirts, scene);
  yield;
  fields(outskirts.fields, scene);
  reeds(outskirts.ponds, scene);
  yield;
  for (const [district, group] of byDistrict(outskirts.trees)) {
    scatterShape(scene, shape(TREES[district]), group, { ink: "#6f8f5c", shadow: true });
    yield;
  }
  for (const [district, group] of byDistrict(outskirts.flowers)) scatterShape(scene, flowerTuft(BLOOMS[district]), group);
  yield;
  lamps(outskirts, scene);
  busStopSigns(outskirts.reserved.busStops, scene);
  // 森への通路は川をまたぐので、飾りが水の中に立たないようにする
  transitions(outskirts.transitions.filter((spot) => !(area.toRiver?.(spot) < 1.5)), scene);
  yield;
  const tall = [...(yield* houses(outskirts.houses, scene)), ...props(outskirts.props, scene)];
  yield;
  tall.push(...(yield* buildShopping(scene)));
  yield;
  tall.push(...buildTower(outskirts.reserved.tower, scene));
  yield;
  return [...tall, ...buildNooks(scene)];
}
