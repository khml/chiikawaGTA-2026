// 町を歩くときの曲の譜面。エリアごとに、昼の曲と、それをゆっくり静かに編曲した夜の曲がある。
// すべてこのゲームのために書いた曲。描画と音の再生に依存しない。

type Part = "melody" | "bass" | "chord" | "beat";
interface Voice { wave: OscillatorType; volume: number; attack: number; sustain: number; release: number; glide?: number }
/** 伴奏の音1つ。根から何段上かを、up に持つ。 */
type Accompaniment = [slot: number, length: number, up: number];
interface Song {
  mode: string; tonic: number; bpm: number; slots: number; swing: number; low: { bass: number; chord: number };
  chords: string; bars: string[]; bass: Accompaniment[]; chord: Accompaniment[]; beat: string;
  voices: { melody: string; bass: string; chord: string };
}
/** 鳴らす音1つ。at は1周の始めからの秒数、hertz は高さ。 */
export interface TuneNote extends Voice { part: Part; at: number; seconds: number; hertz: number }
export interface Tune { song: string; notes: TuneNote[]; seconds: number; bar: number }

export const SCALES: Record<string, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
};

/**
 * bars は1小節を slots 個の8分音符に分けた旋律。数字と英字は音階の段（主音が0、a は10）、- は前の音をのばし、. は休み。
 * chords は小節ごとの和音の根の段。bass と chord は [始まりの段, 長さ, 根から何段上か]、beat は x が太鼓、o が小さな拍。
 * swing は裏拍を遅らせる割合、low は伴奏を旋律より何段下げるか。
 */
export const SONGS: Record<string, Song> = {
  meadow: {
    mode: "major", tonic: 60, bpm: 96, slots: 8, swing: 0, low: { bass: -14, chord: -7 },
    chords: "0304531403045340",
    bars: [
      "4-2-4-7-", "5---7-5-", "4-2-0-2-", "4-----6-", "7-5-7-9-", "7---5-3-", "5-3-1-3-", "4---..4-",
      "4-2-4-7-", "5-7-a-7-", "9---7-4-", "8-6-4-6-", "7-9-7-5-", "a---7-5-", "6-4-6-8-", "7-----4-",
    ],
    bass: [[0, 2, 0], [4, 2, 4]],
    chord: [2, 6].flatMap((slot) => [0, 2, 4].map((up) => [slot, 1.2, up])),
    beat: "x.o.o.o.",
    voices: { melody: "flute", bass: "round", chord: "soft" },
  },
  beach: {
    mode: "major", tonic: 62, bpm: 90, slots: 6, swing: 0, low: { bass: -14, chord: -7 },
    chords: "0033051400335140",
    bars: [
      "2--4--", "7----4", "5--7--", "5-----", "4--2--", "5----7", "8--5--", "4----.",
      "2--4--", "9----7", "a--9--", "7-----", "7--9--", "8----5", "6--8--", "7--4--",
    ],
    bass: [[0, 3, 0], [3, 3, 4]],
    chord: [[1, 2, 0], [2, 2, 2], [4, 2, 4], [5, 1, 2]],
    beat: "o..o..",
    voices: { melody: "wave", bass: "round", chord: "drop" },
  },
  festival: {
    mode: "mixolydian", tonic: 67, bpm: 126, slots: 4, swing: 0, low: { bass: -14, chord: -7 },
    chords: "00603306006036003300660033006600",
    bars: [
      "4-4-", "7-4-", "6-4-", "2-0-", "3-5-", "7-5-", "4-2-", "1-3-",
      "4-4-", "7-9-", "8-6-", "4-2-", "3-5-", "6-8-", "7-4-", "0-..",
      "557-", "875-", "447-", "9-7-", "668-", "a-86", "7-9-", "7---",
      "557-", "a-87", "9-74", "7-4-", "668-", "8-6-", "7-4-", "0-4-",
    ],
    bass: [[0, 1, 0], [2, 1, 4]],
    chord: [1, 3].flatMap((slot) => [0, 2, 4].map((up) => [slot, 0.8, up])),
    beat: "x.xo",
    voices: { melody: "reed", bass: "plump", chord: "soft" },
  },
  forest: {
    mode: "dorian", tonic: 57, bpm: 84, slots: 6, swing: 0, low: { bass: -7, chord: -7 },
    chords: "003306440230664020330640",
    bars: [
      "0---2-", "4-----", "5---4-", "3-----", "2---4-", "6---3-", "4-----", "4---..",
      "7---6-", "4-2---", "3-5-7-", "4-----", "6---8-", "6-3---", "4-6-8-", "7-----",
      "9---8-", "7---4-", "5-7---", "5---3-", "4-2-0-", "3---1-", "4-1---", "0---..",
    ],
    bass: [[0, 6, 0]],
    chord: [[2, 2, 2], [3, 2, 4], [4, 2, 7]],
    beat: "o...o.",
    voices: { melody: "hollow", bass: "drone", chord: "drop" },
  },
  field: {
    mode: "major", tonic: 65, bpm: 108, slots: 8, swing: 0.34, low: { bass: -14, chord: -7 },
    chords: "0030514400303400",
    bars: [
      "0-2-4-4-", "7-4-2-4-", "5-5-7-5-", "4---2-..", "5-7-9-7-", "8-5-3-5-", "4-6-8-6-", "4---6-8-",
      "9-7-4-7-", "9-9a9-7-", "a-7-5-7-", "9---7-..", "8-7-5-3-", "4-6-8-6-", "7-4-2-4-", "0---..2-",
    ],
    bass: [0, 2, 4, 6].map((slot) => [slot, 1.5, slot % 4 ? 4 : 0]),
    chord: [3, 7].flatMap((slot) => [2, 4].map((up) => [slot, 1, up])),
    beat: "x.o.x.oo",
    voices: { melody: "pluck", bass: "plump", chord: "soft" },
  },
  mountain: {
    mode: "mixolydian", tonic: 62, bpm: 100, slots: 6, swing: 0.18, low: { bass: -14, chord: -7 },
    chords: "0063046003640630",
    bars: [
      "0-2-4-", "7---4-", "6-8-6-", "4---2-", "0-2-4-", "5-7-9-", "8-6-4-", "4---..",
      "7-7-9-", "a---7-", "9-7-5-", "7---4-", "6-4-6-", "8-6-4-", "2-4-2-", "0---2-",
    ],
    bass: [[0, 3, 0], [3, 3, 4]],
    chord: [2, 4].flatMap((slot) => [0, 2, 4].map((up) => [slot, 0.9, up])),
    beat: "x.oxo.",
    voices: { melody: "alp", bass: "round", chord: "soft" },
  },
  village: {
    mode: "major", tonic: 67, bpm: 112, slots: 6, swing: 0, low: { bass: -14, chord: -7 },
    chords: "0340530403405430",
    bars: [
      "2-4-7-", "6-4---", "5-3-5-", "4---2-", "0-2-4-", "5-7-5-", "6-4-2-", "1---4-",
      "2-4-7-", "9-7-4-", "7-5-3-", "4---6-", "7-9-7-", "5-7-4-", "3-1-3-", "0---..",
    ],
    bass: [[0, 2, 0], [3, 2, 4]],
    chord: [2, 5].flatMap((slot) => [0, 2, 4].map((up) => [slot, 0.9, up])),
    beat: "x.ox.o",
    voices: { melody: "koto", bass: "plump", chord: "drop" },
  },
};

// 効果音（sounds.ts）が埋もれないよう、どの音も効果音より小さくする
const VOICES: Record<string, Voice> = {
  alp: { wave: "triangle", volume: 0.052, attack: 0.04, sustain: 0.65, release: 0.11 },
  flute: { wave: "triangle", volume: 0.058, attack: 0.02, sustain: 0.55, release: 0.06 },
  wave: { wave: "sine", volume: 0.055, attack: 0.07, sustain: 0.7, release: 0.12 },
  reed: { wave: "square", volume: 0.024, attack: 0.01, sustain: 0.5, release: 0.04 },
  hollow: { wave: "triangle", volume: 0.055, attack: 0.09, sustain: 0.6, release: 0.2 },
  pluck: { wave: "sawtooth", volume: 0.04, attack: 0.005, sustain: 0.3, release: 0.03 },
  koto: { wave: "triangle", volume: 0.055, attack: 0.006, sustain: 0.38, release: 0.09 },
  round: { wave: "sine", volume: 0.055, attack: 0.02, sustain: 0.4, release: 0.05 },
  plump: { wave: "triangle", volume: 0.045, attack: 0.01, sustain: 0.25, release: 0.03 },
  drone: { wave: "sine", volume: 0.045, attack: 0.25, sustain: 0.6, release: 0.3 },
  soft: { wave: "triangle", volume: 0.012, attack: 0.01, sustain: 0.3, release: 0.04 },
  drop: { wave: "sine", volume: 0.02, attack: 0.01, sustain: 0.1, release: 0.05 },
  drum: { wave: "sine", volume: 0.035, attack: 0.004, sustain: 0.03, release: 0.02, glide: 1.8 },
  tick: { wave: "triangle", volume: 0.008, attack: 0.002, sustain: 0.05, release: 0.01 },
  bell: { wave: "sine", volume: 0.025, attack: 0.05, sustain: 0.2, release: 0.2 },
  hush: { wave: "sine", volume: 0.023, attack: 0.2, sustain: 0.6, release: 0.3 },
  mist: { wave: "triangle", volume: 0.007, attack: 0.08, sustain: 0.4, release: 0.2 },
};

const NIGHT_SPEED = 0.72;

/** 昼の曲から、ゆっくり静かな夜の編曲を作る。旋律と和音の進みは昼と同じ。 */
const atNight = (song: Song): Song => ({
  ...song,
  bpm: Math.round(song.bpm * NIGHT_SPEED),
  swing: 0,
  bass: [[0, song.slots, 0]],
  chord: [0, 2, 4].map((up, i) => [(i * song.slots) / 4, song.slots / 2, up]),
  beat: "o".padEnd(song.slots, "."),
  voices: { melody: "bell", bass: "hush", chord: "mist" },
});

/** 曲を、鳴らす音の並び（時刻は1周の始めからの秒）と、1周と1小節の秒数に直す。 */
export function compile({ mode, tonic, bpm, slots, swing, low, chords, bars, bass, chord, beat, voices }: Song) {
  const step = 30 / bpm;
  const scale = SCALES[mode];
  const hertz = (degree: number) => 440 * 2 ** ((tonic + 12 * Math.floor(degree / 7) + scale[((degree % 7) + 7) % 7] - 69) / 12);
  const timeOf = (slot: number) => (slot + (Math.floor(slot) % 2 ? swing : 0)) * step;
  const notes: TuneNote[] = [];
  const add = (part: Part, voice: string, slot: number, length: number, degree: number) => {
    const at = timeOf(slot);
    notes.push({ part, at, seconds: timeOf(slot + length) - at, hertz: hertz(degree), ...VOICES[voice] });
  };
  bars.forEach((text, bar) => {
    const first = bar * slots;
    const root = Number(chords[bar]);
    for (const { 0: token, index } of text.matchAll(/[0-9a-z]-*/g)) {
      add("melody", voices.melody, first + index, token.length, parseInt(token[0], 36));
    }
    for (const [slot, length, up] of bass) add("bass", voices.bass, first + slot, length, root + up + low.bass);
    for (const [slot, length, up] of chord) add("chord", voices.chord, first + slot, length, root + up + low.chord);
    for (const [slot, mark] of [...beat].entries()) {
      if (mark === "x") add("beat", "drum", first + slot, 1, low.bass);
      if (mark === "o") add("beat", "tick", first + slot, 0.5, 14);
    }
  });
  notes.sort((a, b) => a.at - b.at);
  return { notes, seconds: bars.length * slots * step, bar: slots * step };
}

/** 曲の名前は「エリア-day」か「エリア-night」。 */
export const TUNES: Record<string, Tune> = Object.fromEntries(Object.entries(SONGS).flatMap(([area, song]) =>
  ([["day", song], ["night", atNight(song)]] as [string, Song][]).map(([time, arranged]) =>
    [`${area}-${time}`, { song: area, ...compile(arranged) }])));
