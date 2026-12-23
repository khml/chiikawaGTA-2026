// 夜の森の肝だめしの進み方。見回りの道、明かりの届く範囲、隠れ方を決める。描画に依存しない。
import type { MissionEvent, Player } from "../../missions.ts";
import type { Point } from "../../movement.ts";
import { turnToward } from "../../movement.ts";

/** 明かりの届く距離と、正面からの開き。床に描く明かりも同じ値で作る。 */
export const SIGHT = 4.5;
export const SIGHT_HALF = 0.6;
/** 茂みの縁からこの近さで止まると、隠れられる。 */
export const HIDE_GAP = 0.9;
export const CATCH_REACH = 0.8;
export const LOSE_REACH = 7;
/** つかまったら、歩いてきた道をこれだけ戻す。 */
export const BACK = 6;
export const NOTICE_SECONDS = 0.8;
export const REST_SECONDS = 4;
const PICK_REACH = 1;
const HOME_REACH = 1.5;
// 歩き（0.9）より遅くして後ろを付いて行けるようにし、走り（2.4）なら振り切れるようにする
const PATROL_SPEED = 0.8;
export const CHASE_SPEED = 1.7;
const CHASE_SECONDS = 10;
// 端で急に向きを変えると、後ろを付いて来た子がいきなり照らされる
const WAIT_SECONDS = 1.2;
const TURN_RATE = 2.2;
const STILL_SPEED = 0.5;
// 1コマでこれより動いたら、歩いたのではなく、キャラを交代した
const LEAP = 1.5;
const STEP = 0.5;

/** 見回りが行き来する道の両端。道の上なので、木にめり込まない。 */
export const patrols = [
  { look: "snout", ends: [{ x: 13, z: 1.6 }, { x: 4, z: 1.2 }] },
  { look: "stripes", ends: [{ x: 0, z: 1.3 }, { x: -8, z: 1.5 }] },
  { look: "snout", ends: [{ x: -13.3, z: -7 }, { x: -12.8, z: 8 }] },
];

/**
 * 肝だめしの間だけ道ばたに出す茂み。森の植物に足すと、昼の景色が変わり、ほかの依頼の道もふさぐので、
 * ぶつからない飾りにする。
 */
export const hideouts = [
  [12, -2.2], [5.4, 4.9], [-2.6, -2.3], [-5.2, 4.7], [-10, -2.2], [-16.4, 4.4],
].map(([x, z]) => ({ x, z, r: 0.7 }));

/** 森の中でのお宝の場所。依頼の場所は世界の座標へ移されるので、ここからのずれで、ほかの場所も移す。 */
export const treasureSpot = { x: -16, z: 0 };

const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const facing = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z);

export const inLight = (guard: Point & { heading: number }, p: Point) => gap(guard, p) < SIGHT && Math.cos(facing(guard, p) - guard.heading) >= Math.cos(SIGHT_HALF);

/** from を to へ step だけ近づける。着いたら true。 */
function approach(from: Point, to: Point, step: number) {
  const left = gap(from, to);
  const share = left > step ? step / left : 1;
  from.x += (to.x - from.x) * share;
  from.z += (to.z - from.z) * share;
  return share === 1;
}

/**
 * 返す物の約束は missions.ts の MissionBoard を参照。
 * spot は世界の座標、gate と bushes は森の中の座標で受け取る。
 * guards と hideouts は見た目が読む。returnTo は、つかまったキャラを戻す場所で、見た目の側が移して null にする。
 */
export function scareHunt(spot: Point, gate: Point, bushes: (Point & { r: number })[]) {
  const shift = <P extends Point>(p: P): P => ({ ...p, x: p.x + spot.x - treasureSpot.x, z: p.z + spot.z - treasureSpot.z });
  const home = shift(gate);
  const shelters = hideouts.map(shift);
  const guards = patrols.map(({ look, ends }) => {
    const moved = ends.map(shift);
    return { look, ends: moved, ...moved[0], heading: facing(moved[0], moved[1]), state: "patrol", age: 0, goal: 1, wait: 0, left: null as Point | null };
  });
  type Guard = (typeof guards)[number];
  const treasure = { x: spot.x, z: spot.z };
  const cover = [...shelters, ...bushes.map(shift)];
  let carrying = false;
  let trail: Point[] = [];
  let last: Point | null = null;
  let driving = false;

  const change = (guard: Guard, state: string) => Object.assign(guard, { state, age: 0 });
  const chasing = () => guards.some(({ state }) => state === "notice" || state === "chase");

  const play = {
    guards, hideouts: shelters, hidden: false, returnTo: null,
    get carrying() {
      return carrying;
    },
    get targets() {
      return carrying ? [home] : [treasure];
    },
    get text() {
      if (driving) return "車では進めないよ。車を降りて、歩こう";
      if (play.hidden) return "茂みにかくれた。明かりが行くまで、じっとしていよう";
      if (chasing()) return "見つかった！ 走って離れるか、茂みのそばで止まろう";
      return carrying ? "明かりをよけて、お宝を入口まで持ち帰ろう" : "明かりをよけて、森の奥のお宝を取りに行こう";
    },
    get short() {
      if (driving) return "車を降りる";
      if (play.hidden) return "かくれ中";
      if (chasing()) return "逃げよう";
      return carrying ? "お宝を持ち帰る" : "お宝を取りに";
    },
    update,
  };

  function drop(at: Point) {
    carrying = false;
    Object.assign(treasure, { x: at.x, z: at.z });
  }

  /** 歩いてきた道を戻った所。そこも照らされる近さなら、さらに戻る。 */
  function retreat(from: Point) {
    let walked = 0;
    let before = from;
    for (let i = trail.length - 1; i >= 0; i--) {
      walked += gap(before, trail[i]);
      before = trail[i];
      if (walked >= BACK && guards.every((guard) => gap(guard, before) > SIGHT)) {
        trail.length = i + 1;
        return before;
      }
    }
    trail = [];
    return home;
  }

  function patrol(guard: Guard, dt: number) {
    guard.wait -= dt;
    const to = guard.ends[guard.goal];
    guard.heading = turnToward(guard.heading, facing(guard, to), dt * TURN_RATE);
    if (guard.wait > 0 || !approach(guard, to, PATROL_SPEED * dt)) return;
    guard.goal = 1 - guard.goal;
    guard.wait = WAIT_SECONDS;
  }

  /** 1体を動かし、player をつかまえたら true。 */
  function move(guard: Guard, dt: number, player: Player) {
    guard.age += dt;
    if (guard.state === "rest") {
      if (guard.age >= REST_SECONDS) change(guard, "back");
      return false;
    }
    const unseen = player.driving || play.hidden;
    if (guard.state === "notice" || guard.state === "chase") {
      if (unseen || gap(guard, player) > LOSE_REACH || guard.age > CHASE_SECONDS) {
        change(guard, "back");
        return false;
      }
      guard.heading = turnToward(guard.heading, facing(guard, player), dt * 6);
      if (guard.state === "notice") {
        if (guard.age >= NOTICE_SECONDS) change(guard, "chase");
        return false;
      }
      approach(guard, player, CHASE_SPEED * dt);
      return gap(guard, player) < CATCH_REACH;
    }
    if (guard.state === "back") {
      guard.heading = turnToward(guard.heading, facing(guard, guard.left), dt * TURN_RATE * 2);
      if (approach(guard, guard.left, PATROL_SPEED * dt)) change(guard, "patrol");
    } else patrol(guard, dt);
    if (unseen || !inLight(guard, player)) return false;
    // 追い終えたら、道を離れた所へ戻る
    if (guard.state === "patrol") guard.left = { x: guard.x, z: guard.z };
    change(guard, "notice");
    return false;
  }

  function update(dt: number, player: Player): MissionEvent | null {
    // 買い物中は時間が止まる
    if (!dt) return null;
    const now = { x: player.x, z: player.z };
    const moved = last ? gap(now, last) : Infinity;
    driving = player.driving;
    // 車に乗ったり、ほかの子に替わったりしても、お宝は歩いて運んだ所までしか進まない
    const left = carrying && (driving || moved > LEAP);
    if (left) drop(last);
    if (moved > LEAP) trail = [];
    last = now;
    play.hidden = !driving && moved / dt < STILL_SPEED && cover.some((bush) => gap(bush, now) < bush.r + HIDE_GAP);
    if (!driving && (!trail.length || gap(trail.at(-1), now) >= STEP)) trail.push(now);

    const was = chasing();
    const caught = guards.map((guard) => move(guard, dt, player)).includes(true);
    if (caught) {
      const lost = carrying;
      if (lost) drop(now);
      guards.filter(({ state }) => state === "chase" || state === "notice").forEach((guard) => change(guard, "rest"));
      const back = retreat(now);
      play.returnTo = last = { x: back.x, z: back.z };
      return { type: "progress", text: lost ? "つかまった！ お宝を落とした。少し手前からやり直し" : "つかまった！ 少し手前からやり直し" };
    }
    if (left) return { type: "progress", text: "お宝は置いてきた。歩いて取りに戻ろう" };
    if (!was && chasing()) return { type: "progress", text: "見回りに見つかった！" };
    if (driving) return null;
    if (!carrying && gap(treasure, now) < PICK_REACH) {
      carrying = true;
      return { type: "progress", text: "お宝を手に入れた！ 入口へ持ち帰ろう" };
    }
    return carrying && gap(home, now) < HOME_REACH ? { type: "done" } : null;
  }

  return play;
}
