// 図鑑に出す、種類ごとの小さな絵（SVGの文字列）。独自の意匠で、目と丸い形でそろえ、本物らしくしない。

import { TIDE_SHAPES } from "./areas/beach/tidepool-art.ts";
import type { Look } from "./creatures.ts";

const INK = "#5b4636";
const line = `stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
const oval = (cx: number, cy: number, rx: number, ry: number, fill: string, extra = "") => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${line} ${extra}/>`;
const path = (d: string, fill = "none") => `<path d="${d}" fill="${fill}" ${line}/>`;
const eye = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="2.6" fill="${INK}"/>`;

const SHAPES: Record<string, (main: string, sub: string) => string> = {
  ...TIDE_SHAPES,
  round: (m, s) => path("M44 24L58 12V36Z", m) + oval(28, 24, 20, 15, m) + oval(26, 30, 11, 6, s) + eye(17, 20),
  slim: (m, s) => path("M46 24L58 15V33Z", s) + oval(27, 24, 23, 9, m) + path("M14 24H42") + eye(12, 21),
  whisker: (m, s) => path("M44 24L58 14V34Z", m) + oval(28, 25, 21, 13, m) + oval(26, 31, 13, 5, s) + path("M10 27Q2 28 3 36M13 30Q10 38 15 40") + eye(16, 21),
  puffer: (m, s) => path("M46 24L58 16V32Z", m) + oval(29, 24, 19, 19, m) + oval(29, 33, 13, 8, s) + path("M29 5V1M14 11L11 7M44 11L47 7") + eye(19, 19) + eye(33, 19),
  flat: (m, s) => path("M45 26L58 18V36Z", m) + oval(27, 26, 23, 12, m) + oval(30, 29, 5, 3, s) + oval(20, 31, 3, 2, s) + eye(13, 20) + eye(21, 18),
  squid: (m, s) => path("M30 3L46 24H14Z", m) + oval(30, 26, 12, 10, m) + path("M21 34Q18 42 22 45M28 36Q27 43 30 46M34 36Q36 43 34 46M39 34Q43 42 39 45") + oval(30, 16, 4, 3, s) + eye(25, 26) + eye(35, 26),
  horse: (m, s) => path("M26 16Q48 22 34 36Q28 46 40 43Q36 50 27 45Q18 36 28 28Q30 24 20 20Z", m) + oval(24, 13, 11, 9, m) + path("M15 14L4 17L15 19", m) + path("M38 22L47 20L42 30Z", s) + eye(23, 11),
  butterfly: (m, s) => oval(18, 17, 14, 12, m) + oval(42, 17, 14, 12, m) + oval(21, 34, 10, 9, m) + oval(39, 34, 10, 9, m) + oval(17, 17, 5, 4, s) + oval(43, 17, 5, 4, s) + oval(30, 27, 4, 15, s) + path("M28 13Q24 5 19 5M32 13Q36 5 41 5") + eye(28.5, 18) + eye(31.5, 18),
  ladybug: (m, s) => oval(30, 27, 19, 18, m) + oval(30, 12, 10, 7, s) + path("M30 18V45") + `<g fill="${s}"><circle cx="20" cy="27" r="4"/><circle cx="40" cy="27" r="4"/><circle cx="23" cy="38" r="3"/><circle cx="37" cy="38" r="3"/></g>` + eye(26, 11) + eye(34, 11),
  hopper: (m, s) => path("M36 30L48 14L52 40", "none") + oval(33, 29, 18, 10, m) + oval(17, 23, 11, 11, m) + path("M22 37L18 45M34 39L34 45") + oval(24, 29, 5, 9, s) + path("M13 13Q8 4 3 5M18 12Q18 4 24 3") + eye(13, 21),
  firefly: (m, s) => oval(17, 16, 12, 8, "#ffffff") + oval(43, 16, 12, 8, "#ffffff") + oval(30, 36, 11, 11, s) + oval(30, 23, 10, 10, m) + path("M16 37L10 40M44 37L50 40M30 50V47") + eye(26, 21) + eye(34, 21),
  dragonfly: (m, s) => oval(15, 17, 14, 5, s) + oval(45, 17, 14, 5, s) + oval(17, 28, 12, 4, s) + oval(43, 28, 12, 4, s) + oval(30, 29, 4, 17, m) + oval(30, 11, 9, 7, m) + eye(26, 9) + eye(34, 9),
  beetle: (m, s) => path("M14 30L6 36M16 38L11 45M46 30L54 36M44 38L49 45") + oval(30, 31, 17, 15, m) + oval(30, 19, 11, 8, s) + path("M28 12L27 5L22 2M28 12H33L32 5L38 2", s) + path("M30 25V45") + eye(25, 19) + eye(35, 19),
  stag: (m, s) => path("M14 30L6 36M16 38L11 45M46 30L54 36M44 38L49 45") + path("M22 16Q10 10 20 1Q17 9 26 13ZM38 16Q50 10 40 1Q43 9 34 13Z", s) + oval(30, 32, 16, 14, m) + oval(30, 19, 12, 8, m) + path("M30 27V45") + eye(25, 19) + eye(35, 19),
  clam: (m, s) => path("M8 30Q10 8 30 9Q52 10 52 29Q45 42 30 42Q14 42 8 30Z", m) + path("M16 32Q30 39 45 31", "none") + oval(22, 20, 6, 4, s),
  fan: (m, s) => path("M30 43L6 22Q10 6 30 6Q50 6 54 22Z", m) + path("M30 42L17 13M30 42V8M30 42L43 13") + oval(30, 42, 8, 4, s),
  spiral: (m, s) => path("M8 38Q6 14 28 7Q50 3 53 24Q54 40 38 43Q24 45 8 38Z", m) + path("M38 34Q28 34 28 25Q29 17 38 18Q45 20 43 27Q40 31 36 27") + oval(16, 36, 7, 4, s),
  pearl: (m, s) => path("M6 24Q12 6 30 6Q48 6 54 24Z", m) + path("M6 30Q14 45 30 45Q46 45 54 30Z", m) + oval(30, 29, 9, 9, s) + `<circle cx="27" cy="26" r="2.5" fill="${m}"/>`,
};

/** 読み上げには名前の文字を使うので、絵は飾りにする。 */
export function creatureSvg({ look: { shape, main, sub } }: { look: Look }) {
  return `<svg viewBox="0 0 60 50" aria-hidden="true">${SHAPES[shape](main, sub)}</svg>`;
}

export const ART_SHAPES = Object.keys(SHAPES);
