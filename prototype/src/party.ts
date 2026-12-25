// 描画に依存しない、仲間の並び方。
import type { Point } from "./movement.ts";

export interface Mood { rest: number; run: number; hop: number }
type CanWalk = (from: Point, to: Point) => boolean;
type IsClear = (p: Point) => boolean;
export interface Friend extends Point { id: unknown }
/** 仲間1体の、このコマの動き。 */
export interface Move { direction: Point; run: boolean; hop?: boolean; pose?: string | null }
interface Member { id: unknown; goal: Point; sat: number; phase: "go" | "sit"; done: boolean }

// 真後ろだとカメラとの間に入って操作キャラを隠すので、3体目も横へ広げる [横, 後ろ]
export const FOLLOW_SLOTS = [[-1.1, 0.3], [1.1, 0.3], [-2.1, 0.6]];
const SWAP_MARGIN = 0.4;

export const PERSONAL_SPACE = 0.38;

/** 立っているキャラがふさぐ所。 */
export const circleOf = ({ position }: { position: Point }) => ({ x: position.x, z: position.z, r: PERSONAL_SPACE });

const permutations = <T>(items: T[]): T[][] => (items.length < 2 ? [items] : items.flatMap((item, i) =>
  permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest])));
const ORDERS = permutations(FOLLOW_SLOTS.map((_, i) => i));

/** 仲間と位置の組み合わせを選ぶ。固定すると、振り返るたびに目の前を横切って入れ替わる。 */
export function chooseOrder(followers: Point[], slots: Point[], current = ORDERS[0]) {
  // 距離の2乗で比べる。距離のままだと、一直線に並んだとき交差する割り当てと差が出ず、
  // 奥へ行きたい仲間が手前の仲間につかえて動けなくなる
  const cost = (order: number[]) => followers.reduce((sum, f, i) =>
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
  mood: Mood;
  random: () => number;
  /** 次の行き先まで走るか。行き先を決めるたびに選び直す。 */
  run = false;
  goal: Point | null;
  rest: number;
  /** 近づけないでいる秒数。 */
  stuck: number;
  /** 行き先に、いちばん近づいたときの距離。 */
  nearest: number;

  constructor(mood: Mood, random = Math.random) {
    this.mood = mood;
    this.random = random;
    this.stop();
  }

  stop() {
    this.goal = null;
    this.rest = this.mood.rest * (0.4 + this.random() * 1.2);
  }

  /**
   * canWalk(from, to) は、まっすぐ歩いて行けて、休んでも邪魔にならない場所かを答える。
   * mayRest が false の所では休まない。呼ばれていた所や、遊び終えた所が、扉の前のこともある。
   */
  update(dt: number, position: Point, canWalk: CanWalk, mayRest: IsClear = () => true): Move {
    const still = { direction: { x: 0, z: 0 }, run: false, hop: false };
    if (!this.goal) {
      this.rest = mayRest(position) ? this.rest - dt : 0;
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

  choose(position: Point, canWalk: CanWalk) {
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

const PASTIME_REST = [8, 20];
const PASTIME_NEAR = 7;
// 2人目が遅れて始める秒数。並んで同時に座ると、そろいすぎて見える
const SECOND_LAG = 1.4;
const WALK_LIMIT = 10;
const CHASE_SECONDS = 7;
const SIT_SECONDS = [7, 9.5];

/** center の近くで、ok な点を探す。無ければ null。 */
function spotNear(center: Point, ok: IsClear): Point | null {
  for (const reach of [0, 1, 2, 3, 4.5]) {
    for (let k = 0; k < (reach ? 12 : 1); k++) {
      const angle = (k / 12) * Math.PI * 2;
      const spot = { x: center.x + Math.sin(angle) * reach, z: center.z + Math.cos(angle) * reach };
      if (ok(spot)) return spot;
    }
  }
  return null;
}

/**
 * 解散した仲間のうち近くの2人が、ときどき並んで座るか、追いかけっこをする。
 * 立ち止まるのは、isClear が邪魔にならないと答える所だけ。
 */
export class Pastime {
  random: () => number;
  now: { kind: "sit" | "chase"; members: Member[]; time: number } | null;
  /** 次に探すまでの秒数。 */
  wait: number;

  constructor(random = Math.random) {
    this.random = random;
    this.stop();
  }

  stop() {
    this.now = null;
    this.wait = PASTIME_REST[0] + this.random() * (PASTIME_REST[1] - PASTIME_REST[0]);
  }

  /**
   * friends は呼ばれていない仲間の { id, x, z }。返りは、いま過ごしている仲間の id ごとの { direction, run, pose }。
   * 含まれない仲間は、ふだんの歩き回りのままにする。
   */
  update(dt: number, friends: Friend[], { isClear, canWalk }: { isClear: IsClear; canWalk: CanWalk }): Map<unknown, Move> {
    if (!this.now) {
      this.wait -= dt;
      if (this.wait <= 0) this.start(friends, isClear, canWalk);
      if (!this.now) return new Map();
    }
    const found = this.now.members.map((m) => friends.find((f) => f.id === m.id));
    if (found.some((f) => !f)) {
      this.stop();
      return new Map();
    }
    this.now.time += dt;
    const moves = new Map<unknown, Move>();
    this.now.members.forEach((m, i) => {
      if (m.done) return;
      const move = this[this.now.kind](dt, m, i, found, isClear);
      if (move) moves.set(m.id, move);
    });
    if (this.now.members.every((m) => m.done)) this.stop();
    return moves;
  }

  start(friends: Friend[], isClear: IsClear, canWalk: CanWalk) {
    const pairs = friends.flatMap((a, i) => friends.slice(i + 1).map((b) => [a, b]))
      .filter(([a, b]) => Math.hypot(a.x - b.x, a.z - b.z) < PASTIME_NEAR);
    const pair = pairs[Math.floor(this.random() * pairs.length)];
    // 相手が見つからない間は、毎コマ探さない
    this.wait = 3;
    if (!pair) return;
    const [a, b] = this.random() < 0.5 ? pair : [pair[1], pair[0]];
    const reachable = (from: Point, to: Point) => isClear(to) && canWalk(from, to);
    const first = spotNear({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, (p) => reachable(a, p));
    const second = first && spotNear({ x: first.x + 0.9, z: first.z }, (p) => Math.hypot(p.x - first.x, p.z - first.z) > 0.8 && reachable(b, p));
    if (!second) return;
    const kind = this.random() < 0.5 ? "sit" : "chase";
    const members = [first, second].map((goal, i): Member => ({ id: [a, b][i].id, goal, sat: 0, phase: "go", done: false }));
    this.now = { kind, members, time: 0 };
  }

  /** 着いたら座り、それぞれの長さで立って、歩き回りに戻る。歩いて着けなければやめる。 */
  sit(dt: number, member: Member, i: number, found: Friend[], isClear: IsClear): Move | null {
    const p = found[i];
    const distance = Math.hypot(member.goal.x - p.x, member.goal.z - p.z);
    const still = { direction: { x: 0, z: 0 }, run: false };
    if (member.phase === "go") {
      // 始める番を待つ間は歩き回ったままにする。止めると、道の上で待つことになる
      if (this.now.time < i * SECOND_LAG) return null;
      if (distance > 0.25 || !isClear(p)) {
        if (this.now.time > WALK_LIMIT) member.done = true;
        return { direction: { x: (member.goal.x - p.x) / (distance || 1), z: (member.goal.z - p.z) / (distance || 1) }, run: false };
      }
      member.phase = "sit";
    }
    member.sat += dt;
    if (member.sat > SIT_SECONDS[i]) member.done = true;
    return { ...still, pose: member.sat > i * 0.6 ? "sit" : null };
  }

  /** 1人目が走り出し、2人目が後を追う。終わりは、それぞれ空いた所まで歩いて離れる。 */
  chase(dt: number, member: Member, i: number, found: Friend[], isClear: IsClear): Move | null {
    const p = found[i];
    const still = { direction: { x: 0, z: 0 }, run: false };
    if (this.now.time < i * SECOND_LAG) return null;
    const over = this.now.time > CHASE_SECONDS + i * SECOND_LAG;
    const target = over || i === 0 ? member.goal : found[0];
    const distance = Math.hypot(target.x - p.x, target.z - p.z);
    if (over && ((distance < 0.25 && isClear(p)) || this.now.time > CHASE_SECONDS + WALK_LIMIT)) {
      member.done = true;
      return null;
    }
    // 追う側は、ぶつからない間を残す。逃げる側は、2つの所を行き来する
    if (!over && i === 0 && distance < 0.4) {
      const other = this.now.members[1].goal;
      [member.goal, this.now.members[1].goal] = [other, member.goal];
    }
    if (!over && i === 1 && distance < 1 && isClear(p)) return still;
    return { direction: { x: (target.x - p.x) / (distance || 1), z: (target.z - p.z) / (distance || 1) }, run: !over };
  }
}
