// 町じゅうに散らしてまとめて描く物のうち、映る分だけを描く。
import * as THREE from "three";

// 三角形の少ない物は、選り分けて送り直す手間のほうが大きい
const WORTH_CHOOSING = 8000;

const trianglesOf = ({ index, attributes }) => (index ?? attributes.position).count / 3;

/**
 * 1つの形の、散らした場所の集まり。区画に分けて画面の外を外す案は、描く回数が増えるので採らなかった。
 * 塗りと輪郭線は、同じ場所の並び（instanceMatrix）を共有する。
 */
class Scattered {
  /** @param {THREE.InstancedMesh[]} meshes */
  constructor(meshes) {
    this.meshes = meshes;
    const [{ geometry, matrixWorld, count, instanceMatrix, castShadow }] = meshes;
    this.casts = castShadow;
    this.spots = instanceMatrix.array.slice(0, count * 16);
    geometry.computeBoundingSphere();
    const spot = new THREE.Matrix4();
    this.reaches = Array.from({ length: count }, (_, i) =>
      geometry.boundingSphere.clone().applyMatrix4(spot.fromArray(this.spots, i * 16).premultiply(matrixWorld)));
    // 映る物だけを選んで入れる
    for (const mesh of meshes) mesh.frustumCulled = false;
  }

  gather(view, shade) {
    const { spots, reaches, meshes: [{ instanceMatrix, userData }] } = this;
    const { array } = instanceMatrix;
    const standing = Math.round(reaches.length * (1 - (userData.buried ?? 0)));
    let count = 0;
    let changed = false;
    for (let i = 0; i < standing; i++) {
      // 画面と影で並びを分けると描く回数が増えるので、どちらかに映れば入れる
      if (!view.intersectsSphere(reaches[i]) && !(this.casts && shade?.intersectsSphere(reaches[i]))) continue;
      const to = count++ * 16;
      for (let k = 0; k < 16; k++) {
        if (array[to + k] === spots[i * 16 + k]) continue;
        array[to + k] = spots[i * 16 + k];
        changed = true;
      }
    }
    // 送り直すと、前のコマを描き終えるのを待つ機器がある。カメラが止まっている間は送らない
    if (changed) instanceMatrix.needsUpdate = true;
    for (const mesh of this.meshes) {
      mesh.count = count;
      mesh.visible = count > 0;
    }
  }
}

/**
 * 映る分だけを描いてよい物の印を付ける。置いたあとで、場所、見え隠れ、色を1つずつ変える物には付けない。
 * 大きさだけで選ばないのは、並びの順を使って揺れる草や、動く羊まで入れ替えてしまうため。
 */
export function keepStill(mesh) {
  mesh.userData.still = true;
  return mesh;
}

/** エリアの物の中から、選り分けると得な物を集める。坂の上へ持ち上げるなど、場所を動かし終えてから呼ぶ。 */
export function scatteredIn(detail) {
  const shared = new Map();
  for (const mesh of detail.children) {
    if (!mesh.userData.still || mesh.count * trianglesOf(mesh.geometry) < WORTH_CHOOSING) continue;
    mesh.updateWorldMatrix(true, false);
    shared.set(mesh.instanceMatrix, [...(shared.get(mesh.instanceMatrix) ?? []), mesh]);
  }
  return [...shared.values()].map((meshes) => new Scattered(meshes));
}
