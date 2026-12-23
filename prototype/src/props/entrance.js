// 町の建物の「入れる」目印と、本屋の外見。入れる家は、扉の色、名前の表札、黄色い足ふきで、入れない家と見分ける。
import * as THREE from "three";
import { roomOf } from "../rooms.js";
import { place, Sculpture, signTexture } from "../style.js";
import { litPane } from "./night.js";
import { ball, box, CREAM, DARK_WOOD, rod, WOOD } from "./shapes.js";

const sign = (text, width, height) => new THREE.Mesh(new THREE.PlaneGeometry(width, height),
  new THREE.MeshBasicMaterial({ map: signTexture(text, { width: Math.round((width / height) * 88) }) }));

function doorway(s, color, z) {
  s.add(box(0.86, 1.1, 0.08, 0.07), color, [0, 0.55, z]);
  s.add(ball, "#ffd86b", [0.25, 0.55, z + 0.07], { scale: [0.06, 0.06, 0.06] });
  s.add(box(0.96, 0.04, 0.46, 0.018), "#ffd34d", [0, 0.03, z + 0.3]);
}

/** 入れる丸い家に、things.js の house の正面へ重ねる物。 */
export function entrance(id) {
  const { name, doorColor } = roomOf(id);
  const s = new Sculpture();
  doorway(s, doorColor, 1.64);
  const door = place(s.geometry(), new THREE.Group());
  const plate = sign(name, 0.9, 0.28);
  plate.position.set(0, 1.5, 1.82);
  plate.rotation.x = -0.45;
  return [door, plate];
}

/** 本屋の建物。正面は +Z。当たり判定の円（半径1.15）に収める。 */
export function bookshop() {
  const s = new Sculpture();
  s.add(box(1.7, 1.5, 1.4, 0.08), "#f4e8d0", [0, 0.75, -0.05]);
  s.add(box(2.0, 0.16, 1.7, 0.05), "#4f8f7a", [0, 1.58, -0.05]);
  s.add(box(1.5, 0.3, 1.2, 0.12), "#6fae97", [0, 1.78, -0.05]);
  // 屋根の上の、開いた本の飾り
  for (const side of [-1, 1]) {
    s.add(box(0.42, 0.05, 0.5, 0.02), CREAM, [side * 0.2, 2.08, -0.05], { rotate: [0, 0, side * 0.35] });
    s.add(box(0.46, 0.04, 0.54, 0.015), "#d9675c", [side * 0.21, 2.04, -0.05], { rotate: [0, 0, side * 0.35] });
  }
  s.add(rod(0.03, 0.03, 0.16, 6), DARK_WOOD, [0, 1.99, -0.05]);
  // 窓の下の、本を並べた台
  s.add(box(0.6, 0.35, 0.3), WOOD, [0.5, 0.18, 0.76]);
  ["#d9675c", "#5fa8a0", "#f5cd6b", "#8fa8dc", "#c3aee6"].forEach((color, i) =>
    s.add(box(0.09, 0.24 - (i % 2) * 0.04, 0.2, 0.01), color, [0.28 + i * 0.11, 0.47 - (i % 2) * 0.02, 0.78]));
  s.add(box(0.62, 0.55, 0.06), WOOD, [0.45, 1.05, 0.66]);
  return s.geometry();
}

/** 本屋の扉、看板、明かりの付く窓。 */
export function shopWindow() {
  const s = new Sculpture();
  const group = new THREE.Group();
  s.add(box(0.66, 1.1, 0.08, 0.07), roomOf("bookshop").doorColor, [-0.42, 0.55, 0.66]);
  s.add(ball, "#ffd86b", [-0.23, 0.55, 0.73], { scale: [0.05, 0.05, 0.05] });
  s.add(box(0.76, 0.04, 0.4, 0.018), "#ffd34d", [-0.42, 0.03, 0.92]);
  place(s.geometry(), group);
  const pane = litPane(new THREE.PlaneGeometry(0.5, 0.43));
  pane.position.set(0.45, 1.05, 0.695);
  const name = sign("ほん", 0.9, 0.32);
  name.position.set(0, 1.42, 0.86);
  group.add(pane, name);
  return group;
}
