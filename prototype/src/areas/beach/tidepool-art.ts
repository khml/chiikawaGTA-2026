// 潮だまりの生き物の図鑑の絵。creature-art.ts の形の表に足せる形にする（枠は 60×50）。
const INK = "#5b4636";
const line = `stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
const oval = (cx: number, cy: number, rx: number, ry: number, fill: string) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${line}/>`;
const path = (d: string, fill = "none") => `<path d="${d}" fill="${fill}" ${line}/>`;
const eye = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="2.6" fill="${INK}"/>`;

export const TIDE_SHAPES: Record<string, (main: string, sub: string) => string> = {
  star: (m, s) => path("M30 3L37 18L54 20L41 31L46 47L30 38L14 47L19 31L6 20L23 18Z", m) + oval(30, 31, 8, 5, s) + eye(25, 24) + eye(35, 24),
  anemone: (m, s) => path("M16 30Q6 18 12 10Q19 14 21 28M24 28Q18 8 27 4Q33 12 31 27M35 27Q38 6 47 8Q48 18 40 29M42 31Q52 20 56 27Q52 34 44 36", s) + path("M14 45Q12 27 30 27Q48 27 46 45Z", m) + eye(24, 36) + eye(36, 36),
  hermit: (m, s) => path("M18 34Q14 8 36 6Q56 8 52 32Q40 42 18 34Z", m) + path("M34 14Q45 17 41 26Q36 31 31 25") + oval(20, 35, 11, 9, s) + path("M12 40L7 46M20 44L18 48M28 42L31 47") + eye(15, 32) + eye(24, 32),
  crab: (m, s) => path("M12 36L4 42M15 40L10 47M48 36L56 42M45 40L50 47") + oval(10, 16, 7, 7, m) + oval(50, 16, 7, 7, m) + path("M13 23L19 29M47 23L41 29") + oval(30, 33, 19, 12, m) + oval(30, 38, 9, 4, s) + eye(24, 28) + eye(36, 28),
  slug: (m, s) => path("M5 38Q10 20 30 19Q50 20 56 38Q34 46 5 38Z", m) + path("M18 21L14 9M28 19L28 7") + oval(14, 9, 3, 3, s) + oval(28, 7, 3, 3, s) + path("M40 22L44 12L47 24L52 17L51 29", s) + oval(33, 31, 5, 3, s) + eye(15, 31) + eye(23, 30),
  urchin: (m, s) => path("M30 26L30 2M30 26L47 8M30 26L55 24M30 26L50 41M30 26L10 41M30 26L5 24M30 26L13 8M30 26L19 4M30 26L41 4") + oval(30, 30, 17, 15, m) + oval(30, 36, 8, 4, s) + eye(24, 28) + eye(36, 28),
};
