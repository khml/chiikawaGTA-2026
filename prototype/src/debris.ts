// 飛び散る粒の動き。描画を扱わないので、数の上限と落ち方を描画なしで確かめられる。

import { groundAt } from "./terrain.ts";

// 毎回同じ散り方になるよう、乱数ではなく黄金角で向きと速さを散らす
const golden = (i) => (i * 0.618034) % 1;
const SPIN = 7;

import type { RigidBody, Rotation } from "@dimforge/rapier3d-compat";

interface Point3 { x: number; y: number; z: number }
export interface Burst {
  colors: any[]; count?: number; size?: number; stretch?: number[]; radius?: number;
  speed?: number; up?: number; push?: { x: number; z: number }; gravity?: number; drag?: number; life?: number;
}
export interface Particle extends Point3 {
  vx: number; vy: number; vz: number; angle: number; spin: number;
  color: any; size: number; stretch: number[];
  gravity: number; drag: number; life: number; age: number;
  /** 物理が動かす粒だけが持つ。 */
  body?: RigidBody; rotation?: Rotation;
}

export class DebrisPool {
  limit: number;
  slots: Particle[] = [];
  /** 次に使う場所。 */
  next = 0;
  serial = 0;

  constructor(limit: number) {
    this.limit = limit;
  }

  /**
   * at から count 個の粒を飛ばす。colors は順に使う。
   * radius は出る範囲、speed と up は横と上への速さ、push は全体を流す速度 {x,z}。
   * 上限を超えた分は、いちばん古い粒を置き換える。
   */
  emit(at: Point3, {
    colors, count = 1, size = 0.13, stretch = [1, 1, 1], radius = 0.3,
    speed = 2, up = 2.5, push = { x: 0, z: 0 }, gravity = 7, drag = 1.4, life = 1.6,
  }: Burst) {
    for (let i = 0; i < count; i++) {
      const n = ++this.serial;
      const angle = golden(n) * Math.PI * 2;
      const reach = golden(n * 7);
      const vary = 0.6 + 0.4 * golden(n * 3);
      this.slots[this.next] = {
        x: at.x + Math.cos(angle) * radius * reach,
        // at.y は地面からの高さ
        y: groundAt(at.x, at.z) + at.y + radius * (golden(n * 5) - 0.5),
        z: at.z + Math.sin(angle) * radius * reach,
        vx: Math.cos(angle) * speed * vary + push.x,
        vy: up * (0.5 + golden(n * 11)),
        vz: Math.sin(angle) * speed * vary + push.z,
        angle, spin: SPIN * (golden(n * 13) - 0.5),
        color: colors[i % colors.length], size: size * (0.8 + 0.4 * golden(n * 17)), stretch,
        gravity, drag, life, age: 0,
      };
      this.next = (this.next + 1) % this.limit;
    }
  }

  step(dt: number) {
    for (const p of this.alive) {
      p.age += dt;
      const slow = Math.exp(-p.drag * dt);
      p.vx *= slow;
      p.vz *= slow;
      p.vy = p.vy * slow - p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.angle += p.spin * dt;
      const floor = groundAt(p.x, p.z) + 0.03;
      if (p.y > floor) continue;
      // 地面に落ちた粒は、滑ったり回ったりせず、消えるまでそこに残る
      Object.assign(p, { y: floor, vx: 0, vy: 0, vz: 0, spin: 0 });
    }
  }

  get alive() {
    return this.slots.filter((p) => p.age < p.life);
  }
}
