// 小物をすべて壊したままでも、依頼を最後まで終えられる。
import { breakAll } from "./break-all.mjs";
import play from "./play.mjs";
import { paths } from "./paths.mjs";

export const checks = {
  files: [paths.destruction, paths.tuning, paths.bodies],
  suites: ["meadow", "beach", "festival", "forest", "field"].map((id) => ({ name: `broken-play-${id}`, file: "broken-play", hash: `#area=${id}` })),
};

export default async function (tools) {
  await breakAll(tools);
  await play(tools);
}
