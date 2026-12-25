// 里の畑と粉屋の決まり。摘む、ひく、焼くと、その記録。描画に依存しない。
import type { Drawer } from "./drawer.ts";
import { DISHES } from "./meal.ts";

export type Material = "flower" | "tea" | "flour";
export type Baked = "petalbread" | "teacookie" | "flowercake";

export const MATERIALS: Record<Material, string> = { flower: "花", tea: "茶葉", flour: "粉" };
export const RECIPES: Record<Baked, Partial<Record<Material, number>>> = {
  petalbread: { flower: 2, flour: 1 },
  teacookie: { tea: 2, flour: 1 },
  flowercake: { flower: 2, tea: 2, flour: 2 },
};
/** 1回で手に入る数。 */
export const HANDFUL = 2;
/** 摘んだ所が、また摘めるようになるまで。 */
export const REGROW_SECONDS = 60;
export const BAKE_SECONDS = 6;
/** 1種類を持てる数。 */
export const CARRY_LIMIT = 20;

const MATERIAL_IDS = Object.keys(MATERIALS) as Material[];
export const BAKED_IDS = Object.keys(RECIPES) as Baked[];

/** 今ある種類の、正しい数だけを戻す。壊れた記録でも遊べるようにする。 */
const countsOf = <K extends string>(ids: K[], saved: any, limit: number) => Object.fromEntries(ids.map((id) => {
  const count = saved?.[id];
  return [id, Number.isSafeInteger(count) && count > 0 ? Math.min(count, limit) : 0];
})) as Record<K, number>;

export class Harvest {
  drawer: Drawer;
  materials: Record<Material, number>;
  /** 食べずに持っている、焼いた物。 */
  foods: Record<Baked, number>;
  /** これまでに焼いた回数。 */
  baked: Record<Baked, number>;
  /** 摘む所ごとの、また摘めるまでの秒数。 */
  waits: number[];
  baking: { id: Baked; left: number } | null = null;

  constructor(drawer: Drawer, patches: number) {
    this.drawer = drawer;
    const saved = drawer.read();
    this.materials = countsOf(MATERIAL_IDS, saved?.materials, CARRY_LIMIT);
    this.foods = countsOf(BAKED_IDS, saved?.foods, CARRY_LIMIT);
    this.baked = countsOf(BAKED_IDS, saved?.baked, Number.MAX_SAFE_INTEGER);
    this.waits = Array.from({ length: patches }, () => 0);
  }

  save() {
    this.drawer.write({ materials: this.materials, foods: this.foods, baked: this.baked });
  }

  /** 手に入れた数を返す。もう持てなければ0。 */
  gain(material: Material) {
    const got = Math.min(HANDFUL, CARRY_LIMIT - this.materials[material]);
    this.materials[material] += got;
    if (got) this.save();
    return got;
  }

  ripe(patch: number) {
    return this.waits[patch] <= 0;
  }

  pick(patch: number, material: Material) {
    const got = this.ripe(patch) ? this.gain(material) : 0;
    if (got) this.waits[patch] = REGROW_SECONDS;
    return got;
  }

  lacks(id: Baked) {
    return MATERIAL_IDS.filter((material) => this.materials[material] < (RECIPES[id][material] ?? 0));
  }

  /** 焼き始めたら true。材料は、焼き始めに減る。 */
  bake(id: Baked) {
    if (this.baking || this.lacks(id).length || this.foods[id] >= CARRY_LIMIT) return false;
    for (const material of MATERIAL_IDS) this.materials[material] -= RECIPES[id][material] ?? 0;
    // 焼いている途中で閉じても、材料だけがなくならないよう、記録は焼き上がりで残す
    this.baking = { id, left: BAKE_SECONDS };
    return true;
  }

  /** 食べ終えた物を減らす。 */
  eat(id: Baked) {
    if (!this.foods[id]) return false;
    this.foods[id]--;
    this.save();
    return true;
  }

  /** 焼き上がった刻みだけ、その品を返す。 */
  update(dt: number): Baked | null {
    this.waits = this.waits.map((left) => Math.max(0, left - dt));
    if (!this.baking) return null;
    this.baking.left -= dt;
    if (this.baking.left > 0) return null;
    const { id } = this.baking;
    this.baking = null;
    this.foods[id]++;
    this.baked[id]++;
    this.save();
    return id;
  }
}

/** 「花2、粉1」のように、材料を並べる。 */
export const recipeText = (id: Baked) => MATERIAL_IDS.filter((m) => RECIPES[id][m]).map((m) => `${MATERIALS[m]}${RECIPES[id][m]}`).join("、");
export const nameOf = (id: Baked) => DISHES[id].name;
