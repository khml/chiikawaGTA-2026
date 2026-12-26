// 小物をすべて壊したままでも、エリアをまたぐ配達を終えられる。
import { breakAll } from "./break-all.mjs";
import errand from "./errand.mjs";

export const checks = {
  files: [],
  suites: [{ name: "broken-errand-forest", file: "broken-errand", hash: "#area=forest" }],
};

export default async function (tools) {
  await breakAll(tools);
  await errand(tools);
}
