// 討伐の進み方。描画に依存しない。
import type { MissionEvent, Player } from "../../missions.ts";
import type { Point } from "../../movement.ts";
import { turnToward } from "../../movement.ts";

export const LIVES = 3;
/** さすまたの届く長さ。相手の体の縁まで。 */
export const POKE_REACH = 1.9;
export const POKE_SECONDS = 0.4;
/** しりもちをついてから、また当たるようになるまで。続けて当たると、立て直せないまま終わってしまう。 */
export const SAFE_SECONDS = 2;
const FRIEND_SECONDS = 2.4;
const NEXT_WAVE_SECONDS = 1.2;
const HURT_SECONDS = 0.35;
const DIZZY_SECONDS = 1.2;
export const FLEE_SECONDS = 1.8;
const FLEE_SPEED = 5;
const SHOVE_SPEED = 3.2;
const BODY = 0.35;

/** 鼻を前へのばす。のばす前に止まって合図をし、その間は向きを変えないので、横へ動けばよけられる。 */
const SNOUT = { hp: 3, speed: 0.8, near: 1.7, aim: 0.8, strike: 0.35, rest: 1.2, reach: 2.1, half: 0.5 };
/** 縮んでから跳ねる。着地した所の近くにいると当たる。 */
const STRIPES = { hp: 2, crouch: 0.6, hop: 0.45, far: 1.5, touch: 0.65 };
const KINDS = { snout: SNOUT, stripes: STRIPES };

/** 出てくる順と、広場の中心から見た場所（広場の半分の長さを1とする）。 */
const WAVES = [
  [["snout", 0, -0.7]],
  [["stripes", -0.7, -0.5], ["stripes", 0.7, -0.5]],
  [["snout", -0.7, -0.6], ["stripes", 0.7, -0.6]],
];
export const FOE_COUNT = WAVES.flat().length;

const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const facing = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z);
/** 相手。動きの途中だけの値は、その動きが足す。 */
type Foe = Point & { look: string; heading: number; hp: number; state: string; age: number; height: number; [extra: string]: any };
type Fighter = Player & { friends?: Point[] };
const GONE = ["dizzy", "flee"];

/**
 * half は広場の半分の長さ { halfX, halfZ }、away は目を回した相手が逃げていく向き。
 * 返す物の約束は missions.ts の MissionBoard を参照。それに加えて、見た目の側が次を読む。
 *   foes     相手。state は動きの種類、age はその動きになってからの秒数
 *   poked    操作中のキャラがつついてからの秒数、aim はその向き
 *   friends  仲間ごとの、つついてからの秒数と向き
 *   heard    鳴らす音。読んだ側が空にする
 *   fall     しりもちで飛ばされる向き。読んだ側が消す
 */
export const hunting = ({ halfX, halfZ }: { halfX: number; halfZ: number }, away: Point) => ([center]: Point[]) => {
  let wave = 0;
  let resting = 0;
  let lives = LIVES;
  let safe = 0;
  let driving = false;
  let player: Fighter | null = null;
  let news: string | null = null;

  const appear = ([kind, x, z]: any) => ({
    kind: "foe", look: kind, x: center.x + x * halfX, z: center.z + z * halfZ,
    heading: 0, hp: KINDS[kind].hp, state: "ready", age: 0, height: 0,
  });
  const play = {
    foes: WAVES[0].map(appear),
    poked: Infinity, aim: null, friends: [], heard: [], fall: null,
    get targets() {
      return play.foes.filter(({ state }) => !GONE.includes(state));
    },
    get left() {
      return play.targets.length + WAVES.slice(wave + 1).flat().length;
    },
    get text() {
      if (driving) return "車を降りて、さすまたを持とう";
      return `怖いやつに近づいて、つつこう！ あと${play.left}ひき`;
    },
    get short() {
      return driving ? "車を降りる" : `つつく あと${play.left}`;
    },
    action: { label: "つつく", use: poke },
    update,
  };

  const change = (foe: Foe, state: string) => Object.assign(foe, { state, age: 0, struck: false });
  const say = (name: string, { x, z }: Point) => play.heard.push({ name, at: { x, z } });
  const nearest = (from: Point, reach: number) => play.targets.filter((foe) => gap(foe, from) < reach)
    .sort((a, b) => gap(a, from) - gap(b, from))[0];

  function clampToPlaza(foe: Point) {
    foe.x = Math.max(center.x - halfX, Math.min(center.x + halfX, foe.x));
    foe.z = Math.max(center.z - halfZ, Math.min(center.z + halfZ, foe.z));
  }

  function hit(foe: Foe, from: Point) {
    foe.hp -= 1;
    foe.shove = facing(from, foe);
    say("bonk", foe);
    // 合図のあとの鼻は、つついても止まらない。連打だけで勝てると、合図を見てよける遊びにならない
    if (foe.hp > 0) return ["aim", "strike"].includes(foe.state) || change(foe, "hurt");
    change(foe, "dizzy");
    say("dizzy", foe);
    news = play.left ? `目を回した！ あと${play.left}ひき` : null;
  }

  /** 向きを合わせる操作は難しいので、届く所にいるいちばん近い相手へ、自動で向く。 */
  function poke() {
    if (!player || driving || play.poked < POKE_SECONDS || safe > SAFE_SECONDS - 0.8) return;
    play.poked = 0;
    say("poke", player);
    const foe = nearest(player, POKE_REACH);
    play.aim = foe ? facing(player, foe) : null;
    if (foe) hit(foe, player);
  }

  function strike(foe: Foe) {
    if (safe > 0) return;
    lives -= 1;
    safe = SAFE_SECONDS;
    play.fall = facing(foe, player);
    say("ouch", player);
    news = `しりもち！ あと${lives}回でおしまい`;
  }

  function moveSnout(foe: Foe, dt: number) {
    const { speed, near, aim, strike: striking, rest, reach, half } = SNOUT;
    if (foe.state === "ready") {
      foe.heading = turnToward(foe.heading, facing(foe, player), dt * 4);
      if (gap(foe, player) < near) return change(foe, "aim");
      foe.x += Math.sin(foe.heading) * speed * dt;
      foe.z += Math.cos(foe.heading) * speed * dt;
    } else if (foe.state === "aim" && foe.age >= aim) {
      change(foe, "strike");
      say("poke", foe);
    } else if (foe.state === "strike") {
      const [dx, dz] = [player.x - foe.x, player.z - foe.z];
      const along = dx * Math.sin(foe.heading) + dz * Math.cos(foe.heading);
      const side = Math.abs(dx * Math.cos(foe.heading) - dz * Math.sin(foe.heading));
      if (!foe.struck && along > 0 && along < reach && side < half) {
        foe.struck = true;
        strike(foe);
      }
      if (foe.age >= striking) change(foe, "rest");
    } else if (foe.state === "rest" && foe.age >= rest) change(foe, "ready");
  }

  function moveStripes(foe: Foe, dt: number) {
    const { crouch, hop, far, touch } = STRIPES;
    if (foe.state === "ready") {
      foe.heading = turnToward(foe.heading, facing(foe, player), dt * 8);
      if (foe.age < crouch) return;
      foe.stride = Math.min(far, gap(foe, player));
      change(foe, "hop");
    } else if (foe.state === "hop") {
      foe.x += (Math.sin(foe.heading) * foe.stride * dt) / hop;
      foe.z += (Math.cos(foe.heading) * foe.stride * dt) / hop;
      foe.height = Math.sin(Math.min(1, foe.age / hop) * Math.PI) * 0.7;
      if (foe.age < hop) return;
      if (gap(foe, player) < touch) strike(foe);
      change(foe, "ready");
    }
  }

  function moveFoe(foe: Foe, dt: number) {
    foe.age += dt;
    if (foe.state !== "hop") foe.height = Math.max(0, foe.height - dt * 3);
    if (foe.state === "hurt") {
      const speed = SHOVE_SPEED * Math.max(0, 1 - foe.age / HURT_SECONDS);
      foe.x += Math.sin(foe.shove) * speed * dt;
      foe.z += Math.cos(foe.shove) * speed * dt;
      if (foe.age >= HURT_SECONDS) change(foe, "ready");
    } else if (foe.state === "dizzy") {
      if (foe.age < DIZZY_SECONDS) return;
      change(foe, "flee");
      foe.heading = Math.atan2(away.x, away.z);
    } else if (foe.state === "flee") {
      foe.x += Math.sin(foe.heading) * FLEE_SPEED * dt;
      foe.z += Math.cos(foe.heading) * FLEE_SPEED * dt;
      return;
    } else (foe.look === "snout" ? moveSnout : moveStripes)(foe, dt);
    clampToPlaza(foe);
  }

  /** 仲間は、そばへ来た相手をときどきつつく。任せきりでは終わらないよう、間を長くあける。 */
  function help(dt: number, friends: Point[]) {
    play.friends = friends.map((at, i) => ({ poked: Infinity, wait: FRIEND_SECONDS * (0.4 + i * 0.3), ...play.friends[i], x: at.x, z: at.z }));
    for (const friend of play.friends) {
      friend.poked += dt;
      friend.wait -= dt;
      const foe = friend.wait <= 0 && nearest(friend, POKE_REACH);
      if (!foe) continue;
      Object.assign(friend, { poked: 0, wait: FRIEND_SECONDS, aim: facing(friend, foe) });
      hit(foe, friend);
    }
  }

  function update(dt: number, now: Fighter): MissionEvent | null {
    player = now;
    driving = now.driving;
    play.poked += dt;
    safe = Math.max(0, safe - dt);
    // 車で追い払えると、さすまたの遊びにならない。乗っている間は待たせる
    if (!driving) {
      help(dt, now.friends ?? []);
      play.foes.forEach((foe) => moveFoe(foe, dt));
    }
    play.foes = play.foes.filter(({ state, age }) => state !== "flee" || age < FLEE_SECONDS);
    if (lives <= 0) return { type: "failed", text: `${LIVES}回しりもちをついちゃった…` };
    if (!play.targets.length) {
      if (wave + 1 < WAVES.length) {
        resting += dt;
        if (resting > NEXT_WAVE_SECONDS) {
          wave += 1;
          resting = 0;
          play.foes.push(...WAVES[wave].map(appear));
        }
      } else if (!play.foes.length) return { type: "done", bonus: 0 };
    }
    if (!news) return null;
    const text = news;
    news = null;
    return { type: "progress", text };
  }

  return play;
};
