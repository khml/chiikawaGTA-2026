// 動いていない物の位置を、毎コマ計算し直さない。町の物の大半は止まっているが、three.js は見えるエリアの物をすべて計算し直す。
import * as THREE from "three";

/** 前に計算したときの位置、向き、大きさ。 */
const PLACED = Symbol("placed");
/** 前に計算したときの親。動いていなくても、付け替えたら場所が変わる。 */
const HOLDER = Symbol("holder");

/**
 * 物ごとに matrixAutoUpdate を消すやり方は採らない。壊れて飛ぶ、膨らむ、揺れるなど、あとから動かす所のすべてで付け直しが要り、忘れると物が止まって見える。
 * @this {THREE.Object3D & { [PLACED]?: number[], [HOLDER]?: THREE.Object3D | null }}
 * @param {boolean} [force]
 */
function updateMatrixWorld(force) {
  if (this.matrixAutoUpdate) {
    const { position: p, quaternion: q, scale: s } = this;
    const last = this[PLACED];
    if (!last) {
      this[PLACED] = [p.x, p.y, p.z, q.x, q.y, q.z, q.w, s.x, s.y, s.z];
      this.updateMatrix();
    } else if (last[0] !== p.x || last[1] !== p.y || last[2] !== p.z || last[3] !== q.x || last[4] !== q.y || last[5] !== q.z || last[6] !== q.w
      || last[7] !== s.x || last[8] !== s.y || last[9] !== s.z) {
      // 毎コマ動く物でごみを出さないよう、配列は作り直さない
      last[0] = p.x; last[1] = p.y; last[2] = p.z;
      last[3] = q.x; last[4] = q.y; last[5] = q.z; last[6] = q.w;
      last[7] = s.x; last[8] = s.y; last[9] = s.z;
      this.updateMatrix();
    }
  } else if (this[PLACED]) this[PLACED] = undefined; // 直に書いた matrix を、自動へ戻したあとまで残さない
  if (this[HOLDER] !== this.parent) {
    this[HOLDER] = this.parent;
    this.matrixWorldNeedsUpdate = true;
  }
  if (this.matrixWorldNeedsUpdate || force) {
    if (this.matrixWorldAutoUpdate) {
      if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      else this.matrixWorld.copy(this.matrix);
    }
    this.matrixWorldNeedsUpdate = false;
    force = true;
  }
  const { children } = this;
  for (let i = 0; i < children.length; i++) children[i].updateMatrixWorld(force);
}

/** three.js のすべての物に効かせる。町へ足したあとに matrix を直に書き替えるなら、matrixAutoUpdate を false にし、matrixWorldNeedsUpdate を true にすること。pivot は使えない。 */
export function skipStillObjects() {
  THREE.Object3D.prototype.updateMatrixWorld = updateMatrixWorld;
}
