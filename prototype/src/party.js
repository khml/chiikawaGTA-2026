// 描画に依存しない、仲間の並び方。

// 真後ろだとカメラとの間に入って操作キャラを隠すので、3体目も横へ広げる [横, 後ろ]
export const FOLLOW_SLOTS = [[-1.1, 0.3], [1.1, 0.3], [-2.1, 0.6]];
const SWAP_MARGIN = 0.4;

const permutations = (items) => (items.length < 2 ? [items] : items.flatMap((item, i) =>
  permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest])));
const ORDERS = permutations(FOLLOW_SLOTS.map((_, i) => i));

/** 仲間と位置の組み合わせを選ぶ。固定すると、振り返るたびに目の前を横切って入れ替わる。 */
export function chooseOrder(followers, slots, current = ORDERS[0]) {
  // 距離の2乗で比べる。距離のままだと、一直線に並んだとき交差する割り当てと差が出ず、
  // 奥へ行きたい仲間が手前の仲間につかえて動けなくなる
  const cost = (order) => followers.reduce((sum, f, i) =>
    sum + (slots[order[i]].x - f.x) ** 2 + (slots[order[i]].z - f.z) ** 2, 0);
  const best = ORDERS.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  return cost(best) + SWAP_MARGIN < cost(current) ? best : current;
}

const REACH = [2.5, 8];
const ARRIVED = 0.25;
const STUCK_SECONDS = 1.5;
const TRIES = 12;

/**
 * 自由行動。行き先を選んで歩き、着いたらしばらく休む。
 * mood は性格で、rest は休む秒数の目安、run は走って行く割合、hop は休憩中に1秒あたり跳ねる割合。
 */
export class Stroll {
  constructor(mood, random = Math.random) {
    this.mood = mood;
    this.random = random;
    this.stop();
  }

  stop() {
    this.goal = null;
    this.rest = this.mood.rest * (0.4 + this.random() * 1.2);
  }

  /** canWalk(from, to) は、まっすぐ歩いて行けて、休んでも邪魔にならない場所かを答える。 */
  update(dt, position, canWalk) {
    const still = { direction: { x: 0, z: 0 }, run: false, hop: false };
    if (!this.goal) {
      this.rest -= dt;
      if (this.rest > 0) return { ...still, hop: this.random() < this.mood.hop * dt };
      this.choose(position, canWalk);
      return still;
    }
    const dx = this.goal.x - position.x;
    const dz = this.goal.z - position.z;
    const distance = Math.hypot(dx, dz);
    // 車や住人に行く手をふさがれたら、こだわらずに別の所へ行く
    this.stuck = distance < this.nearest - 0.05 ? 0 : this.stuck + dt;
    this.nearest = Math.min(this.nearest, distance);
    if (distance < ARRIVED) this.stop();
    else if (this.stuck > STUCK_SECONDS) this.choose(position, canWalk);
    return distance < ARRIVED ? still : { direction: { x: dx / distance, z: dz / distance }, run: this.run, hop: false };
  }

  choose(position, canWalk) {
    for (let i = 0; i < TRIES; i++) {
      const angle = this.random() * Math.PI * 2;
      const reach = REACH[0] + this.random() * (REACH[1] - REACH[0]);
      const goal = { x: position.x + Math.sin(angle) * reach, z: position.z + Math.cos(angle) * reach };
      if (!canWalk(position, goal)) continue;
      Object.assign(this, { goal, stuck: 0, nearest: Infinity, run: this.random() < this.mood.run });
      return;
    }
    // 歩いている途中なら、道の真ん中で休まないよう、次のコマでまた探す
    if (!this.goal) this.stop();
  }
}
