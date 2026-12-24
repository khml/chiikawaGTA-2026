// 海の家の食べ物と、買って座って休む決まり。効き目は町の食事（meal.ts）と1つを分け合う。描画は扱わない。
import { type Dish, EATING_SECONDS, MEAL_SECONDS, mealRefusal } from "../../meal.ts";
import type { Shop } from "../../shop.ts";

export const SNACKS: Record<string, Dish> = {
  kakigori: { name: "かき氷", price: 40, effect: "jump" },
  corn: { name: "焼きとうもろこし", price: 60, effect: "reach" },
  yakisoba: { name: "焼きそば", price: 80, effect: "speed" },
};

/** 注文できない理由。できるなら null。 */
export const snackRefusal = (id: string, money: number, state: Parameters<typeof mealRefusal>[0]) =>
  mealRefusal(state) ?? (money < SNACKS[id].price ? `お金が足りないよ（${SNACKS[id].price}円）` : null);

// Shop.dine は町の品の表しか引けないので、ここで払う
function pay(shop: Shop, { price, effect }: Dish) {
  if (shop.wallet.money < price) return false;
  shop.wallet.money -= price;
  shop.effect.take(effect, MEAL_SECONDS);
  shop.save();
  return true;
}

/** いすに座っている間。食べ終えるまでに立てば、代金は払わない。 */
export class Rest {
  phase: "idle" | "eating" | "resting" = "idle";
  snack: string | null = null;
  private left = 0;

  get seated() {
    return this.phase !== "idle";
  }

  sit(id: string) {
    this.phase = "eating";
    this.snack = id;
    this.left = EATING_SECONDS;
  }

  stand() {
    this.phase = "idle";
    this.snack = null;
  }

  /** 食べ終えたコマだけ、払えたかを { id, paid } で返す。そのあとは、立つまで座って休む。 */
  update(dt: number, shop: Shop) {
    if (this.phase !== "eating") return null;
    this.left -= dt;
    if (this.left > 0) return null;
    this.phase = "resting";
    return { id: this.snack, paid: pay(shop, SNACKS[this.snack]) };
  }
}
