// 居場所のある住人の持ち場に置く物。三角形の上限に余裕を残すため、分割は粗くする。
import * as THREE from "three";
import { place, Sculpture } from "../style.js";
import { box, CREAM, DARK_WOOD, rod, WOOD } from "./shapes.js";

const bun = new THREE.IcosahedronGeometry(1, 1);

/** 切り株の食卓に載せる、皿と湯のみ。 */
function dishes(s) {
  s.add(rod(0.24, 0.19, 0.04, 14), "#ffffff", [0, 0.02, 0]);
  for (const x of [-0.08, 0.09]) s.add(bun, "#fffdf2", [x, 0.1, 0], { scale: [0.09, 0.08, 0.07] });
  s.add(rod(0.07, 0.06, 0.16, 10), "#7fb0d8", [-0.36, 0.08, 0]);
  s.add(rod(0.055, 0.055, 0.02, 10), "#a9c36a", [-0.36, 0.165, 0]);
}

/** 敷物に本を積んだ露店。住人が隠れないよう、低く積む。 */
function bookstall(s) {
  s.add(box(1.05, 0.04, 0.75, 0.01), "#c9785a", [0, 0.02, 0]);
  s.add(box(0.95, 0.045, 0.65, 0.01), "#e8b98c", [0, 0.025, 0]);
  const covers = ["#8fc3e6", "#f5cd6b", "#c3aee6", "#a9c98b", "#f28b82"];
  [[-0.32, 0.08, 4], [0.02, -0.14, 3], [0.33, 0.1, 5]].forEach(([x, z, count], pile) => {
    for (let i = 0; i < count; i++) {
      const at = [x, 0.08 + i * 0.065, z];
      const rotate = [0, (i * 0.7 + pile) % 0.5 - 0.25, 0];
      s.add(box(0.28, 0.06, 0.2, 0.008), covers[(i + pile) % covers.length], at, { rotate });
    }
  });
}

/** 地図を広げた机と、立てた旗。 */
function mapdesk(s) {
  s.add(box(0.95, 0.08, 0.65, 0.02), WOOD, [0, 0.5, 0]);
  for (const x of [-0.38, 0.38]) for (const z of [-0.23, 0.23]) s.add(rod(0.045, 0.055, 0.48, 6), DARK_WOOD, [x, 0.24, z]);
  s.add(box(0.72, 0.012, 0.5, 0.004), CREAM, [-0.06, 0.546, 0]);
  s.add(box(0.2, 0.006, 0.14, 0.002), "#9cc98a", [-0.2, 0.556, -0.08]);
  s.add(box(0.16, 0.006, 0.18, 0.002), "#8fd0e2", [0.08, 0.556, 0.08]);
  s.add(box(0.3, 0.006, 0.03, 0.002), "#d9705c", [-0.02, 0.557, -0.01], { rotate: [0, 0.6, 0] });
  s.add(rod(0.025, 0.025, 1.3, 6), DARK_WOOD, [0.14, 0.65, -0.22]);
  s.add(box(0.34, 0.22, 0.02, 0.005), "#f08a62", [0.31, 1.17, -0.22]);
}

/** 背の低い料理番がカウンターから顔を出すための踏み台。 */
function step(s, { height }) {
  s.add(box(0.62, height, 0.42, 0.03), DARK_WOOD, [0, height / 2, 0]);
}

const BUILDERS = { dishes, bookstall, mapdesk, step };

/** エリアの持ち場の物を scene に置き、キャラクターを隠したら半透明にする物を返す。 */
export function placeThings({ residents = [] }, scene) {
  return residents.filter(({ thing }) => thing).map(({ thing }) => {
    const s = new Sculpture();
    BUILDERS[thing.kind](s, thing);
    return place(s.geometry(), scene, { x: thing.x, y: thing.y, z: thing.z, turn: thing.face ?? 0 });
  });
}
