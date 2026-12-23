// 町に建つ家の形。どちらも独自の意匠。
import * as THREE from "three";
import { CAVE_FURNITURE, CAVE_ROCKS, CAVE_WALL_RADIUS } from "../homes.ts";
import { place, Sculpture, signTexture } from "../style.js";
import { glowDisc, litPane } from "./night.js";
import { ball, box, CREAM, DARK_WOOD, lathe, rod, WOOD } from "./shapes.js";

const rock = new THREE.IcosahedronGeometry(1, 1);
const STONES = ["#b9aec2", "#a99fb4", "#c7bccb"];

/** 丸い白いおうち。扉、四角い窓、表札を正面に付ける。 */
export function roundHome(mark, scene) {
  const s = new Sculpture();
  s.add(lathe([[1.9, 0], [1.98, 0.1], [1.92, 0.9], [1.62, 1.65], [1.05, 2.2], [0.45, 2.46], [0, 2.52]], 36), "#fdfbf5");
  // 屋根のてっぺんの若葉
  s.add(rod(0.05, 0.07, 0.4, 8), "#7ca35a", [0, 2.68, 0]);
  for (const side of [-1, 1]) {
    s.add(ball, "#8fbf66", [side * 0.22, 2.9, 0], { scale: [0.27, 0.09, 0.16], rotate: [0, 0, side * 0.5] });
  }
  s.add(box(0.86, 1.2, 0.3, 0.14), "#6f9fc4", [0, 0.6, 1.83]);
  s.add(ball, "#ffd86b", [0.26, 0.62, 2.0], { scale: [0.06, 0.06, 0.06] });
  s.add(box(1.1, 0.12, 0.5), "#d9c3a3", [0, 0.06, 2.05]);
  for (const x of [-1.12, 1.12]) {
    s.add(box(0.62, 0.56, 0.3), WOOD, [x, 0.95, 1.5]);
  }
  const mesh = place(s.geometry(), scene, { x: mark.x, z: mark.z, turn: mark.face });
  for (const x of [-1.12, 1.12]) {
    const pane = litPane(new THREE.PlaneGeometry(0.46, 0.4));
    pane.position.set(x, 0.95, 1.66);
    const bars = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.4), new THREE.MeshBasicMaterial({ color: WOOD }));
    bars.position.z = 0.005;
    pane.add(bars);
    mesh.add(pane);
  }
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.24),
    new THREE.MeshBasicMaterial({ map: signTexture("おうち", { width: 260 }) }));
  plate.position.set(0, 1.46, 1.86);
  plate.rotation.x = -0.45;
  mesh.add(plate);
  return mesh;
}

function furniture(s, { kind, x, z, r }) {
  if (kind === "bed") {
    s.add(ball, "#e8cf7e", [x, 0.1, z], { scale: [r, 0.2, r] });
    s.add(box(0.8, 0.14, 0.7, 0.07), "#7fb0d8", [x + 0.05, 0.3, z + 0.1]);
    for (const dx of [-0.2, 0.2]) s.add(box(0.14, 0.02, 0.7), CREAM, [x + 0.05 + dx, 0.38, z + 0.1]);
    s.add(ball, CREAM, [x - 0.15, 0.34, z - 0.35], { scale: [0.3, 0.13, 0.18] });
  } else if (kind === "table") {
    s.add(rod(r, r, 0.08, 20), WOOD, [x, 0.46, z]);
    s.add(rod(0.12, 0.18, 0.44, 10), DARK_WOOD, [x, 0.22, z]);
    s.add(rod(0.09, 0.07, 0.14, 12), "#7fb0d8", [x - 0.12, 0.57, z + 0.08]);
    s.add(ball, "#e58a6a", [x + 0.15, 0.58, z - 0.06], { scale: [0.1, 0.08, 0.1] });
  } else {
    s.add(box(0.5, 1.0, 0.56), DARK_WOOD, [x, 0.5, z]);
    for (const [y, color] of /** @type {const} */ ([[0.3, "#8fc3e6"], [0.66, "#f5cd6b"], [1.12, "#c3aee6"]])) {
      s.add(rod(0.12, 0.12, 0.2, 10), color, [x - (y > 1 ? 0 : 0.2), y, z]);
    }
  }
}

/** 岩を積んだ洞窟の家。中が見えるように、屋根は奥だけに掛ける。 */
export function caveHome(mark, scene) {
  const s = new Sculpture();
  CAVE_ROCKS.forEach(({ x, z }, i) => {
    const back = z < 0;
    const height = back ? 1.25 : 0.95;
    s.add(rock, STONES[i % 3], [x, height * 0.7, z], { scale: [0.72, height, 0.72], rotate: [0, i * 2.4, 0] });
    s.add(rock, STONES[(i + 1) % 3], [x * 0.98, height * 1.6, z * 0.98],
      { scale: [0.55, back ? 0.6 : 0.3, 0.55], rotate: [i, i * 1.7, 0] });
    if (i % 2 === 0) s.add(ball, "#9cbd74", [x * 0.98, height * 1.6 + (back ? 0.55 : 0.28), z * 0.98], { scale: [0.45, 0.14, 0.45] });
  });
  for (const [x, z, size] of [[-1.3, -1.9, 1.15], [0, -2.25, 1.35], [1.3, -1.9, 1.15]]) {
    s.add(rock, STONES[1], [x, 2.55, z], { scale: [size, 0.5, size * 0.85], rotate: [0, x * 2, 0] });
    s.add(ball, "#9cbd74", [x, 2.98, z], { scale: [size * 0.65, 0.16, size * 0.55] });
  }
  for (const [x, y, z] of [[-0.5, 3.2, -2.2], [1.6, 2.95, -1.7]]) {
    s.add(rod(0.06, 0.08, 0.3, 8), CREAM, [x, y, z]);
    s.add(ball, "#e8806c", [x, y + 0.2, z], { scale: [0.24, 0.14, 0.24] });
  }
  for (let i = 0; i < 3; i++) {
    s.add(rod(1.35 - i * 0.4, 1.35 - i * 0.4, 0.02, 28), i % 2 ? CREAM : "#7fb0d8", [0, 0.02 + i * 0.012, 0.2]);
  }
  for (const item of CAVE_FURNITURE) furniture(s, item);
  s.add(rod(0.015, 0.015, 0.7, 6), DARK_WOOD, [0, 2.1, -1.5]);
  const mesh = place(s.geometry(), scene, { x: mark.x, z: mark.z, turn: mark.face });

  const lantern = litPane(new THREE.SphereGeometry(0.17, 12, 8), "#ffd57a", "#fff0c4");
  lantern.position.set(0, 1.7, -1.5);
  const spill = glowDisc(CAVE_WALL_RADIUS * 0.8, CAVE_WALL_RADIUS * 0.8);
  spill.position.y = 0.09;
  mesh.add(lantern, spill);
  return mesh;
}
