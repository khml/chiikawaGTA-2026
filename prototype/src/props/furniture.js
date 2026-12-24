// 部屋に飾る家具の形。独自の意匠。床の物は FLOOR_RADIUS に収め、正面を -Z へ向けて作る。
import * as THREE from "three";
import { FURNITURE, PAINTING_WIDTH } from "../decor.ts";
import { place, Sculpture } from "../style.js";
import { ball, bead, box, CREAM, DARK_WOOD, rod, WOOD } from "./shapes.js";

const FLAT = Math.PI / 2;

const SHAPES = {
  "nook-cushion"(s) {
    s.add(ball, "#e99aae", [0, 0.1, 0], { scale: [0.46, 0.11, 0.46] });
    s.add(ball, "#c9b4e8", [0, 0.27, 0.02], { scale: [0.3, 0.18, 0.24] });
    s.add(ball, "#c9b4e8", [-0.14, 0.36, -0.14], { scale: [0.17, 0.16, 0.15] });
    for (const x of [-0.23, -0.05]) s.add(rod(0, 0.06, 0.1, 4), "#c9b4e8", [x, 0.52, -0.14]);
    for (const x of [-0.19, -0.09]) s.add(box(0.05, 0.012, 0.012), "#4b3426", [x, 0.37, -0.29]);
    s.add(ball, "#a98fd0", [0.26, 0.25, -0.1], { scale: [0.07, 0.07, 0.18], rotate: [0, -0.8, 0] });
  },
  "nook-lantern"(s) {
    s.add(rod(0.2, 0.24, 0.07, 12), "#8d8a84", [0, 0.035, 0]);
    s.add(rod(0.05, 0.05, 0.7, 8), DARK_WOOD, [0, 0.4, 0]);
    s.add(box(0.34, 0.3, 0.34), "#ffe6a3", [0, 0.9, 0]);
    for (const x of [-0.17, 0.17]) for (const z of [-0.17, 0.17]) s.add(box(0.05, 0.32, 0.05), WOOD, [x, 0.9, z]);
    s.add(rod(0, 0.32, 0.18, 4), "#5f9f8f", [0, 1.15, 0], { rotate: [0, Math.PI / 4, 0] });
  },
  "nook-birdhouse"(s) {
    s.add(rod(0.22, 0.26, 0.06, 12), DARK_WOOD, [0, 0.03, 0]);
    s.add(rod(0.04, 0.04, 0.75, 8), WOOD, [0, 0.42, 0]);
    s.add(box(0.42, 0.34, 0.36), CREAM, [0, 0.93, 0]);
    for (const side of [-1, 1]) s.add(box(0.34, 0.05, 0.46), "#e2766a", [side * 0.13, 1.19, 0], { rotate: [0, 0, -side * 0.65] });
    s.add(ball, "#4b3426", [0, 0.95, -0.18], { scale: [0.08, 0.08, 0.02] });
    s.add(ball, "#8fc3e6", [0.14, 0.8, -0.23], { scale: [0.08, 0.07, 0.08] });
  },
  "nook-bottleboat"(s) {
    for (const x of [-0.22, 0.22]) s.add(box(0.08, 0.5, 0.3, 0.02), DARK_WOOD, [x, 0.25, 0]);
    s.add(box(0.62, 0.05, 0.36, 0.01), WOOD, [0, 0.52, 0]);
    // 中の舟が見えるよう、びんは底の半分と輪だけにする
    s.add(rod(0.23, 0.23, 0.07, 16), "#a9e6e2", [0, 0.6, 0]);
    for (const x of [-0.27, 0.27]) s.add(new THREE.TorusGeometry(0.2, 0.025, 6, 18), "#a9e6e2", [x, 0.77, 0], { rotate: [0, FLAT, 0] });
    s.add(rod(0.07, 0.07, 0.14, 10), WOOD, [0.37, 0.77, 0], { rotate: [0, 0, FLAT] });
    s.add(box(0.3, 0.1, 0.16, 0.04), "#d9675c", [-0.02, 0.69, 0]);
    s.add(rod(0.012, 0.012, 0.3, 5), DARK_WOOD, [-0.02, 0.87, 0]);
    s.add(rod(0.001, 0.13, 0.22, 4), CREAM, [0.05, 0.89, 0]);
  },
  "nook-ferris"(s) {
    s.add(box(0.7, 0.08, 0.34, 0.02), DARK_WOOD, [0, 0.04, 0]);
    for (const z of [-0.12, 0.12]) for (const x of [-1, 1]) s.add(box(0.05, 0.66, 0.04, 0.01), "#fff6e4", [x * 0.13, 0.37, z], { rotate: [0, 0, x * 0.38] });
    s.add(new THREE.TorusGeometry(0.33, 0.025, 6, 24), "#f48fb1", [0, 0.68, 0]);
    for (let i = 0; i < 3; i++) s.add(box(0.66, 0.025, 0.025, 0.008), "#fff6e4", [0, 0.68, 0], { rotate: [0, 0, (i * Math.PI) / 3] });
    for (const [i, color] of ["#ffd166", "#8fd19e", "#9fc5f8", "#c3a6e8", "#f6a96b", "#7fd0c8"].entries()) {
      const a = (i / 6) * Math.PI * 2;
      s.add(ball, color, [Math.cos(a) * 0.33, 0.68 + Math.sin(a) * 0.33 - 0.04, -0.06], { scale: [0.08, 0.075, 0.07] });
    }
    s.add(ball, "#e2766a", [0, 0.68, -0.14], { scale: [0.05, 0.05, 0.04] });
  },
  "nook-hayseat"(s) {
    s.add(rod(0.42, 0.46, 0.36, 16), "#e8c872", [0, 0.18, 0]);
    s.add(rod(0.465, 0.47, 0.06, 16), "#a8774e", [0, 0.18, 0]);
    s.add(ball, "#f3a6b4", [0, 0.39, -0.02], { scale: [0.33, 0.08, 0.3] });
    s.add(box(0.66, 0.34, 0.16, 0.07), "#e8c872", [0, 0.56, 0.29]);
    for (const x of [-0.2, 0.2]) s.add(ball, "#fffaf0", [x, 0.64, 0.2], { scale: [0.05, 0.05, 0.02] });
  },
  "nook-stumplamp"(s) {
    s.add(rod(0.34, 0.42, 0.34, 10), WOOD, [0, 0.17, 0]);
    s.add(rod(0.3, 0.3, 0.02, 10), "#e8c99a", [0, 0.35, 0]);
    s.add(rod(0.06, 0.08, 0.26, 8), "#fff3dc", [0, 0.48, 0]);
    s.add(rod(0.03, 0.27, 0.22, 10), "#8fe0d0", [0, 0.72, 0]);
    s.add(rod(0.03, 0.04, 0.14, 6), "#fff3dc", [0.22, 0.42, -0.05]);
    s.add(rod(0.01, 0.11, 0.1, 8), "#f3a6b4", [0.22, 0.54, -0.05]);
  },
  "nook-teatray"(s) {
    s.add(rod(0.06, 0.09, 0.32, 8), DARK_WOOD, [0, 0.16, 0]);
    s.add(rod(0.44, 0.44, 0.06, 16), "#d9675c", [0, 0.35, 0]);
    s.add(ball, "#7fb4cf", [0.1, 0.5, 0.06], { scale: [0.16, 0.13, 0.16] });
    s.add(box(0.2, 0.05, 0.05), "#7fb4cf", [0.29, 0.52, 0.06], { rotate: [0, 0, 0.5] });
    for (const [x, z] of [[-0.2, -0.14], [-0.22, 0.14]]) {
      s.add(rod(0.08, 0.07, 0.13, 10), "#fffaf0", [x, 0.445, z]);
      s.add(rod(0.062, 0.062, 0.02, 10), "#a9c96a", [x, 0.51, z]);
    }
  },
  vase(s) {
    s.add(rod(0.3, 0.3, 0.05, 16), WOOD, [0, 0.3, 0]);
    for (const [x, z] of [[-0.17, -0.12], [0.17, -0.12], [0, 0.19]]) s.add(rod(0.03, 0.03, 0.29, 6), DARK_WOOD, [x, 0.145, z]);
    s.add(ball, "#7fb4cf", [0, 0.49, 0], { scale: [0.17, 0.17, 0.17] });
    s.add(rod(0.09, 0.08, 0.12, 12), "#7fb4cf", [0, 0.67, 0]);
    for (const [x, y, z, color] of /** @type {const} */ ([[-0.14, 0.9, 0.02, "#f3a6b4"], [0.13, 0.95, 0, "#ffd86b"], [0, 0.84, -0.1, "#fffaf0"]])) {
      s.add(rod(0.012, 0.012, 0.28, 5), "#6f9b4c", [x / 2, 0.79, z / 2], { rotate: [0, 0, -x * 1.6] });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        s.add(bead, color, [x + Math.cos(a) * 0.055, y + Math.sin(a) * 0.055, z], { scale: [0.042, 0.042, 0.03] });
      }
      s.add(bead, "#e58a3a", [x, y, z - 0.02], { scale: [0.034, 0.034, 0.03] });
    }
  },
  lamp(s) {
    s.add(rod(0.2, 0.24, 0.07, 16), DARK_WOOD, [0, 0.035, 0]);
    s.add(rod(0.03, 0.03, 1.05, 8), WOOD, [0, 0.58, 0]);
    s.add(rod(0.17, 0.33, 0.36, 18), "#ffd98a", [0, 1.24, 0]);
    s.add(rod(0.345, 0.345, 0.04, 18), "#e99a5c", [0, 1.06, 0]);
    s.add(ball, "#e99a5c", [0, 1.45, 0], { scale: [0.05, 0.05, 0.05] });
  },
  bookshelf(s) {
    s.add(box(0.86, 0.06, 0.34), DARK_WOOD, [0, 1.36, 0]);
    for (const x of [-0.4, 0.4]) s.add(box(0.06, 1.34, 0.34, 0.02), WOOD, [x, 0.68, 0]);
    s.add(box(0.8, 1.3, 0.04, 0.01), DARK_WOOD, [0, 0.68, 0.15]);
    const colors = ["#d9675c", "#5fa8a0", "#f5cd6b", "#8fa8dc", "#f3a6b4", "#8fbf66"];
    for (const [row, y] of [0.06, 0.5, 0.94].entries()) {
      s.add(box(0.78, 0.05, 0.32, 0.01), WOOD, [0, y, 0]);
      for (let i = 0; i < 5; i++) {
        const tall = 0.25 + ((i * 7 + row * 5) % 4) * 0.025;
        s.add(box(0.095, tall, 0.2, 0.01), colors[(i + row * 2) % 6], [-0.29 + i * 0.115, y + 0.025 + tall / 2, 0]);
      }
      s.add(ball, colors[(row + 3) % 6], [0.3, y + 0.095, -0.03], { scale: [0.07, 0.07, 0.07] });
    }
  },
  // くまのぬいぐるみ
  plush(s) {
    const [fur, belly] = ["#d9a873", "#f7e3c2"];
    s.add(ball, fur, [0, 0.4, 0], { scale: [0.38, 0.4, 0.33] });
    s.add(ball, belly, [0, 0.38, -0.12], { scale: [0.26, 0.29, 0.24] });
    s.add(ball, fur, [0, 0.93, -0.02], { scale: [0.33, 0.29, 0.28] });
    s.add(ball, belly, [0, 0.86, -0.24], { scale: [0.13, 0.1, 0.09] });
    s.add(bead, "#4b3426", [0, 0.9, -0.33], { scale: [0.04, 0.03, 0.03] });
    for (const x of [-1, 1]) {
      s.add(ball, fur, [x * 0.25, 1.16, 0], { scale: [0.11, 0.11, 0.07] });
      s.add(ball, belly, [x * 0.25, 1.16, -0.04], { scale: [0.065, 0.065, 0.05] });
      s.add(bead, "#4b3426", [x * 0.13, 0.98, -0.27], { scale: [0.03, 0.04, 0.03] });
      s.add(ball, fur, [x * 0.38, 0.52, -0.1], { scale: [0.11, 0.2, 0.12], rotate: [0.5, 0, x * 0.5] });
      s.add(ball, fur, [x * 0.22, 0.13, -0.32], { scale: [0.14, 0.13, 0.2] });
      s.add(ball, belly, [x * 0.22, 0.14, -0.47], { scale: [0.085, 0.085, 0.05] });
    }
    s.add(box(0.3, 0.12, 0.08, 0.03), "#d9675c", [0, 0.68, -0.27]);
  },
  acorn(s) {
    s.add(rod(0.3, 0.34, 0.08, 16), DARK_WOOD, [0, 0.04, 0]);
    s.add(ball, "#c98a4b", [0, 0.44, 0], { scale: [0.29, 0.36, 0.29] });
    s.add(ball, "#7a5436", [0, 0.68, 0], { scale: [0.33, 0.19, 0.33] });
    s.add(rod(0.03, 0.045, 0.16, 6), DARK_WOOD, [0, 0.9, 0], { rotate: [0, 0, 0.25] });
    s.add(ball, "#8fbf66", [0.13, 0.95, 0], { scale: [0.13, 0.03, 0.07], rotate: [0, 0, 0.35] });
  },
  // 水草と小さな魚の入った水槽
  fishtank(s) {
    s.add(box(0.74, 0.5, 0.46), DARK_WOOD, [0, 0.25, 0]);
    s.add(box(0.7, 0.44, 0.42, 0.04), "#a9e6e2", [0, 0.74, 0]);
    s.add(box(0.74, 0.05, 0.46, 0.01), WOOD, [0, 0.99, 0]);
    for (const [x, h] of [[-0.24, 0.26], [-0.17, 0.18], [0.25, 0.22]]) s.add(rod(0.012, 0.02, h, 5), "#5fae6c", [x, 0.54 + h / 2, -0.22]);
    for (const [x, y, color] of /** @type {const} */ ([[-0.05, 0.8, "#f0903c"], [0.16, 0.66, "#f59fb4"]])) {
      s.add(ball, color, [x, y, -0.22], { scale: [0.08, 0.055, 0.03] });
      s.add(rod(0.001, 0.05, 0.08, 4), color, [x + 0.1, y, -0.22], { rotate: [0, 0, FLAT] });
      s.add(bead, "#4b3426", [x - 0.04, y + 0.01, -0.25], { scale: [0.014, 0.014, 0.01] });
    }
  },
  // 台にのせた虫かご。中は空にする
  bugcage(s) {
    s.add(rod(0.3, 0.3, 0.05, 16), WOOD, [0, 0.36, 0]);
    for (const [x, z] of [[-0.17, -0.12], [0.17, -0.12], [0, 0.19]]) s.add(rod(0.03, 0.03, 0.35, 6), DARK_WOOD, [x, 0.175, z]);
    s.add(rod(0.27, 0.27, 0.07, 16), "#8fbf66", [0, 0.42, 0]);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      s.add(rod(0.012, 0.012, 0.42, 4), "#f2c14e", [Math.cos(a) * 0.23, 0.66, Math.sin(a) * 0.23]);
    }
    s.add(rod(0.1, 0.27, 0.14, 16), "#8fbf66", [0, 0.93, 0]);
    s.add(ball, DARK_WOOD, [0, 1.02, 0], { scale: [0.045, 0.045, 0.045] });
    s.add(ball, "#73bb74", [0.03, 0.49, 0], { scale: [0.14, 0.035, 0.08] });
  },
  // 貝がらを並べた2段の棚
  shellshelf(s) {
    for (const x of [-0.34, 0.34]) s.add(box(0.06, 1, 0.3, 0.02), WOOD, [x, 0.5, 0]);
    for (const y of [0.08, 0.52, 0.96]) s.add(box(0.74, 0.05, 0.32, 0.01), DARK_WOOD, [0, y, 0]);
    for (const [i, color] of ["#f8b7c4", "#8fd0e8", "#f4a261", "#c3aee6", "#6fc6b8", "#ffe3bd"].entries()) {
      const [x, y] = [-0.2 + (i % 3) * 0.2, i < 3 ? 0.65 : 0.21];
      s.add(ball, color, [x, y, -0.08], { scale: [0.085, 0.1, 0.05] });
      s.add(bead, CREAM, [x, y - 0.08, -0.1], { scale: [0.045, 0.03, 0.03] });
    }
  },
  // 星の形の灯りをのせた台
  starlamp(s) {
    s.add(rod(0.26, 0.3, 0.08, 16), DARK_WOOD, [0, 0.04, 0]);
    s.add(rod(0.04, 0.05, 0.7, 8), WOOD, [0, 0.43, 0]);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      s.add(rod(0, 0.1, 0.26, 4), "#ffe27a", [-Math.sin(a) * 0.19, 0.95 + Math.cos(a) * 0.19, 0], { rotate: [0, 0, a] });
    }
    s.add(ball, "#fff4b8", [0, 0.95, 0], { scale: [0.14, 0.14, 0.09] });
  },
  miniwheel(s) {
    s.add(box(0.7, 0.1, 0.36, 0.02), DARK_WOOD, [0, 0.05, 0]);
    s.add(box(0.56, 0.03, 0.24, 0.01), "#9fd8e6", [0, 0.11, 0]);
    for (const z of [-0.14, 0.14]) s.add(box(0.07, 0.56, 0.05, 0.01), WOOD, [0, 0.36, z]);
    s.add(new THREE.TorusGeometry(0.34, 0.035, 6, 18), DARK_WOOD, [0, 0.6, 0]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      s.add(box(0.14, 0.04, 0.2, 0.01), WOOD, [Math.cos(a) * 0.34, 0.6 + Math.sin(a) * 0.34, 0], { rotate: [0, 0, a] });
    }
    for (let i = 0; i < 2; i++) s.add(box(0.66, 0.045, 0.05, 0.01), WOOD, [0, 0.6, 0], { rotate: [0, 0, (i * Math.PI) / 2] });
    s.add(rod(0.05, 0.05, 0.34, 8), DARK_WOOD, [0, 0.6, 0], { rotate: [FLAT, 0, 0] });
  },
  blockTower(s) {
    for (const [x, y, color, turn] of /** @type {const} */ ([
      [-0.18, 0.16, "#8fc3e6", 0.1], [0.18, 0.16, "#f3a6b4", -0.15], [0, 0.48, "#f5cd6b", 0.3], [0, 0.8, "#8fbf66", -0.2],
    ])) s.add(box(0.32, 0.32, 0.32, 0.04), color, [x, y, 0], { rotate: [0, turn, 0] });
    s.add(rod(0, 0.2, 0.26, 4), "#e8806c", [0, 1.09, 0]);
  },
  toyTrain(s) {
    s.add(box(0.95, 0.06, 0.34, 0.02), DARK_WOOD, [0, 0.1, 0]);
    s.add(box(0.42, 0.22, 0.26, 0.05), "#e8806c", [-0.12, 0.28, 0]);
    s.add(box(0.28, 0.4, 0.3, 0.05), "#5fa8a0", [0.25, 0.37, 0]);
    s.add(box(0.36, 0.07, 0.36, 0.02), "#f5cd6b", [0.25, 0.6, 0]);
    s.add(rod(0.08, 0.05, 0.2, 10), "#f5cd6b", [-0.24, 0.48, 0]);
    for (const x of [-0.3, -0.02, 0.28]) {
      for (const z of [-0.17, 0.17]) s.add(rod(0.09, 0.09, 0.06, 12), "#4b3426", [x, 0.09, z], { rotate: [FLAT, 0, 0] });
    }
  },
  rockingBird(s) {
    for (const x of [-0.22, 0.22]) s.add(new THREE.TorusGeometry(0.42, 0.04, 6, 16, Math.PI * 0.7), WOOD, [x, 0.46, 0], { rotate: [0, FLAT, -Math.PI * 0.85] });
    s.add(box(0.5, 0.06, 0.3, 0.02), WOOD, [0, 0.12, 0]);
    s.add(ball, "#8fc3e6", [0, 0.46, 0.04], { scale: [0.27, 0.26, 0.34] });
    s.add(ball, "#8fc3e6", [0, 0.82, -0.18], { scale: [0.2, 0.2, 0.2] });
    s.add(rod(0, 0.07, 0.16, 8), "#f2a65a", [0, 0.8, -0.42], { rotate: [-FLAT, 0, 0] });
    for (const x of [-1, 1]) {
      s.add(bead, "#4b3426", [x * 0.1, 0.88, -0.35], { scale: [0.035, 0.045, 0.03] });
      s.add(ball, "#5f8fc0", [x * 0.27, 0.48, 0.08], { scale: [0.06, 0.14, 0.2] });
    }
    s.add(ball, "#f5cd6b", [0, 1.04, -0.18], { scale: [0.04, 0.1, 0.04] });
  },
  // 町の住人の話のお礼
  soupPot(s) {
    s.add(rod(0.3, 0.34, 0.08, 16), DARK_WOOD, [0, 0.04, 0]);
    s.add(rod(0.3, 0.27, 0.55, 18), "#c9d2d8", [0, 0.36, 0]);
    s.add(rod(0.32, 0.32, 0.05, 18), "#9aa6b0", [0, 0.66, 0]);
    s.add(ball, DARK_WOOD, [0, 0.72, 0], { scale: [0.06, 0.05, 0.06] });
    for (const x of [-1, 1]) s.add(box(0.1, 0.05, 0.08, 0.02), "#9aa6b0", [x * 0.33, 0.52, 0]);
  },
  foodMap(s) {
    s.add(box(PAINTING_WIDTH, 0.7, 0.05, 0.02), WOOD);
    s.add(box(PAINTING_WIDTH - 0.14, 0.56, 0.05, 0.01), "#fbf0cf", [0, 0, -0.012]);
    for (const [x, y, color] of [[-0.22, 0.12, "#f3a6b4"], [0.2, 0.15, "#f5cd6b"], [-0.18, -0.14, "#8fbf66"], [0.24, -0.1, "#8fc3e6"]]) {
      s.add(ball, color, [x, y, -0.04], { scale: [0.055, 0.055, 0.02] });
    }
    s.add(box(0.2, 0.07, 0.02, 0.03), "#a8774e", [0.02, -0.01, -0.04], { rotate: [0, 0, 0.3] });
  },
  nameBook(s) {
    s.add(rod(0.24, 0.3, 0.07, 16), DARK_WOOD, [0, 0.035, 0]);
    s.add(rod(0.05, 0.05, 0.62, 8), WOOD, [0, 0.37, 0]);
    s.add(box(0.56, 0.05, 0.4, 0.02), WOOD, [0, 0.7, 0], { rotate: [-0.4, 0, 0] });
    for (const x of [-0.12, 0.12]) s.add(box(0.23, 0.05, 0.34, 0.02), "#fffaf0", [x, 0.76, -0.01], { rotate: [-0.4, 0, x * 0.5] });
    s.add(box(0.04, 0.02, 0.36, 0.008), "#d9675c", [0, 0.775, -0.02], { rotate: [-0.4, 0, 0] });
  },
  oldCompass(s) {
    s.add(rod(0.24, 0.3, 0.07, 16), DARK_WOOD, [0, 0.035, 0]);
    s.add(rod(0.06, 0.06, 0.55, 8), WOOD, [0, 0.33, 0]);
    s.add(rod(0.28, 0.28, 0.09, 20), "#c9a35b", [0, 0.66, 0]);
    s.add(rod(0.23, 0.23, 0.02, 20), CREAM, [0, 0.715, 0]);
    s.add(box(0.05, 0.02, 0.18, 0.008), "#d9675c", [0, 0.73, -0.08]);
    s.add(box(0.05, 0.02, 0.18, 0.008), "#4f86c6", [0, 0.73, 0.08]);
  },
  marutaSign(s) {
    s.add(box(PAINTING_WIDTH, 0.46, 0.05, 0.02), DARK_WOOD);
    s.add(box(PAINTING_WIDTH - 0.1, 0.36, 0.05, 0.01), "#fbf0cf", [0, 0, -0.012]);
    // 丸太と、湯気の立つおわん
    s.add(rod(0.06, 0.06, 0.34, 10), "#a8774e", [0.12, -0.08, -0.04], { rotate: [0, 0, FLAT] });
    s.add(ball, "#d9675c", [-0.16, -0.05, -0.04], { scale: [0.11, 0.08, 0.03] });
    for (const x of [-0.2, -0.12]) s.add(ball, "#c58f5e", [x, 0.08, -0.04], { scale: [0.018, 0.05, 0.015] });
    for (const x of [-0.3, 0.3]) s.add(rod(0.008, 0.008, 0.2, 4), DARK_WOOD, [x, 0.3, 0]);
  },
  // 丘と太陽の絵
  painting(s) {
    s.add(box(PAINTING_WIDTH, 0.7, 0.05, 0.02), WOOD);
    s.add(box(PAINTING_WIDTH - 0.14, 0.56, 0.05, 0.01), "#cfe8f3", [0, 0, -0.012]);
    s.add(rod(0.08, 0.08, 0.02, 16), "#f2a65a", [0.2, 0.13, -0.04], { rotate: [FLAT, 0, 0] });
    for (const [x, w, color] of /** @type {const} */ ([[-0.16, 0.42, "#8fbf66"], [0.17, 0.4, "#6f9b4c"]])) {
      s.add(box(w, 0.2, 0.02, 0.09), color, [x, -0.17, -0.036 - (x > 0 ? 0.004 : 0)]);
    }
  },
  "season-blossom"(s) {
    s.add(rod(0.22, 0.17, 0.3, 12), "#7fb4cf", [0, 0.15, 0]);
    s.add(rod(0.03, 0.04, 0.6, 6), DARK_WOOD, [0, 0.56, 0]);
    for (let i = 0; i < 14; i++) {
      const [a, y] = [i * 2.39996, 0.72 + (i / 14) * 0.45];
      const r = 0.3 - Math.abs(y - 0.9) * 0.45;
      s.add(ball, i % 3 ? "#ffc2d6" : "#fff0f5", [Math.cos(a) * r, y, Math.sin(a) * r], { scale: [0.12, 0.1, 0.12] });
    }
  },
  // 壁に掛けるので、原点を真ん中にする
  "season-chime"(s) {
    s.add(box(0.46, 0.06, 0.08, 0.02), WOOD, [0, 0.34, 0]);
    s.add(rod(0.008, 0.008, 0.16, 4), DARK_WOOD, [0, 0.24, -0.06]);
    s.add(ball, "#a9ddf0", [0, 0.04, -0.06], { scale: [0.17, 0.16, 0.12] });
    s.add(bead, "#f7a8c4", [-0.06, 0.06, -0.18], { scale: [0.04, 0.04, 0.02] });
    s.add(rod(0.006, 0.006, 0.2, 4), DARK_WOOD, [0, -0.2, -0.06]);
    s.add(box(0.13, 0.28, 0.015, 0.005), CREAM, [0, -0.42, -0.06]);
  },
  "season-basket"(s) {
    s.add(rod(0.36, 0.27, 0.34, 14), WOOD, [0, 0.17, 0]);
    s.add(new THREE.TorusGeometry(0.33, 0.025, 6, 20, Math.PI), DARK_WOOD, [0, 0.34, 0]);
    for (const [x, z, color] of /** @type {const} */ ([[-0.17, -0.08, "#9a5b34"], [0.04, -0.17, "#d9a066"], [0.19, 0.04, "#8a5fb5"], [-0.07, 0.15, "#b8496a"], [0.01, 0, "#f5c95a"]])) {
      s.add(ball, color, [x, 0.4, z], { scale: [0.13, 0.12, 0.13] });
    }
  },
  "season-lantern"(s) {
    s.add(rod(0.22, 0.27, 0.07, 16), DARK_WOOD, [0, 0.035, 0]);
    s.add(rod(0.03, 0.03, 0.5, 8), DARK_WOOD, [0, 0.32, 0]);
    s.add(box(0.44, 0.05, 0.44, 0.02), DARK_WOOD, [0, 0.58, 0]);
    s.add(box(0.36, 0.4, 0.36, 0.05), "#ffe29a", [0, 0.8, 0]);
    s.add(rod(0.03, 0.36, 0.18, 4), "#5c6fb0", [0, 1.09, 0], { rotate: [0, Math.PI / 4, 0] });
  },
};

/** 敷物は重ねた丸で描く。[半径, 色, 高さ] の並び。 */
const RUGS = {
  rug: [[1.9, "#7fa6cf", 0.02], [1.65, "#fffaf0", 0.024], [1.4, "#f3b6c0", 0.028], [0.75, "#fffaf0", 0.032], [0.5, "#ffd98a", 0.036]],
  picnicRug: [[1.9, "#d9675c", 0.02], [1.55, "#fffaf0", 0.024], [1.2, "#d9675c", 0.028], [0.85, "#fffaf0", 0.032], [0.5, "#d9675c", 0.036]],
};

function rug(rings) {
  const group = new THREE.Group();
  for (const [radius, color, y] of rings) {
    const ring = new THREE.Mesh(new THREE.CircleGeometry(radius, 40).rotateX(-FLAT), new THREE.MeshBasicMaterial({ color }));
    ring.position.y = y;
    group.add(ring);
  }
  return group;
}

export const PAINTING_HEIGHT = 1.95;

/** 床と壁の家具の形を、parent に作る。 */
export function buildPiece(id, parent) {
  const s = new Sculpture();
  SHAPES[id](s);
  place(s.geometry(), parent);
}

/** 家具を1つずつ作っておく。place(id, spot) で場所へ置き、spot が無ければしまう。 */
export function createFurniture(parent) {
  const pieces = new Map(FURNITURE.filter(({ kind }) => kind === "furniture").map(({ id }) => {
    const holder = new THREE.Group();
    if (RUGS[id]) holder.add(rug(RUGS[id]));
    else buildPiece(id, holder);
    holder.name = `decor-${id}`;
    holder.visible = false;
    parent.add(holder);
    return [id, holder];
  }));
  return {
    pieces,
    place(id, spot) {
      const piece = pieces.get(id);
      piece.visible = Boolean(spot);
      if (!spot) return;
      piece.position.set(spot.x, spot.fits === "wall" ? PAINTING_HEIGHT : 0, spot.z);
      // 正面の -Z を部屋の中心へ向ける
      piece.rotation.y = spot.fits === "rug" ? 0 : spot.angle;
    },
  };
}
