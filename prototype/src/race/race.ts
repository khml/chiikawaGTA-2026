// 1レースの進行。スタートの合図、周回、順位、ゴールを持つ。描画に依存しない。
import { wrap, type Course } from "./course.ts";
import { createKart, stepKart, type Kart, type KartInput } from "./drive.ts";

export const LAPS = 3;
export const COUNTDOWN = 3;
const BUMP = 1.8;
/** 1刻みでこれより進んだら、道の別の所へ抜けた近道とみなして数えない。 */
const JUMP = 12;

export interface Racer {
  kart: Kart;
  /** 中心線の上の、最後に数えた位置。 */
  s: number;
  /** スタートの線から進んだ距離。線の手前では負になる。 */
  distance: number;
  /** ゴールした時の経過秒。まだなら null。 */
  finished: number | null;
}
export interface Race {
  course: Course;
  racers: Racer[];
  /** 合図までの残り秒。0で走り出す。 */
  countdown: number;
  time: number;
}

/** 先頭の車（添字0）は人が乗るので、後ろの列に置いて、追い抜くところから始める。 */
export function createRace(course: Course, count: number): Race {
  const racers = Array.from({ length: count }, (_, i): Racer => {
    const slot = count - 1 - i;
    // 同じ列でも少しずらし、走り出す前の順位が同着にならないようにする
    const behind = 1 + Math.floor(slot / 2) * 3.5 + (slot % 2) * 0.6;
    const s = wrap(course.start - behind, course.length);
    const place = course.at(s, slot % 2 ? -2 : 2);
    return { kart: createKart(place), s, distance: -behind, finished: null };
  });
  return { course, racers, countdown: COUNTDOWN, time: 0 };
}

export const lapOf = (race: Race, racer: Racer) =>
  Math.max(1, Math.min(LAPS, Math.floor(racer.distance / race.course.length) + 1));

/** 速い順の添字。ゴールした車は時間の順で、走っている車より前になる。 */
export function ranking(race: Race): number[] {
  const { racers } = race;
  return racers.map((_, i) => i).sort((a, b) =>
    (racers[a].finished ?? Infinity) - (racers[b].finished ?? Infinity) || racers[b].distance - racers[a].distance);
}
export const rankOf = (race: Race, index: number) => ranking(race).indexOf(index) + 1;

function bump(karts: Kart[]) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dz = b.z - a.z;
      const gap = Math.hypot(dx, dz);
      if (gap >= BUMP || !gap) continue;
      const push = (BUMP - gap) / 2 / gap;
      a.x -= dx * push;
      a.z -= dz * push;
      b.x += dx * push;
      b.z += dz * push;
    }
  }
}

export function stepRace(race: Race, inputs: KartInput[], dt: number): Race {
  if (race.countdown > 0) return { ...race, countdown: Math.max(0, race.countdown - dt) };
  const { course } = race;
  const time = race.time + dt;
  const karts = race.racers.map((racer, i) => stepKart(racer.kart, inputs[i], course, dt));
  bump(karts);
  const racers = race.racers.map((racer, i): Racer => {
    const kart = karts[i];
    const { s } = course.locate(kart.x, kart.z);
    const moved = wrap(s - racer.s + course.length / 2, course.length) - course.length / 2;
    if (Math.abs(moved) > JUMP) return { ...racer, kart };
    const distance = racer.distance + moved;
    const finished = racer.finished ?? (distance >= LAPS * course.length ? time : null);
    return { kart, s, distance, finished };
  });
  return { ...race, racers, time };
}
