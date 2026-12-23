// 描画に依存しない、車の傷みの決まり。運転する車にも町の車にも使える。
import { PLANT_FRAGILITY } from "./destruction.ts";
import type { Obstacle } from "./movement.ts";
import {
  DAMAGE_PER_IMPACT_SPEED, DAMAGE_STAGES, HARMLESS_IMPACT_SPEED, REPAIR_SECONDS,
  SMOKING_CAR_TOP_SPEED_RATIO, TREE_BREAK_DAMAGE, WRECKED,
} from "./tuning.ts";
import type { DriveInput, Hit } from "./vehicle.ts";

export { DAMAGE_STAGES, REPAIR_SECONDS, WRECKED };

/** 傷みと音の強さを決めるのに要る、衝突の一部。 */
export type Blow = Pick<Hit, "target" | "impact" | "broke">;

const isTree = (o: Obstacle) => (o.fragility ?? PLANT_FRAGILITY[o.kind]) === "tree";

/** 衝突1つで増える傷み。 */
export function damageFor({ target, impact, broke }: Blow) {
  if (broke) return isTree(target) ? TREE_BREAK_DAMAGE : 0;
  return Math.max(0, impact - HARMLESS_IMPACT_SPEED) * DAMAGE_PER_IMPACT_SPEED;
}

export class CarDamage {
  amount = 0;
  wreckedSeconds = 0;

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
  apply(hits: Blow[], limit = Infinity) {
    // 角に当たると同じ衝突が相手の数だけ並ぶので、足さずに一番強いものを取る
    this.amount = Math.min(WRECKED, this.amount + Math.max(0, ...hits.map((h) => damageFor({ ...h, impact: Math.min(h.impact, limit) }))));
  }

  /** 傷みきった車だけが、時間で直る。途中まで傷んだ車はお金で直す（repair を呼ぶ）。 */
  update(dt: number) {
    if (!this.wrecked) return;
    this.wreckedSeconds += dt;
    if (this.wreckedSeconds >= REPAIR_SECONDS) this.repair();
  }

  repair() {
    this.amount = 0;
    this.wreckedSeconds = 0;
  }

  /** 傷みきった車は、アクセルが効かず、惰性で止まる。 */
  restrict(input: DriveInput): DriveInput {
    return this.wrecked ? { ...input, forward: false, back: false } : input;
  }
}
