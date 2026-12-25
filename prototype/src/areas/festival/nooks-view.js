// お祭り広場の隠れた場所の飾り。見つける子が立つ中心は空ける。独自の意匠。
import { around, ball, block, cone, pole } from "../../props/nook-kit.js";
import { DARK_WOOD, WOOD } from "../../props/shapes.js";

export const NOOK_DECOR = {
  "festival-costume"(s) {
    block(s, "#b9845a", [0.95, 0.45, 0.55], [0, 0.23, -0.9]);
    block(s, "#a8673a", [0.95, 0.1, 0.55], [0, 0.66, -1.2], [-1.1, 0, 0]);
    for (const x of [-0.3, 0.3]) block(s, "#f2c14e", [0.08, 0.47, 0.57], [x, 0.23, -0.9]);
    for (const [x, color] of /** @type {const} */ ([[-0.25, "#f48fb1"], [0.2, "#8fd19e"]])) {
      cone(s, color, 0.17, 0.4, [x, 0.66, -0.88]);
      ball(s, "#fff6e4", [0.06, 0.06, 0.06], [x, 0.89, -0.88]);
    }
    pole(s, "#4b3426", 0.3, 0.04, [0.95, 0.03, -0.3]);
    pole(s, "#5c4a7a", 0.18, 0.3, [0.95, 0.2, -0.3]);
    pole(s, "#ffd166", 0.185, 0.07, [0.95, 0.12, -0.3]);
    pole(s, WOOD, 0.025, 0.9, [-0.95, 0.45, -0.45], [0, 0, 0.25]);
    ball(s, "#ffd166", [0.16, 0.16, 0.06], [-1.07, 0.95, -0.45]);
  },
  "festival-lanterns"(s) {
    for (const x of [-1, 1]) pole(s, DARK_WOOD, 0.05, 1.2, [x, 0.6, -0.9]);
    block(s, DARK_WOOD, [2.1, 0.05, 0.05], [0, 1.18, -0.9]);
    ["#ef6a5b", "#ffd166", "#ef6a5b", "#ffd166"].forEach((color, i) => {
      const x = -0.66 + i * 0.44;
      ball(s, color, [0.16, 0.2, 0.16], [x, 0.9, -0.9]);
      for (const y of [0.69, 1.11]) pole(s, "#4b3426", 0.09, 0.05, [x, y, -0.9]);
    });
    pole(s, "#8fc3e6", 0.4, 0.06, [-0.85, 0.04, 0]);
    ball(s, "#ffe29a", [0.18, 0.2, 0.18], [-0.85, 0.27, 0]);
    pole(s, "#4b3426", 0.1, 0.05, [-0.85, 0.48, 0]);
  },
  "festival-balloons"(s) {
    pole(s, WOOD, 0.34, 0.36, [0, 0.18, -0.95]);
    pole(s, DARK_WOOD, 0.36, 0.06, [0, 0.37, -0.95]);
    [["#f48fb1", -0.45, 1.25], ["#8fc3e6", 0, 1.55], ["#ffd166", 0.45, 1.2], ["#c3a6e8", 0.2, 0.95]].forEach(([color, x, y]) => {
      const [bx, by] = /** @type {[number, number]} */ ([x, y]);
      block(s, "#fffaf0", [0.012, Math.hypot(bx, by - 0.4), 0.012], [bx / 2, (by + 0.4) / 2, -0.95], [0, 0, -Math.atan2(bx, by - 0.4)]);
      ball(s, /** @type {string} */ (color), [0.2, 0.25, 0.2], [bx, by, -0.95]);
    });
    ball(s, "#8fd19e", [0.2, 0.24, 0.2], [1, 0.24, 0]);
    block(s, "#fffaf0", [0.4, 0.012, 0.012], [0.75, 0.02, 0.1], [0, 0.4, 0]);
  },
  "festival-snack"(s) {
    pole(s, WOOD, 0.45, 0.07, [0, 0.4, -0.95]);
    pole(s, DARK_WOOD, 0.08, 0.4, [0, 0.2, -0.95]);
    for (const x of [-0.85, 0.85]) {
      pole(s, "#ef6a5b", 0.22, 0.26, [x, 0.13, -0.75]);
      pole(s, "#fff6e4", 0.23, 0.05, [x, 0.28, -0.75]);
    }
    for (const x of [-0.18, 0.18]) {
      pole(s, "#fffaf0", 0.11, 0.18, [x, 0.53, -0.95]);
      ball(s, x < 0 ? "#f8b7c4" : "#a9ddf0", [0.13, 0.12, 0.13], [x, 0.67, -0.95]);
    }
    pole(s, "#fffaf0", 0.025, 0.9, [0, 0.85, -1.25]);
    cone(s, "#f48fb1", 0.6, 0.3, [0, 1.4, -1.15]);
    around(6, 1.2, (x, z, i) => block(s, ["#ffd166", "#8fd19e", "#9fc5f8"][i % 3], [0.08, 0.01, 0.08], [x, 0.03, z], [0, i, 0]));
  },
};
