// 小物をすべて壊したままでも、エリアをまたぐ配達を終えられる。
import { breakAll } from "./break-all.mjs";
import errand from "./errand.mjs";

export default async function (tools) {
  await breakAll(tools);
  await errand(tools);
}
