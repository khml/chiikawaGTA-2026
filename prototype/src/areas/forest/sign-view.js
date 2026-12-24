// 道しるべの見た目。柱の上の形が分かれ道ごとに違い、2枚の矢印が入口（門の絵）と水車の里（水車の絵）を指す。
import * as THREE from "three";
import { bead, box, lathe, rod, WOOD } from "../../props/shapes.js";
import { place, Sculpture } from "../../style.js";

const puff = new THREE.SphereGeometry(1, 9, 6);

const flat = (points, depth = 0.16) => new THREE.ExtrudeGeometry(
  new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);

const radial = (n, r, turn = 0) => Array.from({ length: n }, (_, i) => {
  const a = turn + (i / n) * Math.PI * 2;
  return [Math.sin(a) * r, Math.cos(a) * r];
});

/** 柱の上に載せる形。原点が形の中心。 */
const SHAPES = {
  acorn(s) {
    s.add(puff, "#d9a05c", [0, -0.05, 0], { scale: [0.24, 0.3, 0.24] });
    s.add(puff, "#8a5a37", [0, 0.17, 0], { scale: [0.29, 0.15, 0.29] });
    s.add(rod(0.03, 0.03, 0.14, 5), "#6b4a2f", [0, 0.36, 0]);
  },
  mushroom(s) {
    s.add(rod(0.11, 0.14, 0.34, 8), "#fff1d6", [0, -0.14, 0]);
    s.add(lathe([[0.1, 0], [0.4, 0.02], [0.3, 0.2], [0, 0.32]], 12), "#ee6f5c", [0, 0.02, 0]);
  },
  leaf(s) {
    s.add(flat([[0, -0.36], [0.24, -0.16], [0.3, 0.06], [0, 0.42], [-0.3, 0.06], [-0.24, -0.16]], 0.1), "#5fa852");
    s.add(box(0.05, 0.6, 0.13, 0.02), "#d9efae", [0, -0.05, 0]);
  },
  drop(s) {
    s.add(lathe([[0, -0.3], [0.21, -0.22], [0.27, -0.05], [0.18, 0.13], [0, 0.42]], 12), "#62b8e8");
  },
  star(s) {
    s.add(flat(radial(10, 1).map(([x, y], i) => [x * (i % 2 ? 0.18 : 0.42), y * (i % 2 ? 0.18 : 0.42)])), "#ffd65c");
  },
  flower(s) {
    for (const [x, y] of radial(5, 0.22)) s.add(puff, "#ff9fb5", [x, y, 0], { scale: [0.17, 0.17, 0.08] });
    s.add(puff, "#ffe06b", [0, 0, 0], { scale: [0.13, 0.13, 0.13] });
  },
  moon(s) {
    const outer = Array.from({ length: 13 }, (_, i) => [-Math.sin((i / 12) * Math.PI) * 0.36, Math.cos((i / 12) * Math.PI) * 0.36]);
    const inner = [...outer].reverse().slice(1, -1).map(([x, y]) => [x * 0.35, y]);
    s.add(flat([...outer, ...inner]), "#f6e7a0", [0.12, 0, 0]);
  },
};

/** 道しるべの上の形だけを作る。 */
export function signShape(name) {
  const s = new Sculpture();
  SHAPES[name](s);
  return s.geometry();
}

/** 矢印の板。heading の向きへ伸び、付け根が柱。 */
function arrow(s, [x, z], y, heading, color, mark) {
  const turn = [0, heading - Math.PI / 2, 0];
  const at = (along, up = 0, out = 0) => [
    x + Math.sin(heading) * along + Math.cos(heading) * out, y + up, z + Math.cos(heading) * along - Math.sin(heading) * out];
  s.add(flat([[0, -0.17], [0.72, -0.17], [1, 0], [0.72, 0.17], [0, 0.17]], 0.07), color, at(0), { rotate: turn });
  // 両側から見えるよう、絵は板の表と裏に付ける
  for (const out of [0.05, -0.05]) mark(s, (dx, dy) => at(0.45 + dx, dy, out), turn);
}

/** 町の入口は、門の絵。 */
function gateMark(s, at, rotate) {
  for (const dx of [-0.12, 0.12]) s.add(box(0.05, 0.22, 0.03, 0.01), "#fffaf0", at(dx, -0.01), { rotate });
  s.add(box(0.34, 0.05, 0.03, 0.01), "#fffaf0", at(0, 0.11), { rotate });
}

/** 水車の里は、水車の絵。 */
function wheelMark(s, at, rotate) {
  s.add(new THREE.TorusGeometry(0.11, 0.022, 4, 12), "#fffaf0", at(0, 0), { rotate });
  for (const [dx, dy] of radial(6, 0.13)) s.add(bead, "#fffaf0", at(dx, dy), { scale: [0.03, 0.03, 0.02] });
}

/**
 * 道しるべを1本ずつ置く。signs は deep-plan.ts の signsOf の値。
 * 森のあちこちに立つので、1つの形にまとめると、1本が見えるだけで全部を描くことになる。
 */
export function buildSigns(signs, scene) {
  for (const { x, z, shape, toEntrance, toVillage } of signs) {
    const s = new Sculpture();
    s.add(rod(0.08, 0.11, 1.55, 7), WOOD, [x, 0.78, z]);
    arrow(s, [x, z], 1.3, toEntrance, "#f08a45", gateMark);
    arrow(s, [x, z], 0.9, toVillage, "#4f8fd0", wheelMark);
    const top = new Sculpture();
    SHAPES[shape](top);
    // 形は町の真ん中の方へ向け、どこから来ても見分けやすくする。できた形を足すと色が1つになるので、部品のまま移す
    const to = new THREE.Matrix4().makeRotationY(Math.atan2(-x, -z)).setPosition(x, 1.95, z);
    s.parts.push(...top.parts.map((part) => ({ ...part, matrix: part.matrix.premultiply(to) })));
    place(s.geometry(), scene);
  }
}
