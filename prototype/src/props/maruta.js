// 丸太のそばに残る「まるた屋」と、直した旗。町の描く量を増やしすぎないよう、それぞれ1つの形にまとめる。
import * as THREE from "three";
import { place, Sculpture } from "../style.js";
import { bead, box, CREAM, DARK_WOOD, rod, WOOD } from "./shapes.js";

const INK_FREE = { ink: null };

/** 南を向いた小さなお店。color は看板と屋根の色。 */
export function createShop(color) {
  const group = new THREE.Group();
  const s = new Sculpture();
  s.add(box(1.3, 0.08, 0.6, 0.02), WOOD, [0, 0.62, 0]);
  s.add(box(1.2, 0.5, 0.06, 0.02), DARK_WOOD, [0, 0.33, 0.24]);
  for (const x of [-0.6, 0.6]) {
    s.add(rod(0.03, 0.03, 0.6, 6), DARK_WOOD, [x, 0.3, -0.22]);
    s.add(rod(0.03, 0.03, 1.5, 6), DARK_WOOD, [x, 0.75, -0.3]);
  }
  s.add(box(1.5, 0.08, 0.8, 0.03), color, [0, 1.55, -0.08], { rotate: [0.18, 0, 0] });
  s.add(box(0.8, 0.24, 0.05, 0.02), color, [0, 1.3, 0.14]);
  s.add(box(0.64, 0.14, 0.05, 0.01), CREAM, [0, 1.3, 0.16]);
  s.add(rod(0.06, 0.06, 0.3, 8), "#a8774e", [0, 1.3, 0.2], { rotate: [0, 0, Math.PI / 2] });
  s.add(rod(0.18, 0.15, 0.2, 10), "#8d99a3", [-0.3, 0.76, 0]);
  s.add(rod(0.19, 0.19, 0.03, 10), "#b8c2ca", [-0.3, 0.87, 0]);
  for (const x of [0.15, 0.4]) s.add(bead, color, [x, 0.7, 0.08], { scale: [0.1, 0.06, 0.1] });
  place(s.geometry(), group, INK_FREE);
  return group;
}

export function createFlagPole() {
  const group = new THREE.Group();
  const s = new Sculpture();
  s.add(rod(0.14, 0.18, 0.1, 8), "#b08a64", [0, 0.05, 0]);
  s.add(rod(0.025, 0.025, 1.6, 6), DARK_WOOD, [0, 0.8, 0]);
  s.add(box(0.5, 0.32, 0.025, 0.008), "#f08a62", [0.27, 1.38, 0]);
  s.add(box(0.14, 0.14, 0.035, 0.008), CREAM, [0.25, 1.38, 0]);
  place(s.geometry(), group, INK_FREE);
  return group;
}
