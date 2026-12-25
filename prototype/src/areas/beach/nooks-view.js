// 海辺の隠れた場所の飾り。見つける子が立つ中心は空ける。独自の意匠。
import { around, ball, block, cone, pole } from "../../props/nook-kit.js";
import { DARK_WOOD, WOOD } from "../../props/shapes.js";

export const NOOK_DECOR = {
  "beach-shells"(s) {
    block(s, WOOD, [1.3, 0.08, 0.45], [0, 0.34, -0.9]);
    for (const x of [-0.55, 0.55]) block(s, DARK_WOOD, [0.1, 0.32, 0.35], [x, 0.16, -0.9]);
    ["#f8b7c4", "#8fd0e8", "#f4a261", "#c3aee6", "#ffe3bd"].forEach((color, i) => {
      const x = -0.48 + i * 0.24;
      ball(s, color, [0.1, 0.07, 0.1], [x, 0.44, -0.9]);
      cone(s, "#fffaf0", 0.04, 0.09, [x, 0.53, -0.9]);
    });
    for (const x of [-1.05, 1.05]) {
      pole(s, "#fffaf0", 0.03, 0.9, [x, 0.45, -0.7]);
      block(s, x < 0 ? "#f28b82" : "#62b8d8", [0.3, 0.18, 0.02], [x + 0.16, 0.8, -0.7]);
    }
  },
  "beach-hammock"(s) {
    for (const x of [-1.05, 1.05]) {
      pole(s, WOOD, 0.08, 1.1, [x, 0.55, -0.8]);
      ball(s, "#8cc870", [0.34, 0.18, 0.34], [x, 1.18, -0.8]);
    }
    for (let i = -3; i <= 3; i++) {
      const y = 0.38 + (i * i) * 0.035;
      block(s, i % 2 ? "#ffffff" : "#8fc3e6", [0.27, 0.05, 0.55], [i * 0.25, y, -0.8], [0, 0, i * 0.085]);
    }
    ball(s, "#f3a6b4", [0.2, 0.09, 0.2], [-0.45, 0.52, -0.8]);
  },
  "beach-letter"(s) {
    pole(s, "#b9966e", 0.17, 1.8, [0, 0.17, -0.9], [0, 0, Math.PI / 2]);
    pole(s, "#a8845e", 0.07, 0.6, [0.6, 0.38, -0.9], [0, 0, -0.6]);
    for (const [x, color] of /** @type {const} */ ([[-0.55, "#a9e6e2"], [-0.2, "#cdeee0"], [0.15, "#bfe0f5"]])) {
      pole(s, color, 0.1, 0.25, [x, 0.46, -0.9]);
      pole(s, color, 0.04, 0.12, [x, 0.64, -0.9]);
      pole(s, WOOD, 0.045, 0.05, [x, 0.72, -0.9]);
      block(s, "#fffaf0", [0.08, 0.14, 0.02], [x, 0.46, -0.795]);
    }
    block(s, "#fffaf0", [0.4, 0.02, 0.28], [0.9, 0.03, 0.1], [0, 0.4, 0]);
    ball(s, "#f08a9a", [0.05, 0.02, 0.05], [0.9, 0.05, 0.1]);
  },
  "beach-crab"(s) {
    for (const [x, z, r] of [[-0.7, -0.8, 0.55], [0.35, -1.05, 0.45]]) {
      ball(s, "#ecd29a", [r, r * 0.6, r], [x, 0.05, z]);
      ball(s, DARK_WOOD, [r * 0.25, r * 0.28, 0.06], [x, r * 0.22, z + r * 0.9]);
    }
    for (const [x, z] of [[1, -0.1], [-1.05, 0.15]]) {
      ball(s, "#f06c55", [0.18, 0.11, 0.14], [x, 0.14, z]);
      for (const side of [-1, 1]) {
        ball(s, "#f06c55", [0.08, 0.07, 0.07], [x + side * 0.22, 0.2, z + 0.06]);
        ball(s, "#4b3426", [0.025, 0.035, 0.02], [x + side * 0.06, 0.27, z + 0.1]);
      }
    }
    pole(s, WOOD, 0.02, 0.6, [-0.7, 0.55, -0.8]);
    block(s, "#f5cd6b", [0.24, 0.15, 0.02], [-0.56, 0.76, -0.8]);
    around(5, 1.25, (x, z, i) => ball(s, i % 2 ? "#fffaf0" : "#f8b7c4", [0.07, 0.04, 0.06], [x, 0.04, z]));
  },
};
