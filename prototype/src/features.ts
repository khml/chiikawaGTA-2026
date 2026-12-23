// 町に足した遊びのまとめ役。main.js が遊びを1つずつ知らなくて済むよう、同じ窓口で受け持つ。
import { nearest } from "./action.ts";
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
  /** カメラの映す所。ふだんは null。 */
  shot?: { focus: any; distance: number } | null;
  /** 呼んでいない仲間の動きを引き受ける。引き受けないなら null。 */
  drive?(character: any): any;
  /** 仲間が歩き回りで p を休む所にしてよいか。 */
  mayRest?(p: Point): boolean;
  /** 毎コマ呼ぶ。paused の間は、町の時間に合わせて止める。 */
  step?(dt: number, now: { indoors: any; paused: boolean }): void;
  [extra: string]: any;
}

export class Features {
  list: Feature[];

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

  step(dt: number, now: { indoors: any; paused: boolean }) {
    for (const feature of this.list) feature.step?.(dt, now);
  }
}
