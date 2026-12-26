// ボス戦を、見失い、時間切れになり、車が壊れたあとでも、操作だけで終えられるか。
import { play } from "./boss.mjs";
import { paths } from "./paths.mjs";

export const checks = {
  files: [paths.errands, paths.traffic, paths.hunt, paths.boss],
  suites: [{ name: "boss-again", hash: "#area=field" }],
};

export default (tools) => play(tools, { again: true });
