// 回転木馬の決まり。進み方、席、乗り降りの場所、曲が聞こえる範囲。描画に依存しない。
import type { Point } from "../../movement.ts";
import { CAROUSEL_TUNE } from "./carousel-tune.ts";

export const ANIMALS = ["cloudSheep", "beanWhale", "acornBird", "starSnail"] as const;
export const SEATS = 8;
export const DECK_RADIUS = 3.6;
export const SEAT_RADIUS = 2.6;
/** 通れない丸の半径。 */
export const SOLID_RADIUS = DECK_RADIUS + 0.2;
/** 乗った子の足元の高さ。 */
export const SEAT_HEIGHT = 0.95;
export const BOB = 0.14;
/** 1周にかける曲の小節数。動物は1小節に1回、上下する。 */
export const BARS_PER_TURN = 8;
export const SPEED = (Math.PI * 2) / (BARS_PER_TURN * CAROUSEL_TUNE.bar);
export const START_SECONDS = 4;
export const STOP_SECONDS = 4;
/** 途中で降りるときの、止まるまでの秒数。 */
export const QUICK_STOP_SECONDS = 1.6;
/** 回りきる速さで乗っていられる秒数。曲1回分。 */
export const RIDE_SECONDS = CAROUSEL_TUNE.seconds;

const smooth = (x: number) => x * x * (3 - 2 * x);

export type CarouselPhase = "waiting" | "starting" | "turning" | "stopping";

export class Carousel {
  angle = 0;
  speed = 0;
  phase: CarouselPhase = "waiting";
  private time = 0;
  private from = 0;
  private seconds = STOP_SECONDS;

  start() {
    if (this.phase !== "waiting") return false;
    this.phase = "starting";
    this.time = 0;
    return true;
  }

  /** いまの速さからなめらかに止める。止まりかけのときは、早くなる場合だけ切り替える。 */
  stop(seconds = STOP_SECONDS) {
    if (this.phase === "waiting") return;
    if (this.phase === "stopping" && this.seconds - this.time <= seconds) return;
    this.phase = "stopping";
    this.from = this.speed;
    this.seconds = seconds;
    this.time = 0;
  }

  /** 止まりきった回だけ "stopped" を返す。 */
  update(dt: number): "stopped" | null {
    if (this.phase === "waiting") return null;
    const before = this.speed;
    this.time += dt;
    if (this.phase === "starting") {
      this.speed = SPEED * smooth(Math.min(1, this.time / START_SECONDS));
      if (this.time >= START_SECONDS) this.enter("turning");
    } else if (this.phase === "turning") {
      if (this.time >= RIDE_SECONDS) this.stop();
    } else {
      this.speed = this.from * (1 - smooth(Math.min(1, this.time / this.seconds)));
    }
    this.angle = (this.angle + ((before + this.speed) / 2) * dt) % (Math.PI * 2);
    if (this.phase !== "stopping" || this.time < this.seconds) return null;
    this.enter("waiting");
    return "stopped";
  }

  private enter(phase: CarouselPhase) {
    this.phase = phase;
    this.time = 0;
  }
}

/** 席の、回っていないときの向き。 */
export const seatAngle = (i: number) => (i / SEATS) * Math.PI * 2;

/** となりの席は逆の向きに動く。 */
export const bobOf = (angle: number, i: number) => BOB * Math.sin(angle * BARS_PER_TURN + (i % 2) * Math.PI);

export function seatAt(center: Point, angle: number, i: number) {
  const a = angle + seatAngle(i);
  return {
    x: center.x + Math.sin(a) * SEAT_RADIUS,
    z: center.z + Math.cos(a) * SEAT_RADIUS,
    y: SEAT_HEIGHT + bobOf(angle, i),
    heading: a + Math.PI / 2,
  };
}

/** count 人の席。先頭は乗り場に一番近い席で、仲間はその両どなりから順に座る。 */
export function boardingSeats(count: number, angle: number, face: number): number[] {
  const first = Math.round((face - angle) / seatAngle(1));
  return Array.from({ length: Math.min(count, SEATS) }, (_, k) => {
    const step = k % 2 ? (k + 1) / 2 : -k / 2;
    return (((first + step) % SEATS) + SEATS) % SEATS;
  });
}

const beside = (center: Point, angle: number): Point => ({
  x: center.x + Math.sin(angle) * (DECK_RADIUS + 0.8),
  z: center.z + Math.cos(angle) * (DECK_RADIUS + 0.8),
});

/** 乗り場。face は、中心から乗り場を見た向き。 */
export const boardingSpot = (center: Point, face: number) => beside(center, face);

/** 降りる場所の候補。先頭は乗り場で、仲間はその左右に並ぶ。 */
export const exitSpots = (center: Point, face: number, count: number) =>
  Array.from({ length: count }, (_, k) => beside(center, face + (k % 2 ? (k + 1) / 2 : -k / 2) * 0.2));

export const HEAR_METERS = 16;

/** 曲が聞こえるか。境目で鳴ったり消えたりしないよう、聞こえている間は少し遠くまで続ける。 */
export const audible = (distance: number, playing: boolean) => distance < HEAR_METERS + (playing ? 3 : 0);
