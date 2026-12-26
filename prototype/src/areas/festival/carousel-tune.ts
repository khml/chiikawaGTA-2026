// 回転木馬の曲。このゲームのために書いた、3拍子の短い曲。
import { compile, type Tune } from "../../town-tunes.ts";

export const CAROUSEL_TUNE: Tune = {
  song: "carousel",
  ...compile({
    mode: "major", tonic: 69, bpm: 120, slots: 6, swing: 0, low: { bass: -14, chord: -7 },
    chords: "0403041404531440",
    bars: [
      "4-7-9-", "8---6-", "7-9-7-", "5---7-", "4-7-9-", "a-8-6-", "8-5-3-", "4-----",
      "2-4-7-", "6---8-", "9-7-5-", "7-5-3-", "5-8-a-", "8-6-4-", "6-4-1-", "0---..",
    ],
    bass: [[0, 2, 0]],
    chord: [2, 4].flatMap((slot) => [0, 2, 4].map((up) => [slot, 1.2, up] as [number, number, number])),
    beat: "x.o.o.",
    voices: { melody: "flute", bass: "plump", chord: "drop" },
  }),
};
