// 討伐の相手へ近づいて、つつく。計算のテストとブラウザの確認で、同じ動きを使う。
import { POKE_REACH } from "../src/areas/field/hunting.js";
import { RUN_SPEED } from "../src/character.js";

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** me がいま向かう方（いなければ null）と、つつくかどうか。鼻の合図が出たら、横へよける。 */
export function tactic(foes, me) {
  const [foe] = [...foes].sort((a, b) => gap(a, me) - gap(b, me));
  if (!foe) return { way: null, poke: false };
  const toward = { x: (foe.x - me.x) / gap(foe, me), z: (foe.z - me.z) / gap(foe, me) };
  const warned = foe.look === "snout" && ["aim", "strike"].includes(foe.state);
  if (warned) return { way: { x: toward.z, z: -toward.x }, poke: false };
  return { way: gap(foe, me) > POKE_REACH - 0.3 ? toward : null, poke: gap(foe, me) < POKE_REACH };
}

/** 依頼が終わるまで、人が走る速さで動いて追い払う。friends は、ついて来る仲間の、me から見た場所。 */
export function fight(board, from, { friends = [], limit = 120, dt = 1 / 30 } = {}) {
  const me = { ...from };
  const { play } = board;
  let event = null;
  let seconds = 0;
  let falls = 0;
  for (; board.active && seconds < limit; seconds += dt) {
    const { way, poke } = tactic(play.targets, me);
    if (way) Object.assign(me, { x: me.x + way.x * RUN_SPEED * dt, z: me.z + way.z * RUN_SPEED * dt });
    if (poke) play.action.use();
    event = board.update(dt, { ...me, friends: friends.map(({ x, z }) => ({ x: me.x + x, z: me.z + z })) }) ?? event;
    if (play.fall !== null) falls++;
    play.fall = null;
  }
  return { event, seconds, falls };
}
