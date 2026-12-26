// 天気の移り変わりと季節の決まり。画面なしで確かめられるよう、描画を扱わない。
import { TOWN_HALF, viewStretch } from "./layout.ts";

export type Weather = "sunny" | "cloudy" | "rain" | "snow";
export type Season = "spring" | "summer" | "autumn" | "winter";
/** 粒の降る箱の大きさと、落ちる速さ、横揺れの幅。 */
interface Fall { width: number; height: number; speed: number; sway: number }

export const WEATHERS: Weather[] = ["sunny", "cloudy", "rain", "snow"];
export const SEASONS: Season[] = ["spring", "summer", "autumn", "winter"];
export const WEATHER_NAMES: Record<Weather, string> = { sunny: "はれ", cloudy: "くもり", rain: "あめ", snow: "ゆき" };
export const SEASON_NAMES: Record<Season, string> = { spring: "春", summer: "夏", autumn: "秋", winter: "冬" };

// 秒。くもりは雨や雪の予兆でもあるので、気づける長さを残す
export const SPELLS: Record<Weather, [short: number, long: number]> = { sunny: [150, 300], cloudy: [45, 80], rain: [90, 160], snow: [90, 160] };
// 開いた直後に天気が変わると、ほかの確認の画面や結果が毎回違ってしまうので、始めの晴れの長さは固定する
export const FIRST_SPELL = 200;
export const FADE_SECONDS = 15;
const COVER_SECONDS = 40;
const MELT_SECONDS = 60;
const WET_SECONDS = 30;
const DRY_SECONDS = 90;
const CLOUDS: Record<Weather, number> = { sunny: 0, cloudy: 0.7, rain: 1, snow: 1 };
// 冬に降るうち、雪になる割合。ほかの季節は雨だけ
const SNOW_SHARE = 0.8;
const PRECIPITATION_SHARE = 0.65;
// 止まる距離の伸びを1割に収める。依頼の時間に響かせないため
const SLIPPERY = 0.09;

export const seasonOfDate = (date: Date) => SEASONS[Math.floor(((date.getMonth() + 10) % 12) / 3)];

const approach = (value: number, target: number, amount: number) =>
  value < target ? Math.min(target, value + amount) : Math.max(target, value - amount);

/** くもりを挟まずに降り出したり晴れたりはしない。 */
export function nextWeather(weather: Weather, season: Season, random: () => number): Weather {
  if (weather !== "cloudy") return "cloudy";
  if (random() >= PRECIPITATION_SHARE) return "sunny";
  return season === "winter" && random() < SNOW_SHARE ? "snow" : "rain";
}

/**
 * いまの天気と、見た目に使う量（どれも0〜1）。cloud は雲、rain と snow は降り方、
 * cover は積もった雪、wet は水たまり。
 */
export class WeatherCycle {
  random: () => number;
  weather: Weather = "sunny";
  /** 次に変わるまでの秒数。 */
  left = FIRST_SPELL;
  /** ひとりでには変わらない。 */
  held = false;
  cloud = 0;
  rain = 0;
  snow = 0;
  cover = 0;
  wet = 0;

  constructor(random = Math.random) {
    this.random = random;
  }

  /** 天気をすぐに決めて、そのままにする。null で、ひとりでに変わる状態へ戻す。 */
  set(weather: Weather | null) {
    this.held = Boolean(weather);
    if (!weather) return;
    this.weather = weather;
    this.cloud = CLOUDS[weather];
    this.rain = this.wet = weather === "rain" ? 1 : 0;
    this.snow = this.cover = weather === "snow" ? 1 : 0;
  }

  update(dt: number, season: Season) {
    if (!this.held) {
      this.left -= dt;
      // 季節を替えたあとに、冬でないのに雪が降り続けないようにする
      const outOfSeason = this.weather === "snow" && season !== "winter";
      if (this.left <= 0 || outOfSeason) {
        this.weather = nextWeather(this.weather, season, this.random);
        const [short, long] = SPELLS[this.weather];
        this.left = short + (long - short) * this.random();
      }
    }
    const fade = dt / FADE_SECONDS;
    this.cloud = approach(this.cloud, CLOUDS[this.weather], fade);
    this.rain = approach(this.rain, this.weather === "rain" ? 1 : 0, fade);
    this.snow = approach(this.snow, this.weather === "snow" ? 1 : 0, fade);
    this.cover = approach(this.cover, this.weather === "snow" ? 1 : 0, dt / (this.weather === "snow" ? COVER_SECONDS : MELT_SECONDS));
    this.wet = approach(this.wet, this.weather === "rain" ? 1 : 0, dt / (this.weather === "rain" ? WET_SECONDS : DRY_SECONDS));
  }
}

/** 車の減速にかける係数。1より小さいほど止まりにくい。 */
export const gripOf = ({ rain, snow }: Pick<WeatherCycle, "rain" | "snow">) => 1 - SLIPPERY * Math.max(rain, snow);

/**
 * 昼夜の色に重ねる度合い。grey は空を灰色へ寄せる割合、light と sun は光の倍率、near と far は霧の距離。
 * 夜の雨でも道と人が見分けられるよう、暗くする分は夜ほど減らす。
 */
export function skyLook({ cloud, rain, snow }: Pick<WeatherCycle, "cloud" | "rain" | "snow">, night: number) {
  const falling = Math.max(rain, snow);
  const dim = 1 - 0.6 * night;
  return {
    grey: 0.75 * cloud,
    light: 1 - (0.1 * cloud + 0.06 * falling) * dim,
    sun: 1 - 0.55 * cloud * dim,
    near: (34 - 4 * cloud - 8 * falling) * viewStretch(TOWN_HALF),
    far: (120 - 10 * cloud - 25 * falling) * viewStretch(TOWN_HALF),
  };
}

// 画質の段階（quality.ts）ごとの、雨粒や雪の数。1粒は三角形2つ
const DROPS = [400, 300, 200, 120];
export const dropCount = (level: number, amount: number) => Math.round(DROPS[Math.min(level, DROPS.length - 1)] * amount);

const frac = (x: number) => x - Math.floor(x);
// 毎刻み、粒の数の3倍呼ぶ。小数の % は割り算と切り捨てより遅い
const wrap = (x: number, size: number) => x - Math.floor(x / size) * size;

/**
 * i 番目の粒の位置。center を中心にした幅 width の四角の中で、上から下へくり返し落ちる。
 * 町の決まった場所に降らせるので、center が動いても粒はついて来ない。
 * into を渡すと、そこへ書いて返す。粒ごとに新しい入れ物を作ると、片付けの手間が積もる。
 */
export function dropAt(i: number, time: number, center: { x: number; z: number }, { width, height, speed, sway }: Fall, into = { x: 0, y: 0, z: 0 }) {
  const drift = sway && sway * Math.sin(time * 1.3 + i);
  into.x = center.x - width / 2 + wrap(frac(i * 0.754877) * width + drift - center.x + width / 2, width);
  into.y = wrap(frac(i * 0.381966) * height - time * speed * (0.85 + 0.3 * frac(i * 0.1234)), height);
  into.z = center.z - width / 2 + wrap(frac(i * 0.569840) * width - center.z + width / 2, width);
  return into;
}
