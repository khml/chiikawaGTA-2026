// 画面に映っているかの判定。町の車を、見えている所で消したり出したりしないために使う。
import * as THREE from "three";
import { TOWN_HALF, viewStretch } from "./layout.js";
import type { Point } from "./movement.ts";

// これより遠い車は、霞んで小さいので、映っていても出し入れに気づかれない
const FAR_ENOUGH = 30 * viewStretch(TOWN_HALF);
// 車の全体と影が収まる大きさ
const CAR_REACH = 2;

/** camera の今の位置と画角で、世界の点 { x, z } にある車が見えるかを返す関数。 */
export function sightOf(camera: THREE.PerspectiveCamera) {
  camera.updateMatrixWorld();
  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const eye = camera.position.clone();
  return ({ x, z }: Point) => Math.hypot(x - eye.x, z - eye.z) < FAR_ENOUGH
    && frustum.intersectsSphere(new THREE.Sphere(new THREE.Vector3(x, 0.8, z), CAR_REACH));
}
