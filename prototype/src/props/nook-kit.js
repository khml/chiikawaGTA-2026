// 隠れた場所の飾りを作る道具と、町に置く手順。どの町も同じ部品と材質を使い回して、描く量を揃える。
import * as THREE from "three";
import { place, Sculpture } from "../style.js";
import { flat, puddle } from "./ground.js";

const cube = new THREE.BoxGeometry(1, 1, 1);
const puff = new THREE.IcosahedronGeometry(1, 1);
const post = new THREE.CylinderGeometry(1, 1, 1, 8);
const spike = new THREE.ConeGeometry(1, 1, 6);

export const block = (s, color, size, at, rotate) => s.add(cube, color, at, { scale: size, rotate });
export const ball = (s, color, size, at, rotate) => s.add(puff, color, at, { scale: size, rotate });
export const pole = (s, color, r, height, at, rotate) => s.add(post, color, at, { scale: [r, height, r], rotate });
export const cone = (s, color, r, height, at, rotate) => s.add(spike, color, at, { scale: [r, height, r], rotate });
export const around = (count, r, each) => {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    each(Math.cos(a) * r, Math.sin(a) * r, i);
  }
};

/**
 * places の飾りを scene に置く。decor は、場所の id ごとの形の作り方。
 * merged は町の飾りを1つの形にして、描く回数を増やさない。草原は塀と同じく場所ごとに置き、画面の外の分を描かない。
 */
export function placeNooks(scene, places, decor, { merged = false } = {}) {
  const shared = new Sculpture();
  const put = (s, at) => (place(s.geometry(), scene, { ...at, ink: "" }).castShadow = false);
  /** shared の (x, z) を原点にして足す窓口。飾りの形の作り方は、まとめるかどうかを知らなくて済む。 */
  const offset = (x, z) => ({ add: (geometry, color, [px, py, pz] = [0, 0, 0], options) => shared.add(geometry, color, [px + x, py, pz + z], options) });
  for (const { id, x, z } of places) {
    if (merged) decor[id](offset(x, z));
    else {
      const s = new Sculpture();
      decor[id](s);
      put(s, { x, z });
    }
    // 目印の地面。近くまで来たことが分かるようにする
    flat(puddle({ x, z, rx: 1.1, rz: 1.1 }, 0.12, x), "#e4d8ae", 0.0124, scene, 0.6);
  }
  if (merged) put(shared, {});
}
