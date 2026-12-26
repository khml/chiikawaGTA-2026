// 車で行う依頼のうち、play、errand、quests が遊ばないものを、操作だけで、開始の光から報酬まで行う。
import { createPilot, watchDamage } from "./pilot.mjs";
import { paths } from "./paths.mjs";
import { PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.pilot, paths.layout, paths.driving, paths.errands, paths.missions],
  suites: ["meadow", "beach", "field", "mountain", "village"].flatMap((id) => [undefined, PHONES[0]].map((phone) => ({
    name: ["deliver", id, phone?.join("x")].filter(Boolean).join("-"), file: "deliver", phone, hash: `#area=${id}`,
  }))),
};

const TITLES = {
  meadow: ["お花のお届け", "大通りタイムトライアル"],
  beach: ["うきわのお届け"],
  field: ["干し草はこび"],
  mountain: ["朝市の荷上げ", "峠道の見回り"],
  village: ["ひきたての粉はこび"],
};
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export default async function (tools) {
  const { adv, check, ev, ok, shot } = tools;
  const pilot = createPilot(tools);
  const judgeDamage = await watchDamage(tools);
  const id = await ev("game.area.id");
  // 町の車は、待たされる時間が毎回変わるので走らせない
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");

  const { car, center } = await ev(`(()=>{const c=game.area.center;return {center:c,car:game.cars.map(({state:{x,z,heading}})=>({x,z,heading}))
    .sort((a,b)=>Math.hypot(a.x-c.x,a.z-c.z)-Math.hypot(b.x-c.x,b.z-c.z))[0]}})()`);
  await pilot.go({ x: car.x + Math.cos(car.heading) * 1.5, z: car.z - Math.sin(car.heading) * 1.5 },
    { until: "!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('車に乗る')" });
  await pilot.use();
  await adv(0.8);
  await ok("歩いて車まで行き、乗れる", "game.driving>=0");

  for (const title of TITLES[id]) {
    const named = JSON.stringify(title);
    const { start, seconds, reward } = await ev(`(()=>{const b=game.board;b.index=b.missions.findIndex(m=>m.title===${named});b.wait();
      const {start,seconds,reward}=b.mission;return {start,seconds,reward}})()`);
    // 開始の光は、外にいるところを一度見てからでないと始まらない
    if (gap(await pilot.state(), start) < 4) await pilot.go(center, { reach: 6 });
    const money = await ev("game.board.money");
    await pilot.go(start, { until: "game.board.active", lane: true });
    await ok(`「${title}」が、車のまま始まる`, `game.board.active&&game.board.mission.title===${named}`);
    await shot(`${title}-start`);
    while (await ev("game.board.active")) {
      const [stage, targets] = await ev("[game.board.stageIndex,game.board.targets.map(({x,z})=>({x,z}))]");
      const me = await pilot.state();
      const [next] = targets.sort((a, b) => gap(a, me) - gap(b, me));
      const arrived = await pilot.go(next, {
        lane: true, until: `!game.board.active||game.board.stageIndex!==${stage}||!game.board.targets.some(t=>t.x===${next.x}&&t.z===${next.z})`,
      });
      if (!arrived) break;
    }
    const earned = (await ev("game.board.money")) - money;
    const spare = (earned - reward) / 2;
    check(`「${title}」を時間内に終えると、報酬がもらえる`, earned >= reward, `${earned}円 ${await ev("document.getElementById('toast').textContent")}`);
    if (earned >= reward) console.log(`  ${title}: 残り約${spare}秒 / ${seconds}秒`);
    await pilot.stop();
  }
  await judgeDamage(`${id}の車の依頼`);
}
