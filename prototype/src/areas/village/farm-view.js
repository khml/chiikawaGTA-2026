// 広げた里の畑、石がま、小物の見た目。配置は farm-plan.ts が決める。
// 描く回数を増やさないよう、小物は1つの形に、花と茶の木は種類ごとに1回で描く。
import * as THREE from "three";
import { flat, puddle } from "../../props/ground.js";
import { glowDisc, litPane } from "../../props/night.js";
import { bead, DARK_WOOD, rod, WOOD } from "../../props/shapes.js";
import { place, Sculpture } from "../../style.js";
import { GARDEN, OVEN, PROPS, TEA } from "./farm-plan.ts";

const STONE = "#d6d3cb";
const BRICK = "#d98d6c";
const STRAW = "#e8c873";
const cube = new THREE.BoxGeometry(1, 1, 1);
const puff = new THREE.SphereGeometry(1, 8, 6);

/** 花畑の色。里のほかの花と違い、冬も寒さに強い花が咲く。 */
export const GARDEN_COLORS = {
  spring: ["#f7a9c4", "#fff3c4"], summer: ["#ffd94f", "#7fb6e8"], autumn: ["#e07aa8", "#f29a4a"], winter: ["#d9546a", "#ffffff"],
};
const TEA_COLORS = { spring: "#b5dd72", summer: "#7fb85c", autumn: "#8aa956", winter: "#6f9468" };

const SHAPES = {
  hive(s, x, z) {
    s.add(cube, WOOD, [x, 0.2, z], { scale: [0.8, 0.12, 0.8] });
    for (const [y, r] of [[0.42, 0.42], [0.68, 0.38], [0.92, 0.28], [1.08, 0.15]]) s.add(puff, "#f2c14e", [x, y, z], { scale: [r, 0.17, r] });
    s.add(bead, DARK_WOOD, [x, 0.48, z + 0.38], { scale: [0.09, 0.09, 0.06] });
  },
  hay(s, x, z) {
    s.add(rod(0.85, 0.95, 1, 12), STRAW, [x, 0.5, z]);
    s.add(new THREE.ConeGeometry(0.98, 0.8, 12), "#dcb65c", [x, 1.38, z]);
  },
  tub(s, x, z) {
    s.add(rod(0.46, 0.38, 0.42, 10), WOOD, [x, 0.21, z]);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257;
      s.add(puff, ["#f7a9c4", "#fffaf0", "#ffd94f"][i % 3], [x + Math.cos(a) * 0.24, 0.52, z + Math.sin(a) * 0.24], { scale: [0.17, 0.14, 0.17] });
    }
  },
  table(s, x, z) {
    s.add(rod(0.68, 0.68, 0.09, 14), WOOD, [x, 0.62, z]);
    s.add(rod(0.1, 0.16, 0.58, 8), DARK_WOOD, [x, 0.3, z]);
    s.add(rod(0.26, 0.2, 0.1, 10), "#fffaf0", [x + 0.15, 0.71, z]);
    s.add(puff, "#e8b06a", [x + 0.15, 0.79, z], { scale: [0.2, 0.1, 0.15] });
  },
};

function props(scene) {
  const s = new Sculpture();
  for (const { kind, x, z } of PROPS) SHAPES[kind](s, x, z);
  return place(s.geometry(), scene);
}

/** 石がま。焼き口は+Z側。 */
function oven(scene) {
  const s = new Sculpture();
  s.add(cube, STONE, [0, 0.3, 0], { scale: [2.2, 0.6, 1.9] });
  s.add(puff, BRICK, [0, 0.75, 0], { scale: [1.05, 0.95, 0.9] });
  s.add(cube, STONE, [0, 0.62, 0.95], { scale: [1.2, 0.1, 0.4] });
  s.add(new THREE.TorusGeometry(0.4, 0.1, 6, 12, Math.PI), "#b76f52", [0, 0.72, 0.8]);
  s.add(new THREE.CircleGeometry(0.4, 14, 0, Math.PI), "#4b3426", [0, 0.72, 0.86]);
  s.add(rod(0.18, 0.22, 1, 8), BRICK, [0, 1.95, -0.3]);
  s.add(rod(0.26, 0.26, 0.12, 8), STONE, [0, 2.45, -0.3]);
  s.add(rod(0.03, 0.03, 1.7, 5), WOOD, [1.25, 0.85, 0.5], { rotate: [0.25, 0, 0.1] });
  const mesh = place(s.geometry(), scene, { x: OVEN.x, z: OVEN.z, turn: OVEN.face });
  const fire = litPane(new THREE.CircleGeometry(0.32, 12, 0, Math.PI).translate(0, 0.73, 0.88), "#ff9a4a", "#8a4a32");
  fire.raycast = () => {};
  mesh.add(fire);
  const glow = glowDisc(1.8, 1.8, "#6b3f1c");
  glow.position.set(OVEN.x + Math.sin(OVEN.face) * 1.4, 0.06, OVEN.z + Math.cos(OVEN.face) * 1.4);
  scene.add(glow);
  return mesh;
}

/** 畑の中へ、列にそって同じ間隔で置く。 */
function rowsIn({ minX, maxX, minZ, maxZ }, along, across) {
  const spots = [];
  for (let x = minX + 0.5; x <= maxX - 0.3; x += along) {
    for (let z = minZ + 0.5; z <= maxZ - 0.3; z += across) spots.push({ x, z, turn: x * 7 + z * 3, size: 0.9 + ((spots.length * 7) % 5) * 0.07 });
  }
  return spots;
}

function flowerShape() {
  const s = new Sculpture();
  for (const [x, y, z] of [[0, 0.42, 0], [0.24, 0.32, 0.12], [-0.18, 0.34, 0.2], [0.04, 0.3, -0.24]]) {
    s.add(new THREE.OctahedronGeometry(1), "#ffffff", [x, y, z], { scale: [0.15, 0.11, 0.15] });
  }
  return s.geometry();
}

/** scatter は、同じ形をまとめて描く関数。季節を渡すと畑の色を替える関数を返す。 */
export function buildFarm(scene, scatter) {
  const field = ({ minX, maxX, minZ, maxZ }, color) => flat(puddle({
    x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, rx: (maxX - minX) / 2 + 1, rz: (maxZ - minZ) / 2 + 1,
  }, 0.03, 1), color, 0.007, scene);
  field(GARDEN, "#cfe0a0");
  field(TEA, "#cdb98c");
  const blooms = rowsIn(GARDEN, 0.95, 0.9);
  const beds = [0, 1].map((k) => scatter(flowerShape(), blooms.filter(({ x }) => Math.floor((x - GARDEN.minX) / 2.85) % 2 === k), scene));
  // 葉は季節の色をかけると茶色くにごるので、花と分けて描く
  scatter(new Sculpture().add(new THREE.OctahedronGeometry(1), "#8fb86a", [0, 0.1, 0], { scale: [0.3, 0.2, 0.3] }).geometry(), blooms, scene);
  const bush = new Sculpture().add(puff, "#ffffff", [0, 0.2, 0], { scale: [0.55, 0.32, 0.85] });
  const tea = scatter(bush.geometry(), rowsIn(TEA, 1.7, 1.25).map((spot) => ({ ...spot, turn: 0 })), scene);
  const solid = [props(scene), oven(scene)];
  return {
    solid,
    season(name) {
      beds.forEach((mesh, k) => mesh.material.color.set(GARDEN_COLORS[name][k]));
      tea.material.color.set(TEA_COLORS[name]);
    },
  };
}
