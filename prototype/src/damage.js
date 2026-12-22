// 描画に依存しない、車の傷みの決まり。運転する車にも町の車にも使える。
import { PLANT_FRAGILITY } from "./destruction.js";
import {
  DAMAGE_PER_IMPACT_SPEED, DAMAGE_STAGES, HARMLESS_IMPACT_SPEED, REPAIR_SECONDS,
  SMOKING_CAR_TOP_SPEED_RATIO, TREE_BREAK_DAMAGE, WRECKED,
} from "./tuning.js";

export { DAMAGE_STAGES, REPAIR_SECONDS, WRECKED };


const isTree = (o) => (o.fragility ?? PLANT_FRAGILITY[o.kind]) === "tree";

/** 衝突1つで増える傷み。 */
export function damageFor({ target, impact, broke }) {
  if (broke) return isTree(target) ? TREE_BREAK_DAMAGE : 0;
  return Math.max(0, impact - HARMLESS_IMPACT_SPEED) * DAMAGE_PER_IMPACT_SPEED;
}

export class CarDamage {
  constructor() {
    this.repair();
  }

  get stage() {
    return DAMAGE_STAGES.filter((limit) => this.amount >= limit).length;
  }

  get wrecked() {
    return this.amount >= WRECKED;
  }

  get speedFactor() {
    return this.stage >= 3 ? SMOKING_CAR_TOP_SPEED_RATIO : 1;
  }

  /**
   * collideCar の hits（1コマ分）の分だけ傷む。limit はぶつけた側の最高速。
   * 対向車との正面衝突は相対の速さが2台分になるので、そこで打ち切って壁より極端に傷まないようにする。
   */
  apply(hits, limit = Infinity) {
    // 角に当たると同じ衝突が相手の数だけ並ぶので、足さずに一番強いものを取る
    this.amount = Math.min(WRECKED, this.amount + Math.max(0, ...hits.map((h) => damageFor({ ...h, impact: Math.min(h.impact, limit) }))));
  }

  /** 傷みきった車だけが、時間で直る。途中まで傷んだ車はお金で直す（repair を呼ぶ）。 */
  update(dt) {
    if (!this.wrecked) return;
    this.wreckedSeconds += dt;
    if (this.wreckedSeconds >= REPAIR_SECONDS) this.repair();
  }

  repair() {
    this.amount = 0;
    this.wreckedSeconds = 0;
  }

  /** 傷みきった車は、アクセルが効かず、惰性で止まる。 */
  restrict(input) {
    return this.wrecked ? { ...input, forward: false, back: false } : input;
  }
}
