// レースの曲と効果音。町の sounds.ts に足すと町の配る物が変わるので、譜面も消音の保存もレース側で持つ。
// 曲と音は、すべてこのレースのために書いた。
import { createAudio } from "../audio.ts";
import { createLoopPlayer, playNote } from "../loop-music.ts";
import type { Tune, TuneNote } from "../town-tunes.ts";

export type Cue = "count" | "go" | "dash" | "item" | "hit" | "goal";
type Short = [hertz: number, at: number, seconds: number];

export const CUES: Record<Cue, { wave: OscillatorType; notes: Short[] }> = {
  count: { wave: "square", notes: [[440, 0, 0.18]] },
  go: { wave: "square", notes: [[880, 0, 0.5]] },
  dash: { wave: "sawtooth", notes: [[330, 0, 0.1], [494, 0.07, 0.1], [740, 0.14, 0.22]] },
  item: { wave: "triangle", notes: [[660, 0, 0.09], [990, 0.09, 0.16]] },
  hit: { wave: "square", notes: [[220, 0, 0.12], [147, 0.1, 0.24]] },
  goal: { wave: "triangle", notes: [[523, 0, 0.16], [659, 0.16, 0.16], [784, 0.32, 0.16], [1047, 0.48, 0.6]] },
};

const EIGHTH = 0.2;
// 数字は中央のドから上の半音の数。null は休み
const MELODY = [
  7, 7, 12, null, 11, 9, 7, 4, 5, 9, 12, 14, 12, null, 9, null,
  7, 11, 14, null, 12, 11, 9, 7, 9, 7, 4, 2, 4, null, null, null,
];
const ROOTS = [0, 5, 7, 0];
const hertz = (semitone: number) => 261.63 * 2 ** (semitone / 12);

const note = (part: TuneNote["part"], wave: OscillatorType, volume: number, at: number, seconds: number, semitone: number): TuneNote =>
  ({ part, wave, volume, attack: 0.01, sustain: 0.6, release: 0.05, at, seconds, hertz: hertz(semitone) });

export const TUNE: Tune = {
  song: "grand-prix",
  seconds: MELODY.length * EIGHTH,
  bar: 8 * EIGHTH,
  // 予約する側は、始まりの早い順に並んでいることを前提にする
  notes: MELODY.flatMap((pitch, i) => [
    ...(pitch === null ? [] : [note("melody", "square", 0.035, i * EIGHTH, EIGHTH * 0.9, pitch)]),
    note("bass", "triangle", 0.09, i * EIGHTH, EIGHTH * 0.8, ROOTS[Math.floor(i / 8)] - 24 + (i % 2 ? 12 : 0)),
  ]),
};

export function createSound(storage: Pick<Storage, "getItem" | "setItem"> | null) {
  const own = storage && {
    getItem: (key: string) => storage.getItem(`race:${key}`),
    setItem: (key: string, value: string) => storage.setItem(`race:${key}`, value),
  };
  let paused = false;
  const audio = createAudio({ Context: globalThis.AudioContext, storage: own, isHidden: () => paused || document.hidden });
  const music = createLoopPlayer(audio, { race: TUNE });
  // 画面なしの確認は、耳の代わりにこれを読む
  const log: Cue[] = [];
  return {
    log,
    music,
    get on() { return audio.on; },
    start: () => audio.start(),
    showHidden: () => audio.showHidden(),
    pause(value: boolean) {
      paused = value;
      audio.showHidden();
    },
    toggle: () => audio.toggle(),
    step: (playing: boolean) => music.step(playing ? "race" : null, 0.4),
    play(cue: Cue) {
      log.push(cue);
      const port = audio.on ? audio.open() : null;
      if (!port) return;
      port.out.gain.value = 1;
      const { wave, notes } = CUES[cue];
      for (const [pitch, at, seconds] of notes) {
        playNote(port.context as AudioContext, port.out,
          { wave, volume: 0.12, attack: 0.01, sustain: 0.7, release: 0.08, seconds, hertz: pitch }, port.context.currentTime + at);
      }
    },
  };
}
