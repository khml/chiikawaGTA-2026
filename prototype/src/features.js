// 町に足した遊びのまとめ役。main.js が遊びを1つずつ知らなくて済むよう、同じ窓口で受け持つ。
import { nearest } from "./action.js";

/**
 * 遊びは次のうち、要るものだけを持つ。
 *   id                 名前
 *   open               画面を開いている間 true。町の時間が止まる
 *   box                画面の位置（getBoundingClientRect の値）。キャラを隠さないようカメラを寄せる
 *   close()            画面を閉じる
 *   busy               その場で遊んでいる間 { label, use() }。町は動き、操作中のキャラは歩けない。行動ボタンがこれになる
 *   action             ジャンプのボタンの役目を替える間 { label, use(repeated) }
 *   target(at)         行動ボタンの相手 { gap, label, use() }。いなければ null。at は { x, z, indoors }
 *   solids             通れない物 [{ x, z, r }]
 *   moving             毎刻み動く見た目。描く速さが刻みと違っても、なめらかに見せる
 *   shot               カメラの映す所 { focus, distance }。ふだんは null
 *   step(dt, now)      毎コマ呼ぶ。now は { indoors, paused }。paused の間は、町の時間に合わせて止める
 */
export class Features {
  constructor(list = []) {
    this.list = list;
  }

  add(...features) {
    this.list.push(...features);
  }

  get(id) {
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

  get solids() {
    return this.list.flatMap(({ solids = [] }) => solids);
  }

  get moving() {
    return this.list.flatMap(({ moving = [] }) => moving);
  }

  first(name) {
    return this.list.map((feature) => feature[name]).find(Boolean) ?? null;
  }

  close() {
    for (const feature of this.list) if (feature.open) feature.close();
  }

  target(at) {
    return nearest(...this.list.map((feature) => feature.target?.(at))) ?? null;
  }

  step(dt, now) {
    for (const feature of this.list) feature.step?.(dt, now);
  }
}
