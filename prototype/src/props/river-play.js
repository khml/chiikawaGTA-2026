// 川の遊びの旗と、流れてくる物の形。
import * as THREE from "three";
import { place, Sculpture } from "../style.js";
import { ball, bead, DARK_WOOD, rod } from "./shapes.js";

const TINTS = {
  spring: ["#ec5f6e", "#f7a8c0"], summer: ["#4f9d57", "#ffc93c"], autumn: ["#d94f3d", "#e8803a"], winter: ["#f59a3a", "#e0506a"],
};

/** 1つの旗の間を1つにまとめて描く。全部をまとめると、見えない遠くの旗まで描くことになる。 */
export function createGates(gates, scene) {
  return gates.map(({ poles }, i) => {
    const s = new Sculpture();
    const last = i === gates.length - 1;
    poles.forEach(({ x, z }, side) => {
      s.add(bead, "#fffaf0", [x, 0.08, z], { scale: [0.3, 0.2, 0.3] });
      s.add(rod(0.045, 0.045, last ? 2.6 : 1.7, 6), DARK_WOOD, [x, last ? 1.3 : 0.85, z]);
      s.add(new THREE.BoxGeometry(0.62, 0.38, 0.05), last ? "#ffd44f" : side ? "#5d9fd0" : "#f0708a", [x + 0.32, last ? 2.3 : 1.45, z]);
    });
    return place(s.geometry(), scene);
  });
}

/** 次に通る旗の間に浮かぶ、下向きの印。 */
export function createPointer(scene) {
  const s = new Sculpture();
  s.add(new THREE.ConeGeometry(0.42, 0.8, 8), "#ffd44f", [0, 0, 0], { rotate: [Math.PI, 0, 0] });
  const mark = place(s.geometry(), scene);
  mark.visible = false;
  return mark;
}

function fruit(color) {
  const s = new Sculpture();
  s.add(ball, color, [0, 0.16, 0], { scale: [0.32, 0.29, 0.32] });
  s.add(rod(0.02, 0.025, 0.14, 5), DARK_WOOD, [0, 0.48, 0]);
  s.add(bead, "#6fae58", [0.1, 0.5, 0], { scale: [0.13, 0.03, 0.07], rotate: [0, 0, 0.3] });
  return s.geometry();
}

function flower(color) {
  const s = new Sculpture();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    s.add(bead, color, [Math.cos(a) * 0.24, 0.12, Math.sin(a) * 0.24], { scale: [0.17, 0.06, 0.17] });
  }
  s.add(bead, "#fff0a8", [0, 0.17, 0], { scale: [0.13, 0.1, 0.13] });
  return s.geometry();
}

/** kinds は、流れる物の種類の並び（river-play.ts の SLOTS）。 */
export function createDrift(kinds, season, scene) {
  const [a, b] = TINTS[season];
  const shapes = [fruit(a), flower(b), fruit("#ffdf57")];
  return kinds.map((kind) => place(shapes[kind], scene, { size: kind === 2 ? 1.25 : 1.1 }));
}
