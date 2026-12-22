// どのエリアでも使える、家や屋台などの形。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { place, Sculpture, signTexture } from "../style.js";
import { litPane } from "./night.js";
import { stumpGeometry } from "./plants.js";
import { ball, box, CREAM, DARK_WOOD, lathe, rod, WOOD } from "./shapes.js";

export function starGeometry(size) {
  const shape = new THREE.Shape(Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? size * 0.55 : size;
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  }));
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.08, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.06, bevelSegments: 3,
  });
}

export function house({ color }) {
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

/** house() の窓に重ねる、夜の灯り。house() の形を置いた mesh の子にする。 */
export function houseLights() {
  const panes = mergeGeometries([0.85, -0.85].map((a) =>
    new THREE.CircleGeometry(0.19, 20).rotateY(a).translate(Math.sin(a) * 1.645, 0.82, Math.cos(a) * 1.645)));
  return litPane(panes);
}

/** おにぎり屋さん。大きな日傘と木箱。 */
export function stall() {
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

export function table() {
  const s = new Sculpture();
  s.add(stumpGeometry(), "#c08a62");
  s.add(rod(0.74, 0.74, 0.03, 24), "#f3d9ab", [0, 0.83, 0]);
  s.add(rod(0.2, 0.26, 0.24, 16), "#f6a83f", [-0.25, 0.96, 0.1]);
  s.add(rod(0.21, 0.2, 0.06, 16), "#e27f2b", [-0.25, 1.1, 0.1]);
  s.add(rod(0.09, 0.08, 0.2, 12), "#ffffff", [0.3, 0.94, -0.15]);
  s.add(ball, "#f3a6b4", [0.2, 0.9, 0.3], { scale: [0.13, 0.08, 0.13] });
  // 食いしん坊の皿と湯のみ。別の物にすると、食卓が壊れたときに宙に残る
  s.add(rod(0.24, 0.19, 0.04, 14), "#ffffff", [0.15, 0.87, -0.48]);
  for (const x of [0.07, 0.24]) s.add(ball, "#fffdf2", [x, 0.95, -0.48], { scale: [0.09, 0.08, 0.07] });
  s.add(rod(0.07, 0.06, 0.16, 10), "#7fb0d8", [-0.21, 0.93, -0.48]);
  s.add(rod(0.055, 0.055, 0.02, 10), "#a9c36a", [-0.21, 1.015, -0.48]);
  return s.geometry();
}

export function log({ r, length }) {
  const s = new Sculpture();
  s.add(rod(r, r, length, 24), "#d0a068", [0, r, 0], { rotate: [Math.PI / 2, 0, 0] });
  for (const side of [-1, 1]) {
    s.add(rod(r * 0.88, r * 0.88, 0.04, 24), "#f3d9ab", [0, r, (side * length) / 2], { rotate: [Math.PI / 2, 0, 0] });
    s.add(new THREE.TorusGeometry(r * 0.5, 0.025, 5, 20), "#cf9f6d", [0, r, side * (length / 2 + 0.03)]);
  }
  s.add(rod(0.12, 0.16, 0.35, 10), "#c08f58", [0.42, r * 1.55, 0.6], { rotate: [0, 0, -0.9] });
  return s.geometry();
}

/** 風船で飾った、道をまたぐ門。 */
export function arch({ x, z, heading, half: w }, text, scene) {
  const s = new Sculpture();
  for (const side of [-1, 1]) s.add(rod(0.16, 0.2, 2.6), CREAM, [side * w, 1.3, 0]);
  s.add(new THREE.TorusGeometry(w, 0.22, 8, 32, Math.PI), "#ffe49a", [0, 2.6, 0], { scale: [1, 0.62, 1] });
  const colors = ["#f59aae", "#8fc9ea", "#ffd65c", "#b7a1e0"];
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI;
    const [x, y] = [Math.cos(a) * w, 2.6 + Math.sin(a) * w * 0.62];
    s.add(ball, colors[i % 4], [x * 1.08, y + 0.3, 0], { scale: [0.27, 0.32, 0.27] });
  }
  // 風船は柱の外側と上に飾るので、柱の位置についていく
  [[-0.6, 4.6], [0, 5.4], [0.4, 4.9], [0.9, 5.8], [-0.2, 6]].forEach(([out, y], i) => {
    const x = (i < 2 ? -1 : 1) * (w + out);
    s.add(ball, colors[i % 4], [x, y, 0.2], { scale: [0.3, 0.36, 0.3] });
    s.add(rod(0.008, 0.008, 1.4, 4), "#8a7a6a", [x, y - 1.05, 0.2]);
  });
  const mesh = place(s.geometry(), scene, { x, z, turn: heading });
  const map = signTexture(text, { width: 420 });
  for (const turn of [0, Math.PI]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.54), new THREE.MeshBasicMaterial({ map }));
    sign.position.set(0, 3.55, turn ? -0.26 : 0.26);
    sign.rotation.y = turn;
    mesh.add(sign);
  }
  return mesh;
}
