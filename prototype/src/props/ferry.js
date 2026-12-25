// 渡し船と、乗り場の札の形。前は +Z、水面が y=0。
import * as THREE from "three";
import { place, Sculpture, signTexture } from "../style.js";
import { ball, DARK_WOOD, plank, rod, WOOD } from "./shapes.js";

const CREAM = "#fff3dc";
const HULL = "#6fb3a6";
/** 仲間の席と、住人の席。[左、前] の順。 */
export const SEATS = [[0.36, 0.45], [-0.36, 0.45], [0.36, -0.45], [-0.36, -0.45]];
export const GUEST_SEATS = [[0.3, 1.25], [-0.3, 1.25]];
export const SEAT_HEIGHT = 0.34;

/** 底の平たい、長い船の横の板。前と後ろへ細くなる。 */
const SIDE = [[0.5, 2.35], [0.86, 1.5], [0.92, 0], [0.86, -1.5], [0.6, -2.2]];

export function createFerryModel(scene) {
  const s = new Sculpture();
  s.add(plank(1.6, 0.14, 3.6, 0.04), "#d3a271", [0, 0.16, -0.1]);
  s.add(plank(1, 0.14, 0.9, 0.04), "#d3a271", [0, 0.16, 1.95]);
  for (const side of [1, -1]) {
    SIDE.slice(1).forEach(([x, z], i) => {
      const [px, pz] = SIDE[i];
      const at = /** @type {[number, number, number]} */ ([(side * (x + px)) / 2, 0.2, (z + pz) / 2]);
      const length = Math.hypot(x - px, z - pz) + 0.06;
      const rotate = [0, Math.atan2(side * (px - x), pz - z), 0];
      s.add(plank(0.1, 0.62, length, 0.03), HULL, at, { rotate });
      s.add(plank(0.17, 0.09, length, 0.03), CREAM, [at[0], 0.54, at[2]], { rotate });
    });
    for (const z of [1.35, -1.35]) s.add(rod(0.045, 0.045, 1.5, 8), DARK_WOOD, [side * 0.8, 1.2, z]);
  }
  s.add(plank(1.06, 0.62, 0.1, 0.03), HULL, [0, 0.2, 2.35]);
  s.add(plank(1.26, 0.62, 0.1, 0.03), HULL, [0, 0.2, -2.2]);
  for (const z of [1.25, 0.45, -0.45]) s.add(plank(1.5, 0.07, 0.3, 0.02), WOOD, [0, 0.32, z]);
  s.add(rod(0.035, 0.035, 0.8, 6), DARK_WOOD, [0, 0.95, 2.2]);
  s.add(ball, "#ffd86b", [0, 1.4, 2.2], { scale: [0.16, 0.19, 0.16] });

  const cover = new Sculpture();
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6 - 0.5) * 1.5;
    cover.add(plank(0.37, 0.07, 3.1, 0.02), i % 2 ? CREAM : "#f0a48b", [Math.sin(a) * 1.25, 0.95 + Math.cos(a) * 1.1, 0], { rotate: [0, 0, -a] });
  }
  const group = place(s.geometry(), scene);
  return { group, roof: place(cover.geometry(), group) };
}

/** 渡し船を待つ所の札。 */
export function createStandSign(name, { x, z }, turn, scene) {
  const s = new Sculpture();
  s.add(rod(0.05, 0.06, 1.7, 8), DARK_WOOD, [0, 0.85, 0]);
  s.add(plank(1.34, 0.56, 0.08, 0.03), HULL, [0, 1.78, 0]);
  const post = place(s.geometry(), scene, { x, z, turn });
  const face = new THREE.MeshBasicMaterial({ map: signTexture(`渡し船・${name}`, { color: "#3f6d66" }) });
  for (const side of [1, -1]) {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.44), face);
    plate.position.set(0, 1.78, side * 0.05);
    plate.rotation.y = side > 0 ? 0 : Math.PI;
    post.add(plate);
  }
  return post;
}
