// 描画に依存しない、プロペラで飛ぶ決まり。横の移動はキャラの update に任せ、ここは高さと下りる所を受け持つ。
import type { Bounds, Obstacle, Point } from "./movement.ts";
import { BODY_RADIUS, resolvePosition } from "./movement.ts";
import { groundAt } from "./terrain.ts";

/** 飛ぶキャラの、高さと状態。character.js の Character が持つ。 */
export interface Flyer {
  position: Point & { y: number };
  flying?: boolean; tumbling?: number; verticalSpeed?: number;
}
/** obstacles はエリアの物、others は車や人など。 */
interface World { obstacles: Obstacle[]; others: Obstacle[]; bounds: Bounds }

export const FLY_HEIGHT = 4;
export const FLY_SECONDS = 8;
export const REST_SECONDS = 10;
export const FLY_SPEED = 2.4;
const RISE = 2.2;
const SINK = 0.7;
const DROP = 2;
// 下に物があるときは、この高さで横へよけてから下りる
const HOVER = 1;
const SLIDE = 3;
// これより高いキャラは、地上の人や車の邪魔にならない
const OVERHEAD = 1.2;
const SEARCH_REACH = 9;
const LEAVE_REACH = 1.5;
const LEAVE_STEP = 0.25;

/**
 * 上を越えられる物。植物と低い物だけを並べ、ここに無い物と kind の無い物（家、屋台、海の壁、
 * エリアを囲む hedge など）は止める。除く側を並べると、足した壁を越えられてしまう。
 */
export const PASSABLE = new Set([
  "tree", "bush", "palm", "wood", "stump", "rock", "mossrock", "hibiscus", "toadstool", "balloons", "tub",
  "table", "campfire", "castle", "parasol", "cart", "desk", "signboard", "pile", "flag",
]);

/** 飛んでいる間の壁。 */
export const flightWalls = (obstacles: Obstacle[]) => obstacles.filter(({ kind }) => !PASSABLE.has(kind));

export const overhead = (character: Flyer) => Boolean(character.flying) && character.position.y > OVERHEAD;

/** 飛び始められるか。飛んでいる間に偽になったら、下りる。stage は受けている依頼の段階。 */
export const mayFly = ({ owned, driving, indoors, wet, action, stage }: {
  owned: unknown; driving?: unknown; indoors?: unknown; wet?: unknown; action?: unknown;
  stage?: { carry?: boolean; noFly?: boolean } | null;
}) =>
  Boolean(owned) && !driving && !indoors && !wet && !action && !stage?.carry && !stage?.noFly;

const free = (p: Point, obstacles: Obstacle[], bounds: Bounds, slack = 0.01) => {
  const q = resolvePosition(p, obstacles, bounds);
  return Math.hypot(q.x - p.x, q.z - p.z) < slack;
};

/** p から歩いて離れられるか。木や岩に囲まれたすきまに下りると、次に飛べるまで出られない。 */
function canLeave(p: Point, obstacles: Obstacle[], bounds: Bounds) {
  const seen = new Set(["0,0"]);
  const queue = [[0, 0]];
  while (queue.length) {
    const [i, k] = queue.pop();
    if (Math.hypot(i, k) * LEAVE_STEP >= LEAVE_REACH) return true;
    for (const [ni, nk] of [[i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]]) {
      const key = `${ni},${nk}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (free({ x: p.x + ni * LEAVE_STEP, z: p.z + nk * LEAVE_STEP }, obstacles, bounds)) queue.push([ni, nk]);
    }
  }
  return false;
}

/**
 * from の真下が空いていればそこ、ふさがっていれば近くの空いた所。
 * walls（飛んで越えられない壁）の向こう側は選ばない。見つからなければ fallback。
 */
export function landingSpot(from: Point, { obstacles, walls, bounds, fallback }: {
  obstacles: Obstacle[]; walls: Obstacle[]; bounds: Bounds; fallback?: Point;
}): Point {
  const reach = SEARCH_REACH + LEAVE_REACH + BODY_RADIUS;
  const near = (o: Obstacle) => ("r" in o ? Math.hypot(o.x - from.x, o.z - from.z) < reach + o.r
    : from.x > o.minX - reach && from.x < o.maxX + reach && from.z > o.minZ - reach && from.z < o.maxZ + reach);
  const solid = obstacles.filter(near);
  const landable = (p: Point) => free(p, solid, bounds) && canLeave(p, solid, bounds);
  if (landable(from)) return { x: from.x, z: from.z };
  const barriers = walls.filter(near);
  const open = (p: Point) => {
    const steps = Math.ceil(Math.hypot(p.x - from.x, p.z - from.z) / 0.2);
    // 壁に沿って飛んだ直後は、押し戻しの誤差でわずかに重なることがある
    for (let i = 1; i <= steps; i++) {
      const at = { x: from.x + ((p.x - from.x) * i) / steps, z: from.z + ((p.z - from.z) * i) / steps };
      if (!free(at, barriers, bounds, 0.05)) return false;
    }
    return true;
  };
  for (let distance = 0.2; distance <= SEARCH_REACH; distance += 0.2) {
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const p = { x: from.x + Math.sin(angle) * distance, z: from.z + Math.cos(angle) * distance };
      if (landable(p) && open(p)) return p;
    }
  }
  return fallback;
}

export class Flight {
  flyer: Flyer | null = null;
  /** 次に飛べるまでの秒数。 */
  rest = 0;
  /** 飛んでいられる残りの秒数。 */
  left = 0;
  /** 下りる所へ横に動いている間は、操作で流されないようにする。 */
  sliding = false;
  /** 真下の地面からの高さ。 */
  height: number;
  /** もう上がれず、下りるだけ。 */
  ending: boolean;
  /** 飛び始めた所。近くに下りる所がないときに戻る。 */
  from: Point;

  /** 飛び始めたら true。 */
  start(character: Flyer) {
    if (this.flyer || this.rest > 0) return false;
    this.flyer = character;
    this.left = FLY_SECONDS;
    this.height = character.position.y - groundAt(character.position.x, character.position.z);
    this.ending = false;
    this.from = { x: character.position.x, z: character.position.z };
    character.flying = true;
    return true;
  }

  /**
   * キャラを動かしたあとに呼ぶ。lift はボタンを押している間だけ真。
   * allowed が一度でも偽になるか、残り時間が下りるのに要る分だけになったら、押しても上がらない。
   */
  update(dt: number, { lift, allowed, ...world }: World & { lift: boolean; allowed: boolean }) {
    const { flyer } = this;
    if (!flyer) {
      this.rest = Math.max(0, this.rest - dt);
      return;
    }
    if (flyer.tumbling > 0) return this.drop(world);
    this.left -= dt;
    this.ending ||= !allowed || this.left <= this.height / DROP;
    this.sliding = false;
    if (lift && !this.ending) this.height = Math.min(FLY_HEIGHT, this.height + RISE * dt);
    else {
      const next = Math.max(0, this.height - (this.ending ? DROP : SINK) * dt);
      const spot = next < HOVER ? this.spot(world) : flyer.position;
      const gap = Math.hypot(spot.x - flyer.position.x, spot.z - flyer.position.z);
      this.sliding = gap > 0.02;
      if (this.sliding) {
        const step = Math.min(1, (SLIDE * dt) / gap);
        flyer.position.x += (spot.x - flyer.position.x) * step;
        flyer.position.z += (spot.z - flyer.position.z) * step;
        this.height = Math.max(next, Math.min(this.height, HOVER));
      } else this.height = next;
    }
    flyer.position.y = groundAt(flyer.position.x, flyer.position.z) + this.height;
    flyer.verticalSpeed = 0;
    if (this.height === 0) this.land();
  }

  spot({ obstacles, others, bounds }: World) {
    return landingSpot(this.flyer.position,
      { obstacles: [...obstacles, ...others], walls: flightWalls(obstacles), bounds, fallback: this.from });
  }

  /** キャラの交代などで打ち切る。下りる所の真上へ移し、そこから落ちる。 */
  drop(world: World) {
    const { x, z } = this.spot(world);
    this.flyer.position.x = x;
    this.flyer.position.z = z;
    this.land();
  }

  land() {
    this.flyer.flying = false;
    this.flyer = null;
    this.sliding = false;
    this.rest = REST_SECONDS;
  }

  /** 画面に出す残り時間。出すものがなければ空。 */
  get label() {
    if (this.flyer) return `空を飛ぶ 残り${Math.max(0, Math.ceil(this.left))}秒`;
    return this.rest > 0 ? `プロペラ休み ${Math.ceil(this.rest)}秒` : "";
  }
}
