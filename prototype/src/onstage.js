// 1コマに映る物だけに、位置の計算と、描く物を選ぶ手間をかける。町には、いまは見えない物のほうが多い。
import * as THREE from "three";

const usual = THREE.Object3D.prototype.updateMatrixWorld;

/** 見えている物の位置を計算し直す。隠れた物は、また見えたコマに、中までまとめて計算し直す。 */
function placeShown(object, force) {
  if (object.matrixAutoUpdate) object.updateMatrix();
  if (object.matrixWorldNeedsUpdate || force) {
    if (object.matrixWorldAutoUpdate) {
      if (object.parent) object.matrixWorld.multiplyMatrices(object.parent.matrixWorld, object.matrix);
      else object.matrixWorld.copy(object.matrix);
    }
    object.matrixWorldNeedsUpdate = false;
    force = true;
  }
  for (const child of object.children) {
    // 隠れている間に親が動いても、印が残っていれば、見えたときに古い場所へ描かれない
    if (!child.visible) child.matrixWorldNeedsUpdate = true;
    // 骨で動く体のように、自分の計算の仕方を持つ物は、任せる
    else if (child.updateMatrixWorld === usual) placeShown(child, force);
    else child.updateMatrixWorld(force);
  }
}

/** @param {THREE.Scene} scene */
export function skipHidden(scene) {
  scene.updateMatrixWorld = (force = false) => placeShown(scene, force);
}

const reach = new THREE.Sphere();

/**
 * 画面にも影にも入らない物を隠し、隠した物を返す。描いたら visible を戻すこと。遊びの計算は、visible を「町にいるか」に使っている。
 * @param {Iterable<THREE.Object3D>} objects 町にじかに置いた物
 * @param {number} radius 足もとから、いちばん遠い部品まで
 * @param {THREE.Frustum} view
 * @param {THREE.Frustum | null} shade 影の範囲。影を描かないなら null
 */
export function hideUnseen(objects, radius, view, shade) {
  const hidden = [];
  for (const object of objects) {
    if (!object.visible) continue;
    reach.set(object.position, radius);
    if (view.intersectsSphere(reach) || shade?.intersectsSphere(reach)) continue;
    object.visible = false;
    hidden.push(object);
  }
  return hidden;
}
