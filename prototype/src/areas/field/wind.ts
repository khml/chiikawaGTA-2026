// 風車の羽が回る速さ。描画に依存しない。
import type { Weather } from "../../weather.ts";

/** 天気ごとの、風の強さに見合う速さ（ラジアン毎秒）。雪の日は静かに回る。 */
export const SAIL_SPEEDS: Record<Weather, number> = { sunny: 0.55, cloudy: 0.95, rain: 1.6, snow: 0.3 };
/** 速さが変わる上限（ラジアン毎秒毎秒）。天気をすぐに替えても、羽が急に速くならない。 */
export const SAIL_EASE = 0.12;

// 割り切れない周期を重ねて、同じ強弱の繰り返しに見えないようにする
export const gustAt = (seconds: number) => 1 + 0.16 * Math.sin(seconds * 0.23) + 0.09 * Math.sin(seconds * 0.61 + 1.7);

export class Windmill {
  angle = 0;
  speed = SAIL_SPEEDS.sunny;
  private seconds = 0;

  /** 天気の分からない町では、晴れと同じに回す。 */
  update(dt: number, weather: Weather = "sunny") {
    this.seconds += dt;
    const gap = SAIL_SPEEDS[weather] * gustAt(this.seconds) - this.speed;
    const most = SAIL_EASE * dt;
    this.speed += Math.max(-most, Math.min(most, gap));
    this.angle = (this.angle + this.speed * dt) % (Math.PI * 2);
  }
}
