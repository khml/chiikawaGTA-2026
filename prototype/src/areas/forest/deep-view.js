// 広げた森の外側の、動かない物の見た目。配置は deep-plan.ts が決める。大木と岩は view.js が、散らす木は plantAll が描く。
// 描く回数を抑えるため、場所ごとに1つの形へまとめる。遠い所のまとまりは、カメラの外れとして描かれない。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { flat, ribbon } from "../../props/ground.js";
import { glowDisc, litPane } from "../../props/night.js";
import { ball, bead, box, DARK_WOOD, lathe, rod, WOOD } from "../../props/shapes.js";
import { place, Sculpture } from "../../style.js";
import { water } from "../../water-surface.js";
import { DECK_RADIUS, WALK_OUTER } from "../../lookout-deck.ts";
import { RESTS, SPRING, TRAILS, TREEHOUSE, VALLEY } from "./deep-plan.ts";
import { SEATS, SPRING_RADIUS } from "./spring.ts";
import { ladderAngle, TREE_DECK_HEIGHT, TRUNK_RADIUS } from "./treehouse.ts";

const BARK = "#a97c55";
const STEM = "#fff1d6";
const CAPS = ["#7fc4b4", "#a598cf", "#e0a878"];
const GLOWS = ["#8ff0d0", "#c3b4ff", "#ffd2a0"];
const puff = new THREE.SphereGeometry(1, 9, 6);
const post = new THREE.CylinderGeometry(1, 1, 1, 6);

/** @returns {[number, number, number]} */
const polar = (angle, r, y) => [Math.sin(angle) * r, y, Math.cos(angle) * r];

/** 大木と床と小屋と、はしご。正面は +Z で、向きは置く側が回す。 */
function treehouseShape() {
  const s = new Sculpture();
  const deck = TREE_DECK_HEIGHT;
  s.add(lathe([[2.2, 0], [TRUNK_RADIUS, 0.8], [1.25, deck - 1], [1.2, deck + 4], [0, deck + 4.4]], 16), BARK);
  for (let i = 0; i < 6; i++) s.add(ball, BARK, polar(i * 1.047, 1.7, 0.1), { scale: [0.3, 0.24, 0.8], rotate: [0, i * 1.047, 0] });
  s.add(rod(DECK_RADIUS, DECK_RADIUS, 0.22, 20), "#e8c99a", [0, deck - 0.11, 0]);
  s.add(new THREE.CylinderGeometry(DECK_RADIUS - 0.3, 1.3, 1.1, 12, 1, true), WOOD, [0, deck - 0.75, 0]);
  const rail = DECK_RADIUS - 0.12;
  for (let i = 0; i < 18; i++) s.add(post, "#fffaf0", polar((i / 18) * Math.PI * 2, rail, deck + 0.32), { scale: [0.05, 0.64, 0.05] });
  s.add(new THREE.TorusGeometry(rail, 0.07, 5, 36), DARK_WOOD, [0, deck + 0.66, 0], { rotate: [Math.PI / 2, 0, 0] });
  // 幹を囲む丸い小屋と、かやぶきの屋根
  s.add(rod(1.4, 1.45, 1.8, 14), "#f3dcb4", [0, deck + 0.9, 0]);
  s.add(box(0.7, 1.2, 0.16), DARK_WOOD, [0, deck + 0.6, 1.4]);
  s.add(lathe([[2.1, 0], [1.3, 0.7], [0.5, 1.3], [0, 1.4]], 14), "#d9b56c", [0, deck + 1.75, 0]);
  // 縁側の腰掛け
  for (const a of [-0.75, -0.25, 0.25, 0.75]) s.add(box(0.8, 0.3, 0.45), WOOD, polar(Math.PI + a, 1.75, deck + 0.15), { rotate: [0, Math.PI + a, 0] });
  const scope = WALK_OUTER + 0.1;
  s.add(post, "#6f7f8a", [0, deck + 0.35, scope], { scale: [0.06, 0.7, 0.06] });
  s.add(new THREE.CylinderGeometry(0.16, 0.11, 0.6, 10), "#62c5d3", [0, deck + 0.8, scope + 0.05], { rotate: [Math.PI / 2 + 0.15, 0, 0] });
  // はしごは、足元から床の縁へ立てかける。角度は正面から測る
  const angle = ladderAngle(0);
  const [foot, top] = [4.7, DECK_RADIUS + 0.05];
  const length = Math.hypot(foot - top, deck);
  const tilt = Math.atan2(foot - top, deck);
  const side = [Math.cos(angle) * 0.35, -Math.sin(angle) * 0.35];
  const middle = polar(angle, (foot + top) / 2, deck / 2);
  for (const k of [-1, 1]) {
    s.add(post, DARK_WOOD, [middle[0] + side[0] * k, middle[1], middle[2] + side[1] * k],
      // 床の上へ少し出る長さにして、足元から内側へ傾ける
      { scale: [0.07, length, 0.07], rotate: [Math.atan2(-Math.cos(angle) * Math.sin(tilt), Math.cos(tilt)), 0, Math.asin(Math.sin(angle) * Math.sin(tilt))] });
  }
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    s.add(box(0.72, 0.08, 0.14), WOOD, polar(angle, foot + (top - foot) * t, deck * t), { rotate: [0, angle, 0] });
  }
  return s.geometry();
}

/** 葉は、上にいるカメラをさえぎらないよう、屋根より上にまとめる。 */
function canopyShape() {
  const s = new Sculpture();
  const y = TREE_DECK_HEIGHT + 6;
  s.add(puff, "#8fc073", [0, y, 0], { scale: [4, 2.2, 4] });
  for (let i = 0; i < 6; i++) {
    s.add(puff, i % 2 ? "#a5cf7c" : "#80b46c", polar(i * 1.047, 3.4, y - 0.4), { scale: [2.2, 1.5, 2.2] });
  }
  return s.geometry();
}

/** 谷の光るきのこ。[x, z, 大きさ]。弾むきのこ（valley.ts の PADS）の外側を囲む。 */
const SHROOMS = Array.from({ length: 22 }, (_, i) => {
  const a = i * 2.39996;
  const r = 4.4 + (i % 4) * 1.1;
  return [Math.cos(a) * r, Math.sin(a) * r, 0.25 + (i % 5) * 0.1];
});

function valleyMeshes(scene) {
  const group = new THREE.Group();
  group.position.set(VALLEY.x, 0, VALLEY.z);
  scene.add(group);
  const s = new Sculpture();
  const caps = [];
  const pools = [];
  /** @type {THREE.Mesh} */
  const base = glowDisc(1, 1, "#163c34");
  SHROOMS.forEach(([x, z, size], i) => {
    s.add(lathe([[0.3, 0], [0.24, 1.1], [0, 1.15]], 7), STEM, [x, 0, z], { scale: [size, size * 1.3, size] });
    const shape = lathe([[0.1, 0], [1.05, 0.02], [0.85, 0.45], [0.45, 0.75], [0, 0.85]], 9);
    // 光るかさは昼に消えるので、同じ形をひと回り小さくして、いつも見えるかさを内側に置く
    const inner = size * 0.94;
    s.add(shape, CAPS[i % CAPS.length], [x, size * 1.32, z], { scale: [inner, inner, inner] });
    const cap = new Sculpture();
    cap.add(shape, "#ffffff", [x, size * 1.3, z], { scale: [size, size, size] });
    caps.push({ color: GLOWS[i % GLOWS.length], geometry: cap.geometry() });
    pools.push(base.geometry.clone().scale(size * 2.6, 1, size * 2.6).translate(x, 0.05, z));
  });
  place(s.geometry(), group, { ink: null });
  GLOWS.forEach((color, i) => {
    group.add(litPane(mergeGeometries(caps.filter((c) => c.color === color).map((c) => c.geometry)), color, CAPS[i]));
  });
  base.geometry = mergeGeometries(pools);
  group.add(base);
}

function springMeshes(scene) {
  water(new THREE.CircleGeometry(SPRING_RADIUS, 32).rotateX(-Math.PI / 2).translate(SPRING.x, 0, SPRING.z), "#7fc8d8", 0.03, scene);
  flat(new THREE.RingGeometry(SPRING_RADIUS, SPRING_RADIUS + 0.35, 32).rotateX(-Math.PI / 2).translate(SPRING.x, 0, SPRING.z),
    "#d8d2c0", 0.035, scene, 0);
  const s = new Sculpture();
  for (const { x, z } of SEATS) stump(s, x, z);
  // 浅瀬の縁の丸い石と、水草
  for (let i = 0; i < 14; i++) {
    const a = i * 0.449 + 4.4;
    s.add(puff, "#c3c2b6", polar(a, SPRING_RADIUS + 0.15, 0.05), { scale: [0.26 + (i % 3) * 0.08, 0.14, 0.24] });
    if (i % 3 === 0) s.add(puff, "#6fae5c", polar(a + 0.2, SPRING_RADIUS - 0.4, 0.07), { scale: [0.36, 0.02, 0.36] });
  }
  place(s.geometry(), scene, { x: SPRING.x, z: SPRING.z });
}

function stump(s, x, z) {
  s.add(rod(0.28, 0.34, 0.34, 10), BARK, [x, 0.17, z]);
  s.add(rod(0.26, 0.26, 0.02, 10), "#e8c99a", [x, 0.35, z]);
}

/** 広げた森の外側を scene に建てる。座標はエリアの中心が原点。 */
export function buildDeep(scene) {
  for (const { points } of TRAILS) flat(ribbon(points, 0.55, 0.08), "#e6d9a4", 0.012, scene, 0.7);
  const at = { x: TREEHOUSE.x, z: TREEHOUSE.z, turn: TREEHOUSE.face };
  const house = place(treehouseShape(), scene, at);
  const canopy = place(canopyShape(), scene, at);
  canopy.castShadow = false;
  const windows = [1.9, -1.9].map((a) => new THREE.CircleGeometry(0.24, 12).rotateY(a).translate(Math.sin(a) * 1.44, TREE_DECK_HEIGHT + 1.1, Math.cos(a) * 1.44));
  const pane = litPane(mergeGeometries(windows));
  pane.raycast = () => {};
  house.add(pane);
  valleyMeshes(scene);
  springMeshes(scene);
  const rests = new Sculpture();
  for (const { x, z } of RESTS) stump(rests, x, z);
  place(rests.geometry(), scene);
  // カメラをさえぎったら半透明にする物
  return [house, canopy];
}
