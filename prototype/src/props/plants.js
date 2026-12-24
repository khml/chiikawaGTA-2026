// 木、茂み、切り株、岩。
import * as THREE from "three";
import { rememberCoarse } from "../coarse.js";
import { place, Sculpture } from "../style.js";
import { ball, lathe, rod, WOOD } from "./shapes.js";

// 茂みは町でいちばん数が多く、描く量の4割を占める。根元のかたまりと、数センチの花びらは粗くしても見分けがつかない
const lowPuff = new THREE.SphereGeometry(1, 9, 6);
export const petal = new THREE.OctahedronGeometry(1);

const BUSH_LEAVES = ["#aecb8e", "#a3c384", "#b8d298"];
const farCore = new THREE.SphereGeometry(1, 7, 5);
const farPuff = new THREE.SphereGeometry(1, 6, 4);

/** 遠くの茂み。広い町の囲いには100を超える茂みが並び、部品ごとに粗くするだけでは描く量の1割を占める。 */
function farBushGeometry(seed) {
  const bush = new Sculpture();
  const leaf = BUSH_LEAVES[seed];
  bush.add(farCore, leaf, [0, 0.36, 0], { scale: [0.86, 0.78, 0.86] });
  for (const [count, reach, y, size, turn] of [[5, 0.62, 0.26, 0.42, seed], [4, 0.42, 0.78, 0.4, seed * 2 + 0.4]]) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + turn;
      bush.add(farPuff, leaf, [Math.cos(a) * reach, y, Math.sin(a) * reach], { scale: [size, size, size] });
    }
  }
  // 花は、4枚の花びらを1つにまとめても、遠くからは同じ点に見える
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + seed;
    const [reach, y] = i % 2 ? [0.99, 0.32] : [0.72, 0.86];
    bush.add(petal, (i + seed) % 3 ? "#f5a35c" : "#a78bd0", [Math.cos(a) * reach, y, Math.sin(a) * reach], { scale: [0.07, 0.07, 0.07] });
  }
  return bush.geometry();
}

/** もこもこの茂み。半径1で作り、置くときに拡大する。 */
function bushGeometry(seed) {
  const bush = new Sculpture();
  const leaf = BUSH_LEAVES[seed];
  bush.add(ball, leaf, [0, 0.3, 0], { scale: [0.78, 0.72, 0.78] });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + seed;
    bush.add(lowPuff, leaf, [Math.cos(a) * 0.68, 0.24, Math.sin(a) * 0.68], { scale: [0.34, 0.36, 0.34] });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + seed * 2 + 0.4;
    bush.add(ball, leaf, [Math.cos(a) * 0.42, 0.74, Math.sin(a) * 0.42], { scale: [0.34, 0.33, 0.34] });
  }
  bush.add(ball, leaf, [0, 0.95, 0], { scale: [0.34, 0.28, 0.34] });
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + seed;
    const [reach, y] = i % 2 ? [0.99, 0.32] : [0.72, 0.86];
    const color = (i + seed) % 3 ? "#f5a35c" : "#a78bd0";
    for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      bush.add(petal, color, [
        Math.cos(a) * reach - Math.sin(a) * u * 0.035, y + v * 0.035, Math.sin(a) * reach + Math.cos(a) * u * 0.035,
      ], { scale: [0.035, 0.035, 0.035] });
    }
  }
  const geometry = bush.geometry();
  rememberCoarse(geometry, () => farBushGeometry(seed));
  return geometry;
}

function treeGeometry(seed) {
  const tree = new Sculpture();
  const leaf = seed ? "#9cc487" : "#a9cd8d";
  tree.add(lathe([[0.3, 0], [0.2, 0.25], [0.17, 1], [0.22, 1.5]], 14), WOOD);
  tree.add(ball, leaf, [0, 2.15, 0], { scale: [0.85, 0.72, 0.85] });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + seed;
    tree.add(ball, leaf, [Math.cos(a) * 0.72, 1.85 + 0.16 * (i % 2), Math.sin(a) * 0.72], { scale: [0.44, 0.4, 0.44] });
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + seed + 0.5;
    tree.add(ball, leaf, [Math.cos(a) * 0.45, 2.55, Math.sin(a) * 0.45], { scale: [0.42, 0.36, 0.42] });
  }
  return tree.geometry();
}

export function stumpGeometry() {
  const stump = new Sculpture();
  stump.add(lathe([[1.1, 0], [0.9, 0.2], [0.84, 0.75], [0.8, 0.8], [0, 0.8]], 18), "#b9805a");
  stump.add(rod(0.74, 0.74, 0.02, 20), "#f0d3a2", [0, 0.81, 0]);
  stump.add(new THREE.TorusGeometry(0.42, 0.025, 5, 24), "#cf9f6d", [0, 0.82, 0], { rotate: [Math.PI / 2, 0, 0] });
  for (const a of [0.4, 2.3, 4.4]) {
    stump.add(ball, "#b9805a", [Math.cos(a), 0.08, Math.sin(a)], { scale: [0.3, 0.16, 0.3] });
  }
  return stump.geometry();
}

const rockGeometry = () => new Sculpture()
  .add(ball, "#d6d3cb", [0, 0.35, 0], { scale: [1, 0.72, 0.85] })
  .add(ball, "#c8c5bd", [0.7, 0.16, 0.3], { scale: [0.45, 0.35, 0.4] }).geometry();

const LEAF = { bush: "#a9c889", tree: "#a3c988" };
const SHAPES = {
  bush: () => [0, 1, 2].map(bushGeometry), tree: () => [0, 1].map(treeGeometry),
  stump: () => [stumpGeometry()], rock: () => [rockGeometry()],
};

/**
 * 植物を植え、キャラクターを隠すほど大きい物を返す。
 * extra はエリア固有の植物で、種類: { shapes: [形], leaf: 遠くから見た色（低い物は省く）, burst: 壊れたとき散る色 }。
 * 壊れる見た目が1本ずつ動かせるよう、scene.userData.plants に id で引ける表を残す。
 */
export function plantAll(plants, scene, extra = {}) {
  const made = Object.fromEntries(Object.entries(extra).map(([kind, { shapes }]) => [kind, shapes]));
  const planted = (scene.userData.plants ??= new Map());
  return plants.flatMap(({ id, kind, x, z, r, turn }, i) => {
    const shapes = (made[kind] ??= SHAPES[kind]());
    const leaf = extra[kind]?.leaf ?? LEAF[kind];
    const mesh = place(shapes[i % shapes.length], scene, {
      x, z, size: kind === "tree" ? r * 1.15 : r, turn, ink: leaf ? "#6f8f5c" : undefined,
    });
    planted.set(id, { mesh, variant: i % shapes.length, burst: extra[kind]?.burst });
    // 遠くから見るときの簡略な形に使う（area-view.js）
    if (leaf) mesh.userData.leaf = { kind, color: leaf };
    return leaf ? [mesh] : [];
  });
}
