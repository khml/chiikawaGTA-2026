// 描画に依存しない、食事の決まり。品と値段、効き目、食べられる条件を持つ。場所は各エリアの area.ts にある。

import type { Point } from "./movement.ts";

type EffectKind = "speed" | "reach" | "jump";
export interface Dish { name: string; price: number; effect: EffectKind }
/** エリアに置く食事の場所。look は、食べる間に向く先。 */
interface MealSpot extends Point { look: Point; [extra: string]: any }

export const MEAL_SECONDS = 90;
export const EATING_SECONDS = 3;
export const BOOST_SPEED = 1.5;
/** 跳び上がる速さ。高さは増えるが、当たり判定は地面の上の位置だけで決まるので、物は越えられない。 */
export const HIGH_JUMP = 5;
export const EXTRA_REACH = 0.4;
export const MEAL_REACH = 1.1;
/** 食べる仲間の位置。操作中の子から見た [横, 前]。真後ろはカメラをふさぐので使わない。 */
export const MEAL_SEATS = [[-0.85, 0.25], [0.85, 0.25], [-1.6, 0.8]];

export const DISHES: Record<string, Dish> = {
  ramen: { name: "ラーメン", price: 80, effect: "speed" },
  potluck: { name: "持ち寄りごはん", price: 60, effect: "reach" },
  candy: { name: "わたあめ", price: 40, effect: "jump" },
  apple: { name: "りんごあめ", price: 40, effect: "jump" },
  crepe: { name: "クレープ", price: 40, effect: "jump" },
  // 里の石がまで自分で焼いた物。材料を集めるので、代金はかからない
  petalbread: { name: "花びらパン", price: 0, effect: "reach" },
  teacookie: { name: "お茶のクッキー", price: 0, effect: "speed" },
  flowercake: { name: "花茶ケーキ", price: 0, effect: "jump" },
};

export const EFFECTS: Record<EffectKind, { label: string; note: string }> = {
  speed: { label: "足が速い", note: "足が速くなる" },
  reach: { label: "よく拾える", note: "拾える範囲が広がる" },
  jump: { label: "高く跳べる", note: "高く跳べる" },
};

/** 効き目は1つだけ。新しく食べると、前の効き目は残り時間ごと入れ替わる。 */
export class Effect {
  kind: EffectKind | null = null;
  /** 効いている残りの秒数。 */
  left = 0;

  take(kind: EffectKind | null, seconds: number) {
    this.kind = seconds > 0 ? kind : null;
    this.left = seconds;
  }

  update(dt: number) {
    this.left = Math.max(0, this.left - dt);
    if (!this.left) this.kind = null;
  }

  get label() {
    return EFFECTS[this.kind]?.label ?? "";
  }

  /** 歩く速さに掛ける倍率。 */
  get speed() {
    return this.kind === "speed" ? BOOST_SPEED : 1;
  }

  /** 跳び上がる速さ。効いていなければ undefined で、ふだんの跳び方になる。 */
  get jumpSpeed() {
    return this.kind === "jump" ? HIGH_JUMP : undefined;
  }

  /** 物を拾える距離に足す長さ。 */
  get reach() {
    return this.kind === "reach" ? EXTRA_REACH : 0;
  }
}

/** 食べ始められない理由。食べられるなら null。 */
export function mealRefusal({ driving, mission, concert, photo, panel, indoors, inWater, tumbling }:
  Partial<Record<"driving" | "mission" | "concert" | "photo" | "panel" | "indoors" | "inWater" | "tumbling", unknown>>) {
  if (driving) return "運転中は、食べられないよ";
  if (mission) return "依頼の途中は、食べられないよ";
  if (concert) return "演奏が終わってから食べよう";
  if (photo) return "写真を撮り終えてから食べよう";
  if (panel) return "画面を閉じてから食べよう";
  if (indoors) return "おうちの中では、食べられないよ";
  if (inWater) return "水の中では、食べられないよ";
  if (tumbling) return "起き上がってから食べよう";
  return null;
}

/** 食べている途中の時間。 */
export class Eating {
  dish: any = null;
  /** 食べ終えるまでの秒数。 */
  left = 0;

  get active() {
    return this.dish !== null;
  }

  start(dish: unknown) {
    this.dish = dish;
    this.left = EATING_SECONDS;
  }

  /** 途中でやめる。食べ終えていないので、払わず、効き目もない。 */
  cancel() {
    this.dish = null;
  }

  /** 食べ終えたコマだけ、その品を返す。 */
  update(dt: number) {
    if (!this.active) return null;
    this.left -= dt;
    if (this.left > 0) return null;
    const { dish } = this;
    this.dish = null;
    return dish;
  }
}

/** エリアの定義に置いた食事の場所を、世界の座標にして返す。 */
export function mealSpotsIn({ meals = [], center = { x: 0, z: 0 } }: { meals?: MealSpot[]; center?: Point }): MealSpot[] {
  const move = ({ x, z }: Point) => ({ x: x + center.x, z: z + center.z });
  return meals.map((spot) => ({ ...spot, ...move(spot), look: move(spot.look) }));
}

/** position から食べられる、いちばん近い場所。gap は場所までの距離。無ければ undefined。 */
export function mealSpotAt(spots: MealSpot[], position: Point) {
  return spots.map((spot) => ({ ...spot, gap: Math.hypot(spot.x - position.x, spot.z - position.z) }))
    .filter(({ gap }) => gap < MEAL_REACH)
    .sort((a, b) => a.gap - b.gap)[0];
}
