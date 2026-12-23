// 車の種類、色、飾りの表と、走る性能の決まり。描画に依存しない。
import { MAX_SPEED, TURBO_SPEED } from "./vehicle.ts";

type Slot = "type" | "color" | "flag" | "rack" | "sticker" | "light";
/** 項目ごとに選んだ品の id。null は、何も付けない。 */
export type CarStyle = Record<Slot, string | null>;
interface GarageItem { id: string | null; name: string; price: number; hex?: string; needs?: string }
interface CarType {
  name: string; price: number; note: string; maxSpeed: number;
  accel: number; turn: number; grip: number; cargo: number; offroad: number; plow: number; weight: number;
}
interface GarageRecord { owned: string[]; cars: CarStyle[]; gold: boolean }

/**
 * 性能は maxSpeed（m/s）のほかは、いつもの車を1とした倍率。
 *   accel   加速
 *   turn    曲がりやすさ
 *   grip    滑りにくさ（ブレーキの効きと、ハンドルの戻りの速さ）
 *   offroad 道から外れたときに出せる最高速の割合
 *   plow    茂みや柵を壊したときに失う速さ。小さいほど荒れた所に強い
 *   weight  重さ。重いほど、押した相手が遠くまで滑り、自分は速さを失わず、反動で揺れない。
 *           走り方（最高速、加速、曲がり、止まり方）には効かせない。依頼の制限時間は、今の走り方に合わせてある
 * cargo は、一度に積める荷物の数。
 * 当たり判定の大きさは種類で変えない。道の幅、駐車、降りる場所、町の車とのすれ違いが保てなくなる。
 */
export const CAR_TYPES: Record<string, CarType> = {
  standard: { name: "いつもの車", price: 0, note: "どこでも走りやすい", maxSpeed: MAX_SPEED, accel: 1, turn: 1, grip: 1, cargo: 1, offroad: 1, plow: 1, weight: 1 },
  mame: { name: "まめ車", price: 600, note: "小回りがきく。ゆっくりめ", maxSpeed: 7.4, accel: 1.2, turn: 1.3, grip: 1.1, cargo: 1, offroad: 0.85, plow: 1.2, weight: 0.8 },
  nimotsu: { name: "にもつ車", price: 700, note: "荷物を2つ積める。ゆっくりめ", maxSpeed: 7.2, accel: 0.85, turn: 0.9, grip: 1.15, cargo: 2, offroad: 0.9, plow: 0.8, weight: 1.4 },
  nohara: { name: "のはら車", price: 900, note: "草の上でも遅くならない", maxSpeed: 7.8, accel: 1, turn: 1, grip: 1.2, cargo: 1, offroad: 1, plow: 0.35, weight: 1.15 },
  hayate: { name: "はやて車", price: 1200, note: "いちばん速い。滑りやすく、草の上は苦手", maxSpeed: 9.6, accel: 1.3, turn: 0.95, grip: 0.8, cargo: 1, offroad: 0.7, plow: 1, weight: 0.9 },
};

/** ターボは、どの種類も同じ割合で速くする。いつもの車は、これまでと同じ速さになる。 */
export const topSpeedOf = (type: Pick<CarType, "maxSpeed">, turbo: boolean) => type.maxSpeed * (turbo ? TURBO_SPEED / MAX_SPEED : 1);

export const GOLD = "#ffc21a";

/** 先頭の3色は、乗れる車3台の元の色で、順番も同じ。needs は、お店で持っていないと選べない品。 */
export const COLORS: GarageItem[] = [
  { id: "pink", name: "もも", hex: "#f7a8b8", price: 0 },
  { id: "sky", name: "そら", hex: "#8cc6ee", price: 0 },
  { id: "yellow", name: "きいろ", hex: "#f9d977", price: 0 },
  { id: "green", name: "みどり", hex: "#a8d98a", price: 100 },
  { id: "purple", name: "むらさき", hex: "#c7aee8", price: 100 },
  { id: "red", name: "あか", hex: "#ef7f72", price: 100 },
  { id: "white", name: "しろ", hex: "#fbf7ee", price: 100 },
  { id: "gold", name: "金色", hex: GOLD, price: 0, needs: "gold" },
];

const none = (name = "なし"): GarageItem => ({ id: null, name, price: 0 });

/** ガレージで選ぶ順の項目。id が null の物は、何も付けない状態。 */
export const SLOTS: Record<Slot, { name: string; items: GarageItem[] }> = {
  type: { name: "車", items: Object.entries(CAR_TYPES).map(([id, { name, price }]) => ({ id, name, price })) },
  color: { name: "色", items: COLORS },
  flag: { name: "屋根の旗", items: [none(), { id: "on", name: "旗", price: 150 }] },
  rack: { name: "荷台", items: [none(), { id: "on", name: "荷台", price: 200 }] },
  sticker: { name: "ステッカー", items: [none(), { id: "star", name: "星", price: 100 }, { id: "flower", name: "花", price: 100 }] },
  light: {
    name: "灯りの色",
    items: [none("いつもの色"), { id: "sky", name: "そら", price: 150 }, { id: "peach", name: "もも", price: 150 }, { id: "mint", name: "わかば", price: 150 }],
  },
};

/** ガレージで変えられる車の数。町に最初に並ぶ3台。 */
export const GARAGE_CARS = 3;

/** 何も変えていない車の姿。 */
export const plainStyle = (): CarStyle => ({ type: "standard", color: null, flag: null, rack: null, sticker: null, light: null });
const itemOf = (slot: string, id: string | null) => SLOTS[slot as Slot]?.items.find((item) => item.id === id);
const keyOf = (slot: string, id: string | null) => `${slot}:${id}`;

/** 3台の車の姿と、ガレージで買った物。wallet は money を持つもの、drawer は drawer.ts の引き出し。 */
export class Garage {
  wallet: { money: number };
  drawer: { read(): any; write(record: GarageRecord): void } | null;
  owned: Set<string>;
  cars: CarStyle[];
  gold: boolean;

  constructor(wallet: Garage["wallet"], drawer: Garage["drawer"] = null) {
    this.wallet = wallet;
    this.drawer = drawer;
    this.load(drawer?.read());
  }

  load(saved: any) {
    const owned = Array.isArray(saved?.owned) ? saved.owned : [];
    this.owned = new Set(Object.entries(SLOTS).flatMap(([slot, { items }]) =>
      items.filter(({ id, price }) => price && owned.includes(keyOf(slot, id))).map(({ id }) => keyOf(slot, id))));
    this.cars = Array.from({ length: GARAGE_CARS }, (_, i) => {
      const style = plainStyle();
      for (const slot of Object.keys(style) as Slot[]) {
        const item = itemOf(slot, saved?.cars?.[i]?.[slot]);
        if (item && this.has(slot, item)) style[slot] = item.id;
      }
      return style;
    });
    this.gold = saved?.gold === true;
  }

  save() {
    this.drawer?.write({ owned: [...this.owned], cars: this.cars, gold: this.gold });
  }

  has(slot: string, { id, price }: Pick<GarageItem, "id" | "price">) {
    return !price || this.owned.has(keyOf(slot, id));
  }

  /** 3台以外の車と、借りた車は、何も変えていない姿。 */
  styleOf(index: number) {
    return this.cars[index] ?? plainStyle();
  }

  /**
   * お店の金色の塗装を使い始めたら、ガレージで選んだ色を外して3台とも金色にする。
   * 外さないと、色を選んだ車は、金色を使っても見た目が変わらない。
   */
  syncGold(on: boolean) {
    if (on === this.gold) return;
    if (on) this.cars.forEach((style) => (style.color = null));
    this.gold = on;
    this.save();
  }

  /** 車の塗りの色。金色を持っていない記録で金色が残っていても、元の色にする。 */
  paintOf(index: number, { goldOn, goldOwned }: { goldOn: boolean; goldOwned: boolean }) {
    const chosen = COLORS.find(({ id }) => id === this.styleOf(index).color);
    if (chosen && (!chosen.needs || goldOwned)) return chosen.hex;
    return goldOn ? GOLD : COLORS[index % GARAGE_CARS].hex;
  }

  /**
   * index の車の slot を id にする。持っていなければ代金を払ってから。買った物は3台で使える。
   * owns(品の id) はお店の持ち物を返す。変えたら "bought" か "set"、できなければ null。
   */
  choose(index: number, slot: Slot, id: string | null, owns: (id: string) => boolean = () => false): "bought" | "set" | null {
    const style = this.cars[index];
    const item = itemOf(slot, id);
    if (!style || !item || (item.needs && !owns(item.needs))) return null;
    const buying = !this.has(slot, item);
    if (buying) {
      if (this.wallet.money < item.price) return null;
      this.wallet.money -= item.price;
      this.owned.add(keyOf(slot, id));
    }
    style[slot] = id;
    this.save();
    return buying ? "bought" : "set";
  }
}
