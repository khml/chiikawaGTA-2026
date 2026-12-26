// エリアをまたぐ配達を、車のキー（PC）かタッチ（スマートフォン）の操作だけで、開始から報酬まで行う。
import { createPilot, watchDamage } from "./pilot.mjs";
import { paths } from "./paths.mjs";
import { PHONES } from "./screens.mjs";
import { townAreas } from "./areas.mjs";

export const checks = {
  files: [paths.pilot, paths.errands, paths.missions],
  long: true,
  suites: townAreas.filter(({ errand }) => errand)
    .flatMap(({ id }) => [undefined, PHONES[0], PHONES[2]].map((phone) => ({
      name: ["errand", id, phone?.join("x")].filter(Boolean).join("-"), file: "errand", phone, hash: `#area=${id}`,
    }))),
};

/** takeCar を渡すと、依頼を受けたあと、車へ向かう前に呼ぶ。 */
export default async function (tools) {
  const { adv, check, ev, ok, press, shot, takeCar } = tools;
  const pilot = createPilot(tools);
  const judgeDamage = await watchDamage({ check, ev });
  // 町の車は、待たされる時間が毎回変わるので走らせない
  const clearTraffic = () => ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  if (!takeCar) await clearTraffic();
  // 配達の順番が来たところから始める
  // 住人から受ける配達はその住人の2番目に、そうでない配達はエリアの順番の最後にある
  await ev(`(()=>{const b=game.board,m=game.area.missions.at(-1);
    if(m.from)b.offers.get(m.from).turn=b.offers.get(m.from).list.indexOf(m);else b.index=b.missions.length-1;b.wait()})()`);
  const { title, start, target } = await ev("(({title,start,stages})=>({title,start,target:stages[0].targets[0]}))(game.area.missions.at(-1))");
  const from = await ev("game.area.id");
  const money = await ev("game.board.money");
  const reward = await ev("game.area.missions.at(-1).reward");

  const from_ = await ev("game.area.missions.at(-1).from");
  if (from_) {
    // 住人から受ける配達は、歩いて話しかけてから車に乗る
    await pilot.go(start, { until: "!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('依頼をきく')" });
    await pilot.use();
    await adv(0.3);
    // 料理番だけは、話しかけたあとに出前を選ぶと始まる
    if (from_ === "cook") await press("#ramen-items button");
  }

  if (takeCar) {
    await takeCar();
    await clearTraffic();
  }

  // 停めてある車は、このエリアのものを使う
  const car = await ev(`(()=>{const c=game.area.center;return game.cars.map((v,i)=>({i,x:v.state.x,z:v.state.z,h:v.state.heading}))
    .sort((a,b)=>Math.hypot(a.x-c.x,a.z-c.z)-Math.hypot(b.x-c.x,b.z-c.z))[0]})()`);
  await pilot.go({ x: car.x + Math.cos(car.h) * 1.5, z: car.z - Math.sin(car.h) * 1.5 },
    { until: "!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('車に乗る')" });
  await pilot.use();
  await adv(0.8);
  await ok("歩いて車まで行き、乗れる", "game.driving>=0");
  if (!from_) await pilot.go(start, { until: "game.board.active" });
  await ok(`「${title}」が始まる`, `game.board.active&&document.getElementById('mission-title').textContent.includes(${JSON.stringify(title)})`);
  await adv(0.3);
  await shot("1start");
  await pilot.go(target, { until: "!game.board.active" });
  const left = await ev("[game.area.id,game.board.money]");
  check("時間内によそのエリアへ届けると、報酬がもらえる", left[0] !== from && left[1] > money, JSON.stringify(left));
  // 制限時間の調整に使えるよう、余りを出す
  if (left[1] > money) console.log(`  ${from}の配達: 残り約${(left[1] - money - reward) / 2}秒`);
  await pilot.stop();
  await judgeDamage(`${from}の配達`);
  await shot("2goal");
  await ok("届けたあとは、着いたエリアの依頼を案内する", "game.area.missions.some(({title})=>document.getElementById('mission-title').textContent.includes(title))");
}
