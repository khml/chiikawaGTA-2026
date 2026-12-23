// ボス戦を、見失い、時間切れになり、車が壊れたあとでも、操作だけで終えられるか。
import { play } from "./boss.mjs";

export default (tools) => play(tools, { again: true });
