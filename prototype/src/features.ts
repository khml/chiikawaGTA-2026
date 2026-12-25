// 町に足した遊びのまとめ役。main.js が遊びを1つずつ知らなくて済むよう、同じ窓口で受け持つ。
import { nearest } from "./action.ts";
import type { Herd } from "./herd.js";
import type { Circle, Point } from "./movement.ts";

interface ButtonRole { label: string; use(...args: any[]): unknown }

/** 遊びは次のうち、要るものだけを持つ。ほかに、確認や画面が使う欄を足してよい。 */
export interface Feature {
  id?: string;
  /** 画面を開いている間 true。町の時間が止まる。 */
  open?: boolean;
  /** 画面の位置（getBoundingClientRect の値）。キャラを隠さないようカメラを寄せる。 */
  box?: any;
  close?(): void;
  /** その場で遊んでいる間の、行動ボタンの役目。町は動き、操作中のキャラは歩けない。 */
  busy?: ButtonRole | null;
  /** ジャンプのボタンの役目を替える間だけ持つ。use は、押し続けた分なら true を受け取る。 */
  action?: ButtonRole | null;
  /** 行動ボタンの相手。いなければ null。 */
  target?(at: any): (ButtonRole & { gap: number }) | null | undefined;
  /** 通れない物。 */
  solids?: Circle[];
  /** 乗り物に乗せてもらっていて、依頼の印に触れない間は true。 */
  aboard?: boolean;
  /** 走る乗り物。町の車と住人がよける。solids にも入れること。 */
  vehicles?: Circle[];
  /** 毎刻み動く見た目。描く速さが刻みと違っても、なめらかに見せる。 */
  moving?: any[];
  /** 同じ形の物をまとめて描く物。描く直前に、映る分を集め直す。 */
  herd?: Herd;
  /** カメラの映す所。ふだんは null。 */
  shot?: { focus: any; distance: number } | null;
  /** 呼んでいない仲間の動きを引き受ける。引き受けないなら null。 */
  drive?(character: any): any;
  /** 仲間が歩き回りで p を休む所にしてよいか。 */
  mayRest?(p: Point): boolean;
  /**
   * step を呼ぶ間隔の秒数。省くか0なら毎刻み。目の前で動く物は減らさない。状況で変えるときは get で書く。
   * 飛ばした分の時間は次の回の dt にまとめるので、step の側で数えなくてよい。
   */
  every?: number;
  /** 毎刻み（every があれば、その間隔で）呼ぶ。paused の間は、町の時間に合わせて止める。 */
  step?(dt: number, now: { indoors: any; paused: boolean }): void;
  [extra: string]: any;
}

// 刻みを足し合わせた誤差で、1刻み遅れるのを防ぐ
const SLACK_SECONDS = 1e-6;

export class Features {
  list: Feature[];
  /** owed はまだ渡していない秒数、left は次に進めるまでの秒数。 */
  #turns = new Map<Feature, { owed: number; left: number }>();
  #hurried = false;
  #before = { indoors: null, paused: false };

  constructor(list: Feature[] = []) {
    this.list = list;
  }

  add(...features: Feature[]) {
    this.list.push(...features);
  }

  get(id: string) {
    return this.list.find((feature) => feature.id === id);
  }

  get panel() {
    return this.list.find(({ open }) => open);
  }

  get open() {
    return Boolean(this.panel);
  }

  get busy() {
    return this.first("busy");
  }

  get action() {
    return this.first("action");
  }

  get shot() {
    return this.first("shot");
  }

  get solids(): Circle[] {
    return this.list.flatMap(({ solids = [] }) => solids);
  }

  get aboard() {
    return this.list.some(({ aboard }) => aboard);
  }

  get vehicles(): Circle[] {
    return this.list.flatMap(({ vehicles = [] }) => vehicles);
  }

  get moving(): any[] {
    return this.list.flatMap(({ moving = [] }) => moving);
  }

  get herded(): { herd: Herd }[] {
    return this.list.flatMap(({ herd }) => (herd ? [{ herd }] : []));
  }

  first<K extends "busy" | "action" | "shot">(name: K): Feature[K] | null {
    return this.list.map((feature) => feature[name]).find(Boolean) ?? null;
  }

  close() {
    for (const feature of this.list) if (feature.open) feature.close();
  }

  target(at: any) {
    return nearest(...this.list.map((feature) => feature.target?.(at))) ?? null;
  }

  drive(character: any) {
    for (const feature of this.list) {
      const move = feature.drive?.(character);
      if (move) return move;
    }
    return null;
  }

  mayRest(p: Point) {
    return this.list.every((feature) => feature.mayRest?.(p) ?? true);
  }

  /** 次の刻みでは、間を空けている遊びもすべて進める。時間だけを進めた確認が、進む前の町を見ないようにする。 */
  hurry() {
    this.#hurried = true;
  }

  step(dt: number, now: { indoors: any; paused: boolean }) {
    // 部屋の出入りや画面の開け閉めは、間を空けずに伝える。時間を止めて描く確認（dt が0）も、置き直した町に合わせる
    const all = this.#hurried || !dt || now.indoors !== this.#before.indoors || now.paused !== this.#before.paused;
    this.#hurried = false;
    this.#before = { indoors: now.indoors, paused: now.paused };
    this.list.forEach((feature, i) => {
      if (!feature.step) return;
      const every = feature.every ?? 0;
      let turn = this.#turns.get(feature);
      if (!turn) this.#turns.set(feature, (turn = { owed: 0, left: 0 }));
      turn.owed += dt;
      turn.left = Math.min(turn.left, every) - dt;
      if (!all && turn.left > SLACK_SECONDS) return;
      // 一斉に進めたあとは、次の番をずらす。そろったままだと、間を空けた遊びが同じ刻みに重なり、そのコマだけ長くなる
      if (dt) turn.left = all ? (every * (i + 1)) / this.list.length : every;
      const { owed } = turn;
      if (dt) turn.owed = 0;
      feature.step(dt && owed, now);
    });
  }
}
