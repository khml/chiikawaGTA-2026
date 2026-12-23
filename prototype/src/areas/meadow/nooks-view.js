// 路地の塀と、隠れた場所の目印の見た目。配置は nooks.ts が決める。生き物も物も独自の意匠。
import * as THREE from "three";
import { flat, puddle } from "../../props/ground.js";
import { DARK_WOOD, WOOD } from "../../props/shapes.js";
import { place, Sculpture } from "../../style.js";
import { NOOKS, WALL_HEIGHT, WALLS } from "./nooks.ts";

const cube = new THREE.BoxGeometry(1, 1, 1);
const puff = new THREE.IcosahedronGeometry(1, 1);
const post = new THREE.CylinderGeometry(1, 1, 1, 8);
const spike = new THREE.ConeGeometry(1, 1, 6);

const block = (s, color, size, at, rotate) => s.add(cube, color, at, { scale: size, rotate });
const ball = (s, color, size, at, rotate) => s.add(puff, color, at, { scale: size, rotate });
const pole = (s, color, r, height, at, rotate) => s.add(post, color, at, { scale: [r, height, r], rotate });
const cone = (s, color, r, height, at, rotate) => s.add(spike, color, at, { scale: [r, height, r], rotate });
const around = (count, r, each) => {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    each(Math.cos(a) * r, Math.sin(a) * r, i);
  }
};

/** 塀の1区切り。along は長い向きの長さ、thick は厚み。長い向きを X にして作る。 */
const WALL_SHAPES = {
  picket(s, along, thick) {
    block(s, "#fffaf0", [along, 0.08, thick * 0.4], [0, 0.55, 0]);
    for (let x = -along / 2 + 0.15; x < along / 2; x += 0.3) block(s, "#fffaf0", [0.18, WALL_HEIGHT, thick * 0.6], [x, WALL_HEIGHT / 2, 0]);
  },
  hedge(s, along, thick) {
    block(s, "#8fbc72", [along, WALL_HEIGHT - 0.1, thick], [0, (WALL_HEIGHT - 0.1) / 2, 0]);
    for (let i = 0, x = -along / 2 + 0.25; x < along / 2; x += 0.45, i++) {
      ball(s, i % 2 ? "#9cc982" : "#85b36a", [0.3, 0.14, thick * 0.55], [x, WALL_HEIGHT - 0.14, 0]);
      if (i % 3 === 1) ball(s, "#ffd3dc", [0.07, 0.07, 0.07], [x, 0.55, thick * 0.55 * (i % 2 ? 1 : -1)]);
    }
  },
  plank(s, along, thick) {
    for (let i = 0, x = -along / 2 + 0.2; x < along / 2; x += 0.4, i++) {
      block(s, i % 2 ? WOOD : "#c99a68", [0.38, WALL_HEIGHT - (i % 3) * 0.05, thick * 0.7], [x, (WALL_HEIGHT - (i % 3) * 0.05) / 2, 0]);
    }
  },
  stone(s, along, thick) {
    for (let row = 0; row < 3; row++) {
      for (let x = -along / 2 + 0.2 + (row % 2) * 0.1; x < along / 2 - 0.1; x += 0.4) {
        ball(s, (row + Math.round(x * 5)) % 2 ? "#d6d3cb" : "#c3bfb4", [0.23, 0.17, thick * 0.62], [x, 0.14 + row * 0.29, 0]);
      }
    }
  },
};

/** まるく眠る生き物。色違いで並べる。 */
function loaf(s, [fur, stripe], x, z, turn, base = 0) {
  const at = (dx, y, dz) => [x + dx * Math.cos(turn) + dz * Math.sin(turn), base + y, z - dx * Math.sin(turn) + dz * Math.cos(turn)];
  const look = [0, turn, 0];
  ball(s, fur, [0.3, 0.2, 0.24], at(0, 0.2, 0), look);
  ball(s, fur, [0.18, 0.16, 0.15], at(-0.2, 0.33, 0.12), look);
  for (const dx of [-0.3, -0.1]) cone(s, fur, 0.065, 0.13, at(dx, 0.49, 0.12), look);
  for (const dx of [-0.26, -0.14]) block(s, "#4b3426", [0.06, 0.015, 0.02], at(dx, 0.34, 0.27), look);
  ball(s, "#f08a9a", [0.025, 0.018, 0.02], at(-0.2, 0.29, 0.275), look);
  for (const dx of [0.02, 0.16]) ball(s, stripe, [0.035, 0.13, 0.2], at(dx, 0.3, 0), look);
  ball(s, stripe, [0.2, 0.06, 0.07], at(0.2, 0.08, 0.2), look);
}

// 立っている飾りは、見つける子が立つ中心を空けて置く
const DECOR = {
  cats(s) {
    block(s, "#c99a68", [0.8, 0.3, 0.6], [0.9, 0.15, -0.5]);
    loaf(s, ["#c9b4e8", "#a98fd0"], -0.9, -0.3, 0.6);
    loaf(s, ["#ffd9a8", "#f0a860"], -0.1, -1.1, -0.2);
    loaf(s, ["#cdeee0", "#8fcdb4"], 0.9, -0.5, -0.7, 0.3);
    pole(s, "#8fc3e6", 0.18, 0.06, [0.4, 0.03, 0.6]);
    ball(s, "#f5a35c", [0.1, 0.03, 0.05], [0.4, 0.08, 0.6]);
  },
  garden(s) {
    for (const x of [-0.9, 0.9]) pole(s, "#fffaf0", 0.06, 1.4, [x, 0.7, -0.6]);
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI;
      ball(s, ["#f59aae", "#ffd65c", "#b7a1e0"][i % 3], [0.14, 0.14, 0.14], [Math.cos(a) * 0.9, 1.4 + Math.sin(a) * 0.45, -0.6]);
    }
    around(9, 1.2, (x, z, i) => {
      ball(s, "#a3c384", [0.2, 0.1, 0.2], [x, 0.08, z]);
      ball(s, i % 2 ? "#ffffff" : "#f59aae", [0.09, 0.08, 0.09], [x, 0.22, z]);
    });
  },
  laundry(s) {
    for (const z of [-1.2, 1.2]) pole(s, WOOD, 0.06, 1.3, [-0.4, 0.65, z]);
    block(s, DARK_WOOD, [0.02, 0.02, 2.4], [-0.4, 1.26, 0]);
    ["#ffffff", "#f3a6b4", "#8fc3e6", "#f5cd6b"].forEach((color, i) => block(s, color, [0.03, 0.45, 0.4], [-0.4, 1.02, -0.8 + i * 0.53]));
    pole(s, "#c99a68", 0.32, 0.3, [0.2, 0.15, -1.1]);
    ball(s, "#ffffff", [0.26, 0.14, 0.26], [0.2, 0.32, -1.1]);
  },
  pumpkin(s) {
    for (const [x, z, r] of [[-0.5, -0.4, 0.3], [-0.55, 0.35, 0.22], [0.9, -0.45, 0.2]]) {
      ball(s, "#f59a45", [r, r * 0.75, r], [x, r * 0.72, z]);
      pole(s, "#7a9c4c", 0.035, 0.14, [x, r * 1.5, z]);
    }
  },
  bridge(s) {
    // 歩いて渡れるよう、低い板だけにする
    for (let i = -4; i <= 4; i++) block(s, i % 2 ? WOOD : "#c99a68", [1.3, 0.07, 0.27], [0, 0.04, i * 0.29]);
    for (const x of [-0.7, 0.7]) {
      block(s, DARK_WOOD, [0.12, 0.14, 2.7], [x, 0.07, 0]);
      for (const z of [-1.3, 1.3]) ball(s, DARK_WOOD, [0.12, 0.16, 0.12], [x, 0.2, z]);
    }
  },
  windmill(s) {
    for (const [x, z, color] of /** @type {const} */ ([[-0.9, 0.3, "#f3a6b4"], [0.8, 0.6, "#8fc3e6"], [0.3, -1, "#f5cd6b"], [-0.4, 1.1, "#c3aee6"]])) {
      pole(s, "#fffaf0", 0.025, 0.8, [x, 0.4, z]);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        cone(s, color, 0.09, 0.26, [x + Math.cos(a) * 0.14, 0.82 + Math.sin(a) * 0.14, z], [0, 0, a - Math.PI / 2]);
      }
    }
  },
  barn(s) {
    ball(s, "#e8c872", [0.7, 0.2, 0.55], [-0.6, 0.12, -0.5]);
    for (const [x, color] of /** @type {const} */ ([[-0.8, "#8fc3e6"], [-0.35, "#f3a6b4"]])) {
      ball(s, color, [0.19, 0.18, 0.19], [x, 0.38, -0.5]);
      cone(s, "#f5a35c", 0.05, 0.1, [x, 0.37, -0.3], [Math.PI / 2, 0, 0]);
      for (const side of [-0.07, 0.07]) ball(s, "#4b3426", [0.025, 0.03, 0.02], [x + side, 0.43, -0.325]);
    }
    pole(s, "#e8c872", 0.35, 0.5, [0.9, 0.25, -0.6], [0, 0, Math.PI / 2]);
  },
  pond(s) {
    ball(s, "#8fbc72", [0.55, 0.12, 0.28], [-0.2, 0.1, 0.8]);
    pole(s, WOOD, 0.02, 0.7, [-0.2, 0.45, 0.8]);
    cone(s, "#fffaf0", 0.24, 0.45, [-0.05, 0.55, 0.8], [0, 0, -0.3]);
    for (const [x, z] of [[0.7, -0.3], [0.2, -0.9], [-0.7, -0.6]]) pole(s, "#d6d3cb", 0.24, 0.06, [x, 0.03, z]);
  },
  mushroom(s) {
    around(8, 1.15, (x, z, i) => {
      const tall = 0.18 + (i % 3) * 0.07;
      pole(s, "#fff3dc", 0.07, tall, [x, tall / 2, z]);
      ball(s, ["#f3a6b4", "#8fc3e6", "#f5cd6b", "#c3aee6"][i % 4], [0.2, 0.12, 0.2], [x, tall + 0.04, z]);
    });
  },
  pudding(s) {
    pole(s, WOOD, 0.42, 0.07, [-0.75, 0.38, -0.2]);
    pole(s, DARK_WOOD, 0.08, 0.36, [-0.75, 0.18, -0.2]);
    for (const [x, z, color] of [[-0.95, -0.3, "#f3a6b4"], [-0.6, -0.35, "#8fc3e6"], [-0.7, 0, "#f5cd6b"]]) pole(s, color, 0.09, 0.14, [x, 0.49, z]);
    for (const x of [-1.35, -0.15]) pole(s, "#e27f2b", 0.2, 0.24, [x, 0.12, -0.2]);
  },
  shopback(s) {
    block(s, "#c99a68", [0.75, 0.42, 0.5], [0, 0.21, -0.85]);
    for (const [x, color] of [[-0.2, "#8fe0d0"], [0.03, "#f3a6b4"], [0.23, "#fff1a0"]]) ball(s, color, [0.08, 0.07, 0.08], [x, 0.49, -0.85]);
    block(s, "#c99a68", [0.4, 0.4, 0.4], [-0.95, 0.2, -0.4], [0, 0.4, 0]);
    pole(s, WOOD, 0.03, 1.2, [0.7, 0.6, -0.8]);
    block(s, "#62c5d3", [0.45, 0.28, 0.03], [0.93, 1.04, -0.8]);
  },
  homeback(s) {
    for (const [x, z] of [[-0.85, -0.3], [0.85, -0.3]]) {
      pole(s, "#b9845a", 0.27, 0.3, [x, 0.15, z]);
      pole(s, "#e8c99a", 0.22, 0.02, [x, 0.31, z]);
    }
    ball(s, "#8fc3e6", [0.18, 0.15, 0.18], [-0.85, 0.46, -0.3]);
    cone(s, "#8fc3e6", 0.05, 0.22, [-0.62, 0.5, -0.3], [0, 0, -0.9]);
  },
};

/** 路地と隠れた場所を置き、キャラクターを隠したら半透明にする塀を返す。 */
export function buildNooks(scene) {
  const walls = WALLS.map(({ style, minX, maxX, minZ, maxZ }) => {
    const upright = maxZ - minZ > maxX - minX;
    const [along, thick] = upright ? [maxZ - minZ, maxX - minX] : [maxX - minX, maxZ - minZ];
    const s = new Sculpture();
    WALL_SHAPES[style](s, along, thick);
    const mesh = place(s.geometry(), scene, { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, turn: upright ? Math.PI / 2 : 0, ink: "" });
    mesh.castShadow = false;
    return mesh;
  });
  for (const { id, x, z } of NOOKS) {
    const s = new Sculpture();
    DECOR[id](s);
    place(s.geometry(), scene, { x, z, ink: "" }).castShadow = false;
    // 目印の地面。近くまで来たことが分かるようにする
    flat(puddle({ x, z, rx: 1.1, rz: 1.1 }, 0.12, x), "#e4d8ae", 0.0124, scene, 0.6);
  }
  return walls;
}
