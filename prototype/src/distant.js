// 通路の先に見える町の建物を、数ピクセルにしかならない細部を除いた形にする。町が5つに増え、遠景だけで描く三角形の2割を占めた。
import * as THREE from "three";
import { firstColors } from "./style.js";

// 1コマの持ち時間を超えないように、これだけ調べるごとに区切る
const TRIANGLES_AT_ONCE = 600;
// 鍵を1つの数に収めるための、置き場所と色の幅。町は1辺200m、高さ50mまで
const [ACROSS, UP, COLORS] = [2 ** 13, 2 ** 11, 2 ** 10];
const VERTICES = 2 ** 17;

/**
 * 近い頂点を1つに寄せ、つぶれた三角形を捨てる。matrix で置いたあとの形を返す。
 * 頂点を別々に持ち、色の付いた形だけを渡すこと。
 * @param {THREE.BufferGeometry} geometry
 * @param {THREE.Matrix4} matrix
 * @param {number} meters これより小さな形は消えることがある
 */
export function* thinned(geometry, matrix, meters) {
  const placed = new THREE.BufferGeometry();
  for (const name of ["position", "normal"]) placed.setAttribute(name, geometry.attributes[name].clone());
  placed.applyMatrix4(matrix);
  const [position, normal] = ["position", "normal"].map((name) => placed.attributes[name].array);
  // 簡略な景色も季節の色に塗るので、塗ったあとの色から作ると、どこが葉か分からなくなる
  const color = firstColors(geometry.attributes.color);
  const colors = new Map();
  /** 寄せる先の頂点の番号。格子の中心へは寄せない。壁と窓が同じ面に乗り、ちらつくため、色ごとに元の頂点を使う。 */
  const homes = new Map();
  const homeOf = (vertex) => {
    const at = vertex * 3;
    const tint = (Math.round(color[at] * 255) * 256 + Math.round(color[at + 1] * 255)) * 256 + Math.round(color[at + 2] * 255);
    if (!colors.has(tint)) colors.set(tint, colors.size);
    const [x, y, z] = [0, 1, 2].map((k) => Math.round(position[at + k] / meters));
    const key = (((x + ACROSS / 2) * ACROSS + z + ACROSS / 2) * UP + y + UP / 2) * COLORS + colors.get(tint);
    const home = homes.get(key);
    if (home !== undefined) return home;
    homes.set(key, vertex);
    return vertex;
  };
  const faces = new Set();
  const [positions, normals, tints] = [[], [], []];
  for (let vertex = 0; vertex < position.length / 3; vertex += 3) {
    if (vertex && vertex % (TRIANGLES_AT_ONCE * 3) === 0) yield;
    const [a, b, c] = [homeOf(vertex), homeOf(vertex + 1), homeOf(vertex + 2)];
    if (a === b || b === c || c === a) continue;
    // 薄い板の表と裏は、同じ3点でも向きが違う。片方だけ残すと、反対側から見えなくなる
    const [first, second, third] = a < b && a < c ? [a, b, c] : b < c ? [b, c, a] : [c, a, b];
    const face = (first * VERTICES + second) * VERTICES + third;
    if (faces.has(face)) continue;
    faces.add(face);
    for (const [k, home] of [a, b, c].entries()) {
      for (let i = 0; i < 3; i++) {
        positions.push(position[home * 3 + i]);
        // 面の向きは元のまま使う。動かした頂点から出し直すと、丸い所に角ばった影が出る
        normals.push(normal[(vertex + k) * 3 + i]);
        tints.push(color[(vertex + k) * 3 + i]);
      }
    }
  }
  const shape = new THREE.BufferGeometry();
  for (const [name, values] of Object.entries({ position: positions, normal: normals, color: tints })) shape.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
  return shape;
}
