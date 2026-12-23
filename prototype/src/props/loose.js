// 押したり積んだりできる物の形。原点は、物理の計算と同じ物の中心。
import * as THREE from "three";
import { place, Sculpture } from "../style.js";
import { box, CREAM, DARK_WOOD, rod, WOOD } from "./shapes.js";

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
    const shape = new Sculpture().add(rod(0.27, 0.27, 0.76), WOOD).add(rod(0.3, 0.3, 0.3), WOOD);
    for (const y of [-0.24, 0.24]) shape.add(rod(0.3, 0.3, 0.07), "#8d8578", [0, y, 0]);
    return shape;
  },
  ball: () => {
    const shape = new Sculpture();
    ["#ff8fa3", CREAM, "#8fc9ea", CREAM, "#ffd65c", CREAM].forEach((color, i) =>
      shape.add(new THREE.SphereGeometry(0.38, 3, 12, (i * Math.PI) / 3, Math.PI / 3), color));
    return shape;
  },
};

/** 種類ごとに形を1つだけ作り、置くたびに使い回す。 */
export function createLooseLooks(parent) {
  const made = {};
  return (kind) => place((made[kind] ??= SHAPES[kind]().geometry()), parent);
}
