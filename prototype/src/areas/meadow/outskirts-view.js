// 広げた草原の外側の見た目。広さを感じるための仮の形なので、三角形を少なくする。
import * as THREE from "three";
import { HALF_SIZE } from "../../layout.js";
import { flat, growGrass, puddle } from "../../props/ground.js";
import { box, DARK_WOOD, rod } from "../../props/shapes.js";
import { place, Sculpture } from "../../style.js";

function house(color) {
  const s = new Sculpture();
  s.add(new THREE.BoxGeometry(2.8, 2, 2.8), "#fbf3df", [0, 1, 0]);
  s.add(new THREE.ConeGeometry(2.4, 1.5, 4), color, [0, 2.75, 0], { rotate: [0, Math.PI / 4, 0] });
  s.add(box(0.7, 1.2, 0.1, 0.02), DARK_WOOD, [0, 0.6, 1.42]);
  return s.geometry();
}

/** 3本の木。場所は outskirts.js の trees と同じ並び。 */
function grove({ x, z, trees }) {
  const s = new Sculpture();
  trees.forEach((tree, i) => {
    const height = 3 + i * 0.5;
    const [dx, dz] = [tree.x - x, tree.z - z];
    s.add(rod(0.16, 0.2, 1, 6), DARK_WOOD, [dx, 0.5, dz]);
    s.add(new THREE.ConeGeometry(height * 0.34, height, 7), i % 2 ? "#8fbf7a" : "#7fae70", [dx, 0.8 + height / 2, dz]);
  });
  return s.geometry();
}

function post() {
  const s = new Sculpture();
  s.add(rod(0.09, 0.12, 2.6, 6), DARK_WOOD, [0, 1.3, 0]);
  s.add(new THREE.BoxGeometry(1, 0.6, 0.08), "#ff9a5c", [0.55, 2.2, 0]);
  return s.geometry();
}

/** 目印と草を置き、キャラクターを隠したら半透明にする物を返す。 */
export function buildOutskirts(area, scene) {
  const { houses, groves, plazas } = area.outskirts;
  const outside = (p) => Math.max(Math.abs(p.x), Math.abs(p.z)) > HALF_SIZE - 2;
  const patches = Math.round((area.half / HALF_SIZE) ** 2 * 30);
  for (let i = 0; i < patches; i++) {
    const a = i * 2.39996;
    const r = area.half * Math.sqrt((i + 0.5) / patches);
    const size = 1.8 + (i % 5) * 0.6;
    const spot = { x: Math.cos(a) * r, z: Math.sin(a) * r, rx: size * 1.4, rz: size };
    if (outside(spot)) flat(puddle(spot, 0.1, i), i % 3 ? "#bfd894" : "#d8e8b4", 0.003 + (i % 3) * 0.0015, scene);
  }
  for (const { x, z, r } of plazas) flat(puddle({ x, z, rx: r, rz: r }, 0.03), "#ead9ae", 0.011, scene);
  // いまの草原の草の生え方を変えないよう、外側だけに別に生やす
  growGrass(area, scene, outside, { reach: area.half - 3, tufts: Math.round(area.half * 30), daisies: 0 });

  // 同じ色の家は形を使い回す
  const shapes = new Map();
  const shapeOf = (color) => shapes.get(color) ?? shapes.set(color, house(color)).get(color);
  const flag = post();
  return [
    ...houses.map(({ x, z, color, face }) => place(shapeOf(color), scene, { x, z, turn: face })),
    ...groves.map((mark) => place(grove(mark), scene, { x: mark.x, z: mark.z })),
    ...plazas.map(({ x, z }) => place(flag, scene, { x, z })),
  ];
}
