// ぶつかった相手と強さ、車の傷みの進みから、鳴らす音を決める。描画と音の再生に依存しない。

import type { Blow, CarDamage } from "./damage.ts";
import type { Point } from "./movement.ts";
import type { Hit } from "./vehicle.ts";
import { MAX_SPEED } from "./vehicle.ts";

type Wear = Pick<CarDamage, "amount" | "stage">;
type Emit = (name: string, at: Point) => void;

// これより弱い当たり（m/s）は、こすっただけとして鳴らさない
const WEAK = 1.2;
// ここから上は、低くて大きい音にする
const HARD = 5;

// 壊れる速さに届かなくても、柔らかい音になる物
const SOFT = ["bush", "hedge", "hibiscus", "toadstool"];

const BROKEN: Record<string, string> = {
  bush: "rustle", hibiscus: "rustle", toadstool: "rustle", tree: "fell", palm: "fell", wood: "fell",
  balloons: "pop", pile: "hay", castle: "hay",
};
// 車の傷みの段階ごとに、そこへ進んだときの音
const STAGE_SOUNDS: [number, string][] = [[2, "parts"], [3, "hiss"], [4, "stall"]];

/** 衝突1つの手応え（0〜1）。音の大きさと画面の揺れを、この値でそろえる。 */
export function hitStrength({ target, impact, broke }: Blow) {
  const force = Math.min(1, impact / MAX_SPEED);
  // 壊れた物は、ゆっくり当たっても分かるように下駄を履かせる
  if (broke) return 0.6 + 0.4 * force;
  return SOFT.includes(target.kind) ? 0.3 * force : force;
}

/** collideCar の hits（1コマ分）で鳴らす音。壊れた物で書いていない種類は、木の物として扱う。 */
export function hitSounds(hits: (Blow & Pick<Hit, "point">)[]) {
  const loudest = new Map<string, { name: string; strength: number; at: Point }>();
  for (const { target, impact, broke, point } of hits) {
    if (!broke && impact < WEAK) continue;
    const soft = !broke && SOFT.includes(target.kind);
    const name = broke ? BROKEN[target.kind] ?? "clatter" : soft ? "rustle" : impact < HARD ? "bonk" : "bang";
    const strength = hitStrength({ target, impact, broke });
    if (!(loudest.get(name)?.strength >= strength)) loudest.set(name, { name, strength, at: point });
  }
  return [...loudest.values()];
}

/** 車の傷みの段階が before から stage へ変わったときに鳴らす音の名前。 */
export function damageSounds(before: Wear, after: Wear) {
  if (after.amount === 0) return before.amount > 0 ? ["repaired"] : [];
  return STAGE_SOUNDS.filter(([at]) => before.stage < at && after.stage >= at).map(([, name]) => name);
}

/**
 * 傷みの変わり目を、どの車でも1回だけ音にする。車を貸し借りすると傷みの持ち主の車が変わるので、
 * 車でなく傷みごとに覚える。返す関数を毎フレーム呼ぶ。repairs が false の車は、直っても鳴らさない。
 */
export function createDamageSounds(emit: Emit) {
  const heard = new WeakMap<Wear, Wear>();
  return (damage: Wear, { x, z }: Point, repairs = true) => {
    const before = heard.get(damage) ?? { amount: 0, stage: 0 };
    const after = { amount: damage.amount, stage: damage.stage };
    heard.set(damage, after);
    for (const name of damageSounds(before, after)) {
      if (repairs || name !== "repaired") emit(name, { x, z });
    }
  };
}
