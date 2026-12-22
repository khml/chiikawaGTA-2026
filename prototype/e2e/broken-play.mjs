// 小物をすべて壊したままでも、依頼を最後まで終えられる。
import { breakAll } from "./break-all.mjs";
import play from "./play.mjs";

export default async function (tools) {
  await breakAll(tools);
  await play(tools);
}
