// 押したり積んだりできる物の形。原点は、物理の計算と同じ物の中心。
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { place, Sculpture } from "../style.js";
import { CREAM, DARK_WOOD, rod, WOOD } from "./shapes.js";
import { groundAt } from "../terrain.ts";

// 森は描く三角形が上限に近い。数の多い物なので、shapes.js の box より角を粗くする
const box = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 1, r);
const SIDES = 10;

const SHAPES = {
  crate: () => {
    const shape = new Sculpture().add(box(0.56, 0.56, 0.56, 0.03), WOOD);
    // 縁の板。面だけだと、転がっているのが分からない
    for (const y of [-0.26, 0.26]) for (const side of [-0.27, 0.27]) {
      shape.add(new THREE.BoxGeometry(0.6, 0.08, 0.06), DARK_WOOD, [0, y, side]);
      shape.add(new THREE.BoxGeometry(0.06, 0.08, 0.6), DARK_WOOD, [side, y, 0]);
    }
    return shape;
  },
  bale: () => {
    const shape = new Sculpture().add(box(1.1, 0.64, 0.7, 0.08), "#e8c96a");
    for (const x of [-0.28, 0.28]) shape.add(new THREE.BoxGeometry(0.06, 0.66, 0.72), "#c08a4a", [x, 0, 0]);
    return shape;
  },
  barrel: () => {
    const shape = new Sculpture().add(rod(0.27, 0.27, 0.76, SIDES), WOOD).add(rod(0.3, 0.3, 0.3, SIDES), WOOD);
    for (const y of [-0.24, 0.24]) shape.add(rod(0.3, 0.3, 0.07, SIDES), "#8d8578", [0, y, 0]);
    return shape;
  },
  ball: () => {
    const shape = new Sculpture();
    ["#ff8fa3", CREAM, "#8fc9ea", CREAM, "#ffd65c", CREAM].forEach((color, i) =>
      shape.add(new THREE.SphereGeometry(0.38, 2, 8, (i * Math.PI) / 3, Math.PI / 3), color));
    return shape;
  },
};

/** 板を渡した坂。原点は上り口の真ん中で、+Z へ上る。 */
export function placeRamp(parent, { x, z, heading, width, length, height }) {
  const slope = Math.atan2(height, length);
  const long = Math.hypot(length, height);
  const shape = new Sculpture();
  const boards = 5;
  for (let i = 0; i < boards; i++) {
    shape.add(new THREE.BoxGeometry(width, 0.07, long / boards - 0.03), i % 2 ? WOOD : "#d8a878",
      [0, (height * (i + 0.5)) / boards - 0.035, (length * (i + 0.5)) / boards], { rotate: [-slope, 0, 0] });
  }
  for (const side of [-1, 1]) {
    const at = side * (width / 2 - 0.12);
    shape.add(new THREE.BoxGeometry(0.1, height - 0.08, 0.1), DARK_WOOD, [at, height / 2 - 0.04, length - 0.08]);
    shape.add(new THREE.BoxGeometry(0.1, height / 2 - 0.08, 0.1), DARK_WOOD, [at, height / 4 - 0.04, length / 2]);
  }
  return place(shape.geometry(), parent, { x, y: groundAt(x, z), z, turn: heading });
}

/** 種類ごとに形を1つだけ作り、置くたびに使い回す。 */
export function createLooseLooks(parent) {
  const made = {};
  return (kind) => place((made[kind] ??= SHAPES[kind]().geometry()), parent);
}
