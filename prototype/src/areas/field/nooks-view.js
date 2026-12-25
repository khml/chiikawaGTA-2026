// 草むしりの野原の隠れた場所の飾り。見つける子が立つ中心は空ける。背の高い草に埋もれない高さにする。独自の意匠。
import { around, ball, block, cone, pole } from "../../props/nook-kit.js";
import { DARK_WOOD, WOOD } from "../../props/shapes.js";

export const NOOK_DECOR = {
  "field-acorns"(s) {
    pole(s, "#b9845a", 0.42, 0.28, [0, 0.14, -1]);
    pole(s, "#e8c99a", 0.36, 0.02, [0, 0.29, -1]);
    const acorn = (x, y, z, size) => {
      ball(s, "#c98a4b", [size, size * 1.25, size], [x, y + size * 1.25, z]);
      ball(s, "#7a5436", [size * 1.15, size * 0.65, size * 1.15], [x, y + size * 2.1, z]);
      for (const side of [-0.35, 0.35]) ball(s, "#4b3426", [0.022, 0.028, 0.02], [x + side * size, y + size * 1.35, z + size * 0.97]);
    };
    acorn(0, 0.3, -1, 0.2);
    for (const [x, z] of [[-0.85, -0.45], [0.85, -0.45], [-1, 0.35], [1, 0.35]]) acorn(x, 0, z, 0.15);
  },
  "field-milk"(s) {
    for (const [x, z] of [[-0.45, -0.95], [0, -1.05], [0.45, -0.95]]) {
      pole(s, "#cfd8de", 0.18, 0.45, [x, 0.23, z]);
      cone(s, "#cfd8de", 0.18, 0.2, [x, 0.55, z]);
      pole(s, "#9aa6b0", 0.09, 0.12, [x, 0.64, z]);
      pole(s, "#8fc3e6", 0.19, 0.07, [x, 0.25, z]);
    }
    block(s, "#e8c872", [0.75, 0.42, 0.5], [-1, 0.21, -0.2], [0, 0.5, 0]);
    for (const x of [-1.18, -0.82]) block(s, DARK_WOOD, [0.05, 0.44, 0.52], [x, 0.215, -0.2 - (x + 1) * 0.55], [0, 0.5, 0]);
    pole(s, WOOD, 0.22, 0.28, [1, 0.14, -0.3]);
    pole(s, "#fffaf0", 0.19, 0.02, [1, 0.29, -0.3]);
  },
  "field-crown"(s) {
    for (const [x, z, height] of [[0, -0.95, 0.42], [-0.95, -0.25, 0.26]]) {
      pole(s, "#b9845a", 0.34, height, [x, height / 2, z]);
      pole(s, "#e8c99a", 0.28, 0.02, [x, height + 0.01, z]);
    }
    around(10, 0.22, (x, z, i) => ball(s, ["#f59aae", "#ffffff", "#ffd65c", "#b7a1e0", "#8fbf66"][i % 5], [0.08, 0.07, 0.08], [x, 0.49, -0.95 + z]));
    pole(s, "#c99a68", 0.24, 0.26, [0.95, 0.13, -0.35]);
    for (const [x, z, color] of /** @type {const} */ ([[0.88, -0.35, "#f59aae"], [1.05, -0.28, "#ffffff"], [0.98, -0.46, "#ffd65c"]])) {
      ball(s, color, [0.1, 0.08, 0.1], [x, 0.33, z]);
    }
  },
  "field-straw"(s) {
    pole(s, "#e8c872", 0.5, 0.55, [0, 0.28, -1.05]);
    cone(s, "#c9a24e", 0.72, 0.6, [0, 0.85, -1.05]);
    ball(s, "#7a5436", [0.2, 0.26, 0.06], [0, 0.22, -0.57]);
    ball(s, "#fffaf0", [0.06, 0.06, 0.06], [0, 1.18, -1.05]);
    for (const [x, z] of [[-0.95, -0.4], [0.95, -0.4]]) {
      ball(s, "#e8c872", [0.34, 0.16, 0.3], [x, 0.12, z]);
      ball(s, "#fff4b8", [0.12, 0.1, 0.12], [x, 0.28, z]);
    }
  },
};
