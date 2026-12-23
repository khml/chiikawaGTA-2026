// どの出来事で、どの音を、どこで鳴らすか。描画と音の再生に依存しない。

import type { MissionEvent, MissionPoint, Play } from "./missions.ts";
import type { Point } from "./movement.ts";

/** 音の粒1つ。at は鳴り始めの遅れ（秒）。 */
export interface SoundNote { wave: OscillatorType | "noise"; from: number; to: number; at?: number; seconds: number }
/** group の同じ音は、gap 秒たつまで続けては鳴らさない。 */
export interface Sound { volume: number; notes: SoundNote[]; group?: string; gap?: number }
interface Waiting { name: string; at?: Point; strength: number }
interface Talker extends Point { talks: number }
interface Now {
  who: number; position: Point & { y: number }; speed: number; wet?: boolean;
  driving: boolean; indoors: boolean; money: number;
  talkers: Talker[]; event?: MissionEvent | null; picked?: string | null;
}
/** 前のコマの様子。 */
interface Last extends Point {
  y: number; who: number; driving: boolean; indoors: boolean; money: number; talks: Map<Talker, number>;
}

/**
 * 音の一覧。notes は重ねて鳴らす音の粒で、from から to の高さ（Hz）へ滑らかに変わる。
 *   wave   波の形。noise はざらついた音で、高さは残す音域の中心になる
 *   at     鳴り始めの遅れ（秒）
 * 新しい音は、ここに1行足して emit(名前) を呼ぶ。
 */
export const SOUNDS: Record<string, Sound> = {
  step: { volume: 0.1, notes: [{ wave: "noise", from: 900, to: 500, seconds: 0.05 }] },
  splash: { volume: 0.26, notes: [{ wave: "noise", from: 1500, to: 420, seconds: 0.28 }, { wave: "sine", from: 320, to: 110, seconds: 0.14 }] },
  paddle: { volume: 0.1, notes: [{ wave: "noise", from: 700, to: 1300, seconds: 0.13 }] },
  jump: { volume: 0.22, notes: [{ wave: "sine", from: 280, to: 620, seconds: 0.16 }] },
  land: { volume: 0.22, notes: [{ wave: "sine", from: 170, to: 80, seconds: 0.09 }] },
  pluck: { volume: 0.3, notes: [{ wave: "noise", from: 1500, to: 3200, seconds: 0.07 }, { wave: "sine", from: 330, to: 900, at: 0.04, seconds: 0.09 }] },
  pick: { volume: 0.26, notes: [{ wave: "sine", from: 520, to: 780, seconds: 0.1 }] },
  door: { volume: 0.3, notes: [{ wave: "noise", from: 420, to: 180, seconds: 0.1 }, { wave: "sine", from: 130, to: 70, seconds: 0.12 }] },
  start: { volume: 0.24, notes: [{ wave: "triangle", from: 523, to: 523, seconds: 0.12 }, { wave: "triangle", from: 784, to: 784, at: 0.12, seconds: 0.2 }] },
  success: {
    volume: 0.26,
    notes: [523, 659, 784, 1047].map((hertz, i) => ({ wave: "triangle", from: hertz, to: hertz, at: i * 0.1, seconds: i === 3 ? 0.35 : 0.12 })),
  },
  failed: { volume: 0.24, notes: [{ wave: "triangle", from: 392, to: 370, seconds: 0.2 }, { wave: "triangle", from: 294, to: 233, at: 0.2, seconds: 0.4 }] },
  coin: { volume: 0.16, notes: [{ wave: "square", from: 1319, to: 1319, seconds: 0.06 }, { wave: "square", from: 1760, to: 1760, at: 0.06, seconds: 0.2 }] },
  talk: { volume: 0.18, notes: [300, 380, 330].map((hertz, i) => ({ wave: "sine", from: hertz, to: hertz * 1.25, at: i * 0.08, seconds: 0.06 })) },
  tap: { volume: 0.14, notes: [{ wave: "sine", from: 720, to: 540, seconds: 0.04 }] },
  rustle: { volume: 0.2, notes: [{ wave: "noise", from: 2600, to: 1200, seconds: 0.14 }, { wave: "noise", from: 1800, to: 3000, at: 0.08, seconds: 0.16 }] },
  fell: { volume: 0.24, notes: [{ wave: "sawtooth", from: 240, to: 90, seconds: 0.2 }, { wave: "noise", from: 380, to: 90, at: 0.26, seconds: 0.22 }] },
  clatter: { volume: 0.22, notes: [620, 430, 520].map((hertz, i) => ({ wave: "triangle", from: hertz, to: hertz * 0.7, at: i * 0.07, seconds: 0.07 })) },
  pop: { volume: 0.22, notes: [{ wave: "sine", from: 900, to: 180, seconds: 0.07 }, { wave: "noise", from: 2400, to: 1800, seconds: 0.04 }] },
  hay: { volume: 0.2, notes: [{ wave: "noise", from: 1100, to: 350, seconds: 0.26 }] },
  // 斜めに擦ると離れてはまた当たるので、続けては鳴らさない
  bonk: { volume: 0.24, group: "crash", gap: 0.2, notes: [{ wave: "sine", from: 190, to: 110, seconds: 0.1 }] },
  bang: { volume: 0.26, group: "crash", gap: 0.2, notes: [{ wave: "sine", from: 120, to: 55, seconds: 0.18 }, { wave: "noise", from: 320, to: 120, seconds: 0.09 }] },
  parts: { volume: 0.18, notes: [880, 660, 990, 700].map((hertz, i) => ({ wave: "square", from: hertz, to: hertz * 0.9, at: i * 0.09, seconds: 0.05 })) },
  poke: { volume: 0.18, notes: [{ wave: "noise", from: 900, to: 2600, seconds: 0.09 }] },
  dizzy: { volume: 0.2, notes: [880, 740, 880, 620].map((hertz, i) => ({ wave: "sine", from: hertz, to: hertz * 0.85, at: i * 0.1, seconds: 0.1 })) },
  ouch: { volume: 0.24, notes: [{ wave: "triangle", from: 420, to: 150, seconds: 0.16 }, { wave: "sine", from: 130, to: 70, at: 0.14, seconds: 0.12 }] },
  hiss: { volume: 0.16, notes: [{ wave: "noise", from: 4200, to: 2600, seconds: 0.7 }] },
  stall: { volume: 0.22, notes: [{ wave: "noise", from: 700, to: 200, seconds: 0.18 }, { wave: "sine", from: 140, to: 50, at: 0.2, seconds: 0.25 }] },
  drum: { volume: 0.3, notes: [{ wave: "sine", from: 210, to: 90, seconds: 0.12 }] },
  repaired: { volume: 0.22, notes: [659, 988].map((hertz, i) => ({ wave: "triangle", from: hertz, to: hertz, at: i * 0.09, seconds: 0.18 })) },
};

export const secondsOf = (name: string) => Math.max(...SOUNDS[name].notes.map(({ at = 0, seconds }) => at + seconds));

export const MAX_SOUNDS = 8;
export const MAX_SAME = 3;
// 場面を切り替える暗転（indoors.js）と同じ長さ
export const SWITCH_SECONDS = 0.4;
const WALK_STRIDE = 0.42;
const RUN_STRIDE = 0.62;
const RUNNING = 1.6;
// これより大きく動いたコマは、歩いたのではなく、別の場所へ移された
const LEAP = 0.5;
const HEARING = 7;
const GRASS = ["weed", "grass", "goldgrass"];

/** 音の大きさと左右。here は聞く人の場所、yaw は視点の向き。場所のない音は、真ん中でそのまま鳴らす。 */
export function heardAt(at: Point | null | undefined, here: Point, yaw: number) {
  if (!at) return { volume: 1, pan: 0 };
  const dx = at.x - here.x;
  const dz = at.z - here.z;
  const side = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  return { volume: 1 / (1 + (Math.hypot(dx, dz) / HEARING) ** 2), pan: Math.max(-1, Math.min(1, side / HEARING)) };
}

/**
 * 依頼を進める前に呼び、進めたあとの出来事を渡すと、拾った音の名前を返す関数を返す。
 * エリア固有の遊びの完了は、時間切れや、掘り終えたあとにも来るので、拾った音には数えない。
 */
export function watchPicks({ stage, play, targets }: { stage?: { kind?: string } | null; play?: Play | null; targets: MissionPoint[] }) {
  const kind = stage?.kind ?? targets[0]?.kind;
  return (event: MissionEvent | null | undefined) => {
    const picked = event?.type === "completed" ? !play && stage.kind : ["progress", "stage"].includes(event?.type);
    // 討伐は、当てた音や転んだ音を自分で鳴らす
    if (!picked || kind === "foe") return null;
    return GRASS.includes(kind) ? "pluck" : "pick";
  };
}

const EVENTS: Record<string, string> = { started: "start", completed: "success", failed: "failed" };

/** 毎コマの様子を見比べて、鳴らす音を決める。 */
export class Listener {
  waiting: Waiting[] = [];
  playing: { name: string; left: number }[] = [];
  /** 続けては鳴らさない組の、残りの秒数。 */
  resting: Record<string, number> = {};
  /** 前の足音から歩いた長さ。 */
  stride = 0;
  /** 場面の切り替えで、鳴らさない残りの秒数。 */
  quiet = 0;
  last: Last | undefined;

  /** 見比べるだけでは分からない音を足す。strength（0〜1）は大きさに掛ける。 */
  emit(name: string, { at, strength = 1 }: { at?: Point; strength?: number } = {}) {
    if (!SOUNDS[name]) throw new Error(`知らない音です: ${name}`);
    this.waiting.push({ name, at, strength });
  }

  /**
   * now は今の様子。
   *   who, position, speed   操作中のキャラの番号、場所、足の速さ
   *   wet                    足元が水の中か
   *   driving, indoors       車に乗っているか、部屋の中か
   *   money                  所持金
   *   talkers                住人の { x, z, talks }
   *   event, picked          依頼の出来事と、watchPicks が返した名前
   */
  update(dt: number, now: Now) {
    const { who, position: { x, y, z }, driving, indoors, money, talkers, event, picked } = now;
    // 借りた車の住人は入れ替わるので、並びの番号でなく住人ごとに覚える
    const talks = new Map(talkers.map((v) => [v, v.talks]));
    const last = this.last ?? { who, driving, indoors, money, talks, x, y, z };
    this.last = { who, driving, indoors, money, talks, x, y, z };
    this.playing.forEach((sound) => (sound.left -= dt));
    this.playing = this.playing.filter(({ left }) => left > 0);
    for (const group of Object.keys(this.resting)) this.resting[group] -= dt;

    if (indoors !== last.indoors) this.quiet = SWITCH_SECONDS;
    if (driving !== last.driving) this.emit("door");
    // 別のキャラや場所と見比べると、歩いても跳んでもいないのに鳴る
    if (who === last.who && !driving && !last.driving && indoors === last.indoors) this.feet(now, last);
    else this.stride = 0;
    if (picked) this.emit(picked);
    if (EVENTS[event?.type]) this.emit(EVENTS[event.type]);
    if (money !== last.money) this.emit("coin");
    talkers.forEach((v) => v.talks > (last.talks.get(v) ?? 0) && this.emit("talk", { at: { x: v.x, z: v.z } }));

    const sounds = this.waiting.splice(0);
    const silent = this.quiet > 0;
    this.quiet = Math.max(0, this.quiet - dt);
    return silent ? [] : sounds.filter((sound) => this.take(sound.name));
  }

  feet({ position: { x, y, z }, speed, wet }: Now, last: Last) {
    if (last.y === 0 && y > 0) this.emit("jump");
    if (last.y > 0 && y === 0) this.emit("land");
    const moved = Math.hypot(x - last.x, z - last.z);
    if (y > 0 || moved > LEAP) return;
    this.stride += moved;
    if (this.stride < (speed > RUNNING ? RUN_STRIDE : WALK_STRIDE)) return;
    this.stride = 0;
    this.emit(wet ? "paddle" : "step");
  }

  /** 重なりすぎて大きくならないよう、上限を超えた音は鳴らさない。 */
  take(name: string) {
    const { group, gap } = SOUNDS[name];
    if (this.resting[group] > 0) return false;
    if (this.playing.length >= MAX_SOUNDS) return false;
    if (this.playing.filter((sound) => sound.name === name).length >= MAX_SAME) return false;
    this.playing.push({ name, left: secondsOf(name) });
    if (gap) this.resting[group] = gap;
    return true;
  }
}
