// 演奏会の決まり。曲の譜面、押した時機の判定、できばえ。描画と音の再生に依存しない。
import type { Note } from "../../music.ts";

// 長音階の、主音から数えた半音
const SCALE = [0, 2, 4, 5, 7, 9, 11];
const MELODY_LOW = 0;
const CHORD_LOW = -7;
const BASS_LOW = -14;

/** 押した時機の幅（秒）。EARLY より前は、まだどの印でもないので数えない。 */
export const PERFECT = 0.08;
export const GOOD = 0.18;
export const EARLY = 0.3;
// 描画の遅い機器では、押した知らせが次のコマより後に届くので、見送りと決めるのを少し待つ
const GRACE = 0.1;
/** 印が右端に出てから線に重なるまでの秒数。 */
export const LEAD = 2;
export const PAY = { min: 80, max: 250 };

/** 舞台の中心から見た、演奏する4体の場所。先頭が操作中のキャラ。奥の子は、先頭の陰に隠れないようにずらす。 */
export const PLACES = [[0, 0.8], [-1.25, 0.2], [1.25, 0.2], [0.65, -0.7]];
/** 客席。舞台の中心から見た場所。開始の場所の前は、演奏する子が見えるように空ける。先頭の2つは縦持ちの画面にも映る。 */
export const SEATS = [[-1.2, 2.6], [1.2, 2.6], [-2.5, 3.6], [2.5, 3.6], [-3.3, 2.5], [3.3, 2.5]];
/** 舞台の中心から、依頼を始める場所まで。 */
export const FRONT = 3.3;

/**
 * bars の1小節は8分音符8つ。数字（a は10）は音階の段で、主音が0。- は前の音をのばし、. は休み。
 * chords は小節ごとの和音の根の段。
 */
export const SONGS = [
  {
    title: "ひだまりの丘", pace: "ゆっくり", tonic: 60, bpm: 80, countIn: 1, chords: "053434543400",
    bars: [
      "2-4-7---", "5-7-9---", "7-8-7-5-", "4-----..",
      "5-5-7-5-", "4-6-8---", "7-9-7-5-", "8-6-4---",
      "5-8-7-5-", "6-8-6-4-", "2-4-2-1-", "0-----..",
    ],
  },
  {
    title: "草原かけっこ", pace: "はやい", tonic: 67, bpm: 132, countIn: 2, chords: "00345304003434540034",
    bars: (() => {
      const a = ["0-2-4-2-", "4-7-4---", "5-7-5-3-", "4-6-4-1-"];
      const b = ["5-797-5-", "3-5-7-5-", "4-2-4-7-", "8-6-4-.."];
      const c = ["7-8-7-5-", "6-6-8-6-", "5-7-9-7-", "8---6-4-"];
      return [...a, ...b, ...a, ...c, ...a];
    })(),
  },
];

const hertz = (tonic: number, degree: number) =>
  440 * 2 ** ((tonic + 12 * Math.floor(degree / 7) + SCALE[((degree % 7) + 7) % 7] - 69) / 12);

type Song = Pick<(typeof SONGS)[number], "tonic" | "bpm" | "countIn" | "chords" | "bars">;
type Judgement = keyof typeof WORTH;
/** 曲の始めからの時刻と、押してから知らせが届くまでの秒数。 */
interface Clock { time(): number; lag?(): number }

/** 曲を、鳴らす音の並び（notes）、押す時刻（chart）、長さに直す。時刻は曲の始めからの秒。 */
export function scoreOf({ tonic, bpm, countIn, chords, bars }: Song) {
  const step = 30 / bpm;
  const notes: Note[] = [];
  const chart: number[] = [];
  const add = (part: Note["part"], at: number, steps: number, degree: number, low: number) =>
    notes.push({ part, at: at * step, seconds: steps * step, hertz: hertz(tonic, degree + low) });
  for (let beat = 0; beat < countIn * 4; beat++) add("click", beat * 2, 0.5, 7, MELODY_LOW);
  const accompany = (bar: number, root: number) => {
    for (const slot of [0, 4]) add("bass", bar * 8 + slot, 1.8, root, BASS_LOW);
    for (const slot of [2, 6]) for (const third of [0, 2, 4]) add("chord", bar * 8 + slot, 0.8, root + third, CHORD_LOW);
  };
  bars.forEach((text, i) => {
    const bar = countIn + i;
    accompany(bar, Number(chords[i]));
    for (const { 0: token, index } of text.matchAll(/[0-9a-z]-*/g)) {
      add("melody", bar * 8 + index, token.length, parseInt(token[0], 36), MELODY_LOW);
      if (index % 2 === 0) chart.push((bar * 8 + index) * step);
    }
  });
  // 最後の1小節は、主音をのばして終わる
  const last = (countIn + bars.length) * 8;
  add("melody", last, 6, 7, MELODY_LOW);
  add("bass", last, 6, 0, BASS_LOW);
  for (const third of [0, 2, 4]) add("chord", last, 6, third, CHORD_LOW);
  notes.sort((a, b) => a.at - b.at);
  return { notes, chart, seconds: (last + 8) * step, beat: step * 2 };
}

/**
 * 曲の時刻。wall は画面の時計、audio は音の時計（鳴らせないときは null）で、どちらも秒。
 * 音の時計が使える間はそれに合わせる。経った分を足すので、途中で使える時計が替わっても時刻は飛ばない。
 */
export function songClock(wall: () => number, audio: () => number | null = () => null) {
  let time = 0;
  let held = false;
  let last = [wall(), audio()];
  const read = () => {
    const now = [wall(), audio()];
    if (!held) time += now[1] !== null && last[1] !== null ? now[1] - last[1] : now[0] - last[0];
    last = now;
    return time;
  };
  return {
    time: read,
    pause() {
      read();
      held = true;
    },
    resume() {
      read();
      held = false;
    },
  };
}

export const gradeOf = (rate: number) => (rate >= 0.8 ? "great" : rate >= 0.45 ? "good" : "try");

/** ぴったりは1、まあまあは0.6と数え、10円きざみで払う。 */
export const payOf = (rate: number) => PAY.min + 10 * Math.round(((PAY.max - PAY.min) / 10) * rate);

const WORTH = { perfect: 1, good: 0.6, miss: 0 };

/**
 * 1曲ぶんの遊び。返す物の約束は missions.ts の MissionBoard を参照。
 * 時刻は begin で渡す clock の { time(), lag() } から読む。update の dt は上限があり、足すと曲とずれる。
 * lag は、押してからその知らせを処理するまでの秒数。onDone は、最後まで演奏したときに呼ぶ。
 */
export function perform(song: Song, stage: any, onDone: () => void = () => {}) {
  const score = scoreOf(song);
  const { chart } = score;
  const results: Judgement[] = [];
  let clock: Clock | null = null;
  const now = () => clock?.time() ?? 0;

  const judge = (word: Judgement) => {
    results.push(word);
    play.last = { word, at: now() };
  };
  const expire = (time: number, wait: number) => {
    while (results.length < chart.length && time - chart[results.length] > GOOD + wait) judge("miss");
  };

  const play = {
    song, score, stage,
    targets: [],
    results,
    last: null,
    finished: false,
    text: "印が線に重なったら鳴らそう",
    short: "印で押す",
    action: { label: "ならす", use: (repeated?: boolean) => repeated || press() },
    begin(given: Clock) {
      clock = given;
    },
    time: now,
    get rate() {
      return results.reduce((sum, word) => sum + WORTH[word], 0) / chart.length;
    },
    get counts() {
      return Object.fromEntries(Object.keys(WORTH).map((word) => [word, results.filter((r) => r === word).length]));
    },
    /** 流れている印。ahead は線に重なるまでの秒数。押した印と、通り過ぎた印は含めない。 */
    markers(time = now()) {
      return chart.map((at, index) => ({ index, ahead: at - time }))
        .filter(({ index, ahead }) => index >= results.length && ahead <= LEAD);
    },
    update() {
      const time = now();
      expire(time, GRACE);
      if (time < score.seconds || play.finished) return null;
      play.finished = true;
      onDone();
      return { type: "done", bonus: payOf(play.rate) - PAY.min };
    },
  };

  function press() {
    if (!clock || play.finished) return;
    const time = now() - (clock.lag?.() ?? 0);
    expire(time, 0);
    const index = results.length;
    if (index === chart.length || chart[index] - time > EARLY) return;
    const off = Math.abs(chart[index] - time);
    // 早すぎる押し方は、はずれにする。数えないと、連打するだけで全部当たる
    judge(off <= PERFECT ? "perfect" : off <= GOOD ? "good" : "miss");
  }

  return play;
}
