// 部屋に作り付けの家具と、奥の棚の小物。独自の意匠。当たり判定は rooms.js の円が持つので、その中に収める。
import * as THREE from "three";
import { ball, box, CREAM, DARK_WOOD, rod, WOOD } from "./shapes.js";

const FLAT = Math.PI / 2;
/** 右の壁ぎわの家具を、壁に沿わせる向き。 */
const ALONG_WALL = -1.13;

const ring = (radius, tube) => new THREE.TorusGeometry(radius, tube, 6, 20).rotateX(FLAT);

const PIECES = {
  table(s, { x, z, r }) {
    // 葉の形の天板
    s.add(ball, "#8fbf66", [x, 0.42, z], { scale: [r, 0.06, r * 0.72], rotate: [0, 0.5, 0] });
    s.add(rod(0.04, 0.04, r * 1.7, 6), "#6f9b4c", [x, 0.485, z], { rotate: [0, 0.5, FLAT] });
    s.add(rod(0.11, 0.18, 0.4, 10), DARK_WOOD, [x, 0.2, z]);
    s.add(rod(0.1, 0.08, 0.15, 12), "#e58a6a", [x + 0.18, 0.56, z + 0.1]);
  },
  futon(s, { x, z }) {
    s.add(box(1.05, 0.16, 1.45, 0.08), CREAM, [x, 0.08, z], { rotate: [0, 0.35, 0] });
    s.add(box(1.0, 0.18, 0.95, 0.09), "#e99a86", [x + 0.08, 0.19, z + 0.22], { rotate: [0, 0.35, 0] });
    s.add(ball, "#fff4d6", [x - 0.18, 0.26, z - 0.45], { scale: [0.34, 0.13, 0.22] });
  },
  kitchen(s, { x, z }) {
    s.add(box(1.2, 0.72, 0.6, 0.08), WOOD, [x, 0.36, z], { rotate: [0, ALONG_WALL, 0] });
    s.add(box(1.28, 0.08, 0.68), "#5fa8a0", [x, 0.76, z], { rotate: [0, ALONG_WALL, 0] });
    s.add(rod(0.2, 0.17, 0.22, 14), "#d9675c", [x - 0.08, 0.91, z + 0.18]);
    s.add(ball, "#f5cd6b", [x + 0.14, 0.87, z - 0.22], { scale: [0.11, 0.09, 0.11] });
  },

  // 花の形の机
  flowerTable(s, { x, z, r }) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      s.add(ball, "#f3a6b4", [x + Math.cos(a) * r * 0.55, 0.42, z + Math.sin(a) * r * 0.55], { scale: [r * 0.42, 0.055, r * 0.42] });
    }
    s.add(ball, "#ffe08a", [x, 0.45, z], { scale: [r * 0.45, 0.06, r * 0.45] });
    s.add(rod(0.1, 0.2, 0.42, 10), "#8fbf66", [x, 0.21, z]);
    s.add(rod(0.09, 0.07, 0.14, 12), "#8fc3e6", [x + 0.12, 0.57, z + 0.05]);
  },
  // 雲の形の寝床
  cloudBed(s, { x, z }) {
    s.add(ball, CREAM, [x, 0.12, z], { scale: [0.66, 0.16, 0.66] });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      s.add(ball, CREAM, [x + Math.cos(a) * 0.5, 0.16, z + Math.sin(a) * 0.5], { scale: [0.22, 0.17, 0.22] });
    }
    s.add(ball, "#f4c3cd", [x + 0.08, 0.27, z + 0.12], { scale: [0.46, 0.09, 0.42] });
    s.add(ball, "#fff4d6", [x - 0.18, 0.3, z - 0.3], { scale: [0.28, 0.11, 0.2] });
  },
  // 鉢植えを並べた段
  gardenShelf(s, { x, z }) {
    for (const y of [0.3, 0.68]) s.add(box(1.15, 0.07, 0.5), WOOD, [x, y, z], { rotate: [0, ALONG_WALL, 0] });
    const [dx, dz] = [Math.cos(ALONG_WALL), -Math.sin(ALONG_WALL)];
    for (const side of [-0.52, 0.52]) s.add(rod(0.035, 0.035, 0.72, 8), DARK_WOOD, [x + dx * side, 0.36, z + dz * side]);
    for (const [side, y, color] of /** @type {const} */ ([[-0.3, 0.72, "#d98c6a"], [0.3, 0.72, "#8fa8dc"], [0, 0.34, "#d98c6a"]])) {
      const [px, pz] = [x + dx * side, z + dz * side];
      s.add(rod(0.13, 0.09, 0.18, 10), color, [px, y + 0.09, pz]);
      for (const lean of [-1, 1]) s.add(ball, "#8fbf66", [px + lean * 0.07, y + 0.25, pz], { scale: [0.09, 0.035, 0.06], rotate: [0, 0, lean * 0.6] });
    }
  },

  // 地図を広げた四角い机
  mapTable(s, { x, z, r }) {
    s.add(box(r * 1.5, 0.08, r * 1.2), WOOD, [x, 0.44, z], { rotate: [0, 0.3, 0] });
    for (const [dx, dz] of [[-0.3, -0.22], [0.3, -0.22], [-0.3, 0.22], [0.3, 0.22]]) s.add(rod(0.04, 0.04, 0.42, 8), DARK_WOOD, [x + dx, 0.21, z + dz]);
    s.add(box(0.55, 0.012, 0.4, 0.005), "#f7ecd0", [x - 0.05, 0.488, z], { rotate: [0, 0.5, 0] });
    s.add(box(0.34, 0.006, 0.035, 0.002), "#e58a6a", [x - 0.06, 0.497, z + 0.02], { rotate: [0, -0.2, 0] });
    s.add(rod(0.08, 0.1, 0.18, 10), "#5f8fc0", [x + 0.3, 0.57, z - 0.16]);
    s.add(ball, "#ffd57a", [x + 0.3, 0.71, z - 0.16], { scale: [0.07, 0.08, 0.07] });
  },
  // 柱の間に布を張った寝床
  hammock(s, { x, z }) {
    for (const end of [-0.62, 0.62]) {
      s.add(rod(0.05, 0.07, 0.8, 8), DARK_WOOD, [x, 0.4, z + end]);
      s.add(ball, "#ffd86b", [x, 0.82, z + end], { scale: [0.07, 0.07, 0.07] });
    }
    for (const [dz, y, tilt] of [[-0.4, 0.43, 0.42], [0, 0.32, 0], [0.4, 0.43, -0.42]]) {
      s.add(box(0.72, 0.07, 0.46, 0.03), "#5f8fc0", [x, y, z + dz], { rotate: [tilt, 0, 0] });
    }
    s.add(ball, CREAM, [x, 0.45, z - 0.3], { scale: [0.24, 0.09, 0.17] });
  },
  // 星を見る道具の机
  starDesk(s, { x, z }) {
    s.add(box(1.15, 0.09, 0.58), WOOD, [x, 0.62, z], { rotate: [0, ALONG_WALL, 0] });
    s.add(box(1.0, 0.56, 0.46), "#8fb6da", [x, 0.3, z], { rotate: [0, ALONG_WALL, 0] });
    s.add(rod(0.025, 0.025, 0.3, 8), DARK_WOOD, [x, 0.82, z]);
    s.add(rod(0.11, 0.07, 0.56, 14), "#f5cd6b", [x - 0.04, 1.02, z + 0.02], { rotate: [0, 0, 0.95] });
    s.add(rod(0.115, 0.115, 0.06, 14), "#4f86c6", [x - 0.27, 1.18, z + 0.02], { rotate: [0, 0, 0.95] });
    s.add(ball, "#ffe27a", [x + 0.12, 0.72, z - 0.3], { scale: [0.07, 0.07, 0.07] });
  },

  // 太鼓の形の机
  drumTable(s, { x, z, r }) {
    s.add(rod(r * 0.82, r * 0.82, 0.38, 20), "#e8806c", [x, 0.22, z]);
    for (const y of [0.05, 0.41]) s.add(ring(r * 0.83, 0.035), "#ffd86b", [x, y, z]);
    s.add(rod(r * 0.88, r * 0.88, 0.05, 20), CREAM, [x, 0.45, z]);
    s.add(ball, "#8fbf66", [x + 0.12, 0.55, z + 0.08], { scale: [0.09, 0.09, 0.09] });
  },
  // 大きな毛糸玉のような寝床
  yarnBed(s, { x, z }) {
    s.add(ring(0.46, 0.2), "#f0c23c", [x, 0.2, z]);
    s.add(ring(0.42, 0.13), "#ffe08a", [x, 0.36, z]);
    s.add(ball, "#fff4d6", [x, 0.14, z], { scale: [0.42, 0.13, 0.42] });
    s.add(ball, "#e8806c", [x + 0.55, 0.14, z + 0.45], { scale: [0.13, 0.13, 0.13] });
  },
  // 積み木を重ねた棚
  blockShelf(s, { x, z }) {
    const [dx, dz] = [Math.cos(ALONG_WALL), -Math.sin(ALONG_WALL)];
    for (const [side, y, color] of /** @type {const} */ ([
      [-0.38, 0.18, "#8fc3e6"], [0, 0.18, "#f3a6b4"], [0.38, 0.18, "#8fbf66"], [-0.19, 0.54, "#f5cd6b"], [0.19, 0.54, "#c3aee6"],
    ])) {
      s.add(box(0.35, 0.35, 0.4, 0.04), color, [x + dx * side, y, z + dz * side], { rotate: [0, ALONG_WALL, 0] });
    }
    s.add(new THREE.ConeGeometry(0.22, 0.3, 4), "#e8806c", [x, 0.87, z], { rotate: [0, ALONG_WALL + Math.PI / 4, 0] });
  },

  // 切り株の机
  stumpTable(s, { x, z, r }) {
    s.add(rod(r * 0.75, r * 0.9, 0.42, 14), "#a9784e", [x, 0.21, z]);
    s.add(rod(r * 0.76, r * 0.76, 0.04, 14), "#e8c999", [x, 0.43, z]);
    s.add(ring(r * 0.4, 0.012), "#c59a68", [x, 0.452, z]);
    for (const [dx, dz] of [[-0.1, 0.06], [0.14, -0.05]]) {
      s.add(ball, "#c98a4b", [x + dx, 0.53, z + dz], { scale: [0.08, 0.1, 0.08] });
      s.add(ball, "#7a5436", [x + dx, 0.6, z + dz], { scale: [0.09, 0.05, 0.09] });
    }
  },
  // 小枝で編んだ丸い寝床
  nestBed(s, { x, z }) {
    for (const [radius, tube, y, color] of [[0.52, 0.15, 0.14, "#a9784e"], [0.55, 0.09, 0.28, "#c59a68"]]) {
      s.add(ring(radius, tube), color, [x, y, z]);
    }
    s.add(ball, "#c5b0e0", [x, 0.14, z], { scale: [0.46, 0.14, 0.46] });
    s.add(ball, CREAM, [x - 0.14, 0.27, z - 0.2], { scale: [0.24, 0.09, 0.17] });
  },
  // 丸い鏡の付いた引き出し
  dresser(s, { x, z }) {
    const [nx, nz] = [Math.sin(ALONG_WALL), Math.cos(ALONG_WALL)];
    s.add(box(1.1, 0.66, 0.52, 0.08), "#b99ad6", [x, 0.33, z], { rotate: [0, ALONG_WALL, 0] });
    for (const y of [0.22, 0.46]) s.add(ball, "#ffd86b", [x + nx * 0.29, y, z + nz * 0.29], { scale: [0.05, 0.05, 0.05] });
    s.add(ball, "#f3a6b4", [x - nx * 0.08, 1.12, z - nz * 0.08], { scale: [0.33, 0.41, 0.06], rotate: [0, ALONG_WALL, 0] });
    s.add(ball, "#dff2fa", [x - nx * 0.04, 1.12, z - nz * 0.04], { scale: [0.27, 0.35, 0.05], rotate: [0, ALONG_WALL, 0] });
    s.add(ball, "#e58a9c", [x, 1.55, z], { scale: [0.13, 0.07, 0.07], rotate: [0, ALONG_WALL, 0] });
  },

  // 本屋の帳場
  counter(s, { x, z }) {
    s.add(box(0.6, 0.7, 1.05, 0.08), "#9c6f54", [x, 0.35, z]);
    s.add(box(0.68, 0.07, 1.14), WOOD, [x, 0.73, z]);
    /** @type {const} */ ([["#d9675c", 0], ["#5fa8a0", 1], ["#f5cd6b", 2]]).forEach(([color, i]) =>
      s.add(box(0.3 - i * 0.02, 0.07, 0.24), color, [x, 0.8 + i * 0.07, z - 0.26], { rotate: [0, i * 0.25, 0] }));
    s.add(ball, "#ffd86b", [x + 0.05, 0.84, z + 0.3], { scale: [0.1, 0.08, 0.1] });
  },
  // 開いた本を置いた、読むための机
  readingTable(s, { x, z, r }) {
    s.add(rod(r * 0.85, r * 0.85, 0.07, 20), WOOD, [x, 0.46, z]);
    s.add(rod(0.09, 0.2, 0.44, 10), DARK_WOOD, [x, 0.22, z]);
    for (const side of [-1, 1]) s.add(box(0.24, 0.02, 0.32, 0.008), CREAM, [x + side * 0.12, 0.52, z], { rotate: [0, 0, side * 0.16] });
  },
};

export const addFurniture = (s, item) => PIECES[item.kind](s, item);

/** 棚の上に並べる小物。x は棚の中心からの左右。 */
const ON_SHELF = {
  cups(s, y, z) {
    for (const [x, color] of [[-0.55, "#8fc3e6"], [0, "#c3aee6"], [0.55, "#f3a6b4"]]) {
      s.add(rod(0.13, 0.11, 0.26, 10), color, [x, y + 0.18, z]);
    }
  },
  pots(s, y, z) {
    for (const [x, color] of [[-0.55, "#f3a6b4"], [0, "#ffe08a"], [0.55, "#fffaf0"]]) {
      s.add(rod(0.11, 0.08, 0.16, 10), "#d98c6a", [x, y + 0.13, z]);
      s.add(ball, color, [x, y + 0.3, z], { scale: [0.11, 0.09, 0.11] });
    }
  },
  jars(s, y, z) {
    for (const [x, color, tall] of /** @type {const} */ ([[-0.5, "#5f8fc0", 0.34], [-0.1, "#9fd3b0", 0.24], [0.4, "#eaf3fb", 0.3]])) {
      s.add(rod(0.11, 0.11, tall, 10), color, [x, y + 0.05 + tall / 2, z]);
      s.add(rod(0.08, 0.08, 0.06, 10), WOOD, [x, y + 0.08 + tall, z]);
    }
  },
  balls(s, y, z) {
    for (const [x, color, size] of [[-0.55, "#e8806c", 0.15], [-0.1, "#8fc3e6", 0.11], [0.45, "#8fbf66", 0.18]]) {
      s.add(ball, color, [x, y + 0.05 + size, z], { scale: [size, size, size] });
    }
  },
  ribbons(s, y, z) {
    for (const [x, color] of /** @type {const} */ ([[-0.5, "#f3a6b4"], [0, "#ffe08a"], [0.5, "#8fc3e6"]])) {
      for (const side of [-1, 1]) s.add(ball, color, [x + side * 0.1, y + 0.14, z], { scale: [0.11, 0.07, 0.06], rotate: [0, 0, side * 0.4] });
      s.add(ball, CREAM, [x, y + 0.14, z], { scale: [0.05, 0.05, 0.07] });
    }
  },
};

const BOOK_COLORS = ["#d9675c", "#5fa8a0", "#f5cd6b", "#8fa8dc", "#f3a6b4", "#8fbf66", "#c3aee6"];
const BOOKS_WIDTH = 3.2;

/** 本屋の奥の、壁いっぱいの本棚。カメラが奥へ回っても前をふさがない高さにする。 */
function bookWall(s, z) {
  s.add(box(BOOKS_WIDTH, 1.55, 0.06), DARK_WOOD, [0, 0.8, z - 0.12]);
  for (const [row, y] of [0.08, 0.57, 1.06].entries()) {
    s.add(box(BOOKS_WIDTH, 0.06, 0.34), WOOD, [0, y, z]);
    for (let i = 0; i < 18; i++) {
      const tall = 0.3 + ((i * 7 + row * 5) % 4) * 0.035;
      s.add(box(0.11, tall, 0.22, 0.01), BOOK_COLORS[(i + row * 3) % BOOK_COLORS.length], [-1.45 + i * 0.17, y + 0.03 + tall / 2, z]);
    }
  }
  s.add(box(BOOKS_WIDTH + 0.1, 0.08, 0.36), WOOD, [0, 1.58, z]);
}

/** 奥の壁の棚。z は壁ぎわの位置。kind は rooms.js の trinkets。 */
export function addShelfThings(s, kind, { z, width }) {
  if (kind === "books") return bookWall(s, z + 0.1);
  s.add(box(width, 0.1, 0.34), WOOD, [0, 1.25, z]);
  ON_SHELF[kind](s, 1.25, z);
}
