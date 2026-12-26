// このエリアの遊びを、開始から報酬まで確かめる。PCとスマートフォンの画面で実行される。
import { areaChecks } from "../../../e2e/areas.mjs";

export const checks = areaChecks("_template");

// 使える道具は e2e/browser.mjs を参照。座標は世界の座標なので、game.area から読む。
export default async function ({ adv, ev, go, ok, shot }) {
  await ok("このエリアから始まる", "game.area.id==='_template'");
  await ev("game.traffic.cars.length=0");
  const { start, goal } = await ev("({start:game.area.missions[0].start,goal:game.area.missions[0].stages[0].targets[0]})");
  await go(start.x, start.z);
  await adv(0.1);
  await ok("黄色い光に入ると始まる", "game.board.active");
  await shot("1start");
  await go(goal.x, goal.z);
  await adv(0.1);
  await ok("目的地に着くと報酬がもらえる", "game.board.money>=100&&!game.board.active");
}
