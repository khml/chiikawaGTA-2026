// 強くぶつかった手応えの、画面の揺れ。描画は扱わず、毎コマのカメラのずれを返す。
import type { Blow } from "./damage.ts";
import { damageFor } from "./damage.ts";
import { hitStrength } from "./impact-sounds.ts";
import { SHAKE_REACH, SHAKE_SECONDS } from "./tuning.ts";

export { SHAKE_REACH, SHAKE_SECONDS };

const STILL = { x: 0, y: 0 };

export class Shake {
  /** 揺れを減らす設定の機器なら true を返す。 */
  reducedMotion: () => boolean;
  strength = 0;
  /** 揺れが残る秒数。 */
  left = 0;

  constructor(reducedMotion = () => false) {
    this.reducedMotion = reducedMotion;
  }

  /** hits は collideCar のこのコマの衝突。車が傷む衝突だけを、音と同じ強さで揺らす。 */
  hit(hits: Blow[]) {
    const strength = Math.max(0, ...hits.filter((h) => damageFor(h) > 0).map(hitStrength));
    if (strength <= (this.strength * this.left) / SHAKE_SECONDS) return;
    this.strength = strength;
    this.left = SHAKE_SECONDS;
  }

  /** blocked はお店や一覧を開いている間。開く前の揺れは、閉じたあとに持ち越さない。 */
  update(dt: number, blocked = false) {
    if (blocked || this.reducedMotion()) this.left = 0;
    else this.left = Math.max(0, this.left - dt);
    if (!this.left) return STILL;
    const reach = (SHAKE_REACH * this.strength * this.left) / SHAKE_SECONDS;
    const t = SHAKE_SECONDS - this.left;
    return { x: reach * Math.sin(t * 75), y: reach * 0.7 * Math.sin(t * 97) };
  }
}
