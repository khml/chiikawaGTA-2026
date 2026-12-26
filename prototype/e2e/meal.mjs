// 食卓、屋台、ラーメン屋で、1体と仲間を呼んだときの両方で、食べ終えるまでを、キー（PC）かタッチの操作で行う。
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.character, paths.actions, paths.kitchen, paths.leisure, paths.shopping, paths.meal, paths.page],
  suites: byScreen("meal", [undefined, ...PHONES]),
};

export default async function (tools) {
  const { adv, check, draw, ev, ok, phone, press, shot, tap, together } = tools;
  await ev("game.views.forEach(v=>v.traffic.cars.length=0);game.board.money=1000");
  const money = () => ev("game.board.money");
  const prompt = () => ev("document.getElementById('prompt').hidden?'':document.getElementById('prompt').textContent");
  const snack = () => ev("document.getElementById('snack').textContent");
  const push = async () => {
    if (phone) return press("#prompt");
    await tap("KeyE", "e");
    await adv(0.1);
  };

  /**
   * 町の車が来ない所へ、全員を置く。呼んでいない仲間が目の前にいると、行動ボタンは「あいず・あそび」になるので、
   * 1体のときは仲間を離す。
   */
  async function moveTo({ x, z }) {
    const apart = await ev("game.together") ? 0 : 6;
    await ev(`game.characters.forEach((c,i)=>c.position.set(${x}+(i?0.3*i+${apart}:0),0,${z}+(i?0.5:0)))`);
    await ev(`game.characters[game.active].position.set(${x},0,${z})`);
    await adv(0.2);
    await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
    await adv(0.5);
  }
  const spotOf = (dish) => ev(`(()=>{for(const a of game.areas){const s=(a.meals??[]).find(m=>m.dish==='${dish}');
    if(s)return{x:s.x+a.center.x,z:s.z+a.center.z}}})()`);
  const counter = () => ev(`(()=>{for(const a of game.areas){const m=a.missions.find(m=>m.title==='森のラーメン出前');if(m)return m.start}})()`);

  const PLACES = [
    { dish: "potluck", name: "持ち寄りごはん", price: 60, label: "よく拾える", at: () => spotOf("potluck"), start: push },
    { dish: "candy", name: "わたあめ", price: 40, label: "高く跳べる", at: () => spotOf("candy"), start: push },
    {
      dish: "ramen", name: "ラーメン", price: 80, label: "足が速い", at: counter,
      async start() {
        await push();
        const index = await ev("[...document.querySelectorAll('#ramen-items button')].findIndex(b=>b.textContent.startsWith('ラーメンを食べる'))");
        check("料理番との画面で、食べる、出前、お手伝いを選べる", index >= 0 && await ev("document.querySelectorAll('#ramen-items button').length") === 3);
        await press("#ramen-items button", index);
      },
    },
  ];

  async function eat({ dish, name, price, label, at, start }, who) {
    await moveTo(await at());
    const shown = await prompt();
    check(`${who}、${name}の場所でボタンが出る`, dish === "ramen" ? shown.includes("依頼をきく") : shown.includes(`${name}を食べる（${price}円）`), shown);
    if (phone) await ok(`${who}、${name}のボタンがスティックに重ならない`,
      "document.getElementById('prompt').getBoundingClientRect().left>=document.getElementById('stick').getBoundingClientRect().right");
    const before = await money();
    await start();
    await adv(1.5);
    await ok(`${who}、${name}を食べ始める`, "game.meal.active");
    check(`${who}、食べている間はやめられる`, (await prompt()).includes("やめる"), await prompt());
    if (who === "仲間と") {
      const far = await ev("Math.max(...game.characters.map(c=>c.position.distanceTo(game.characters[game.active].position)))");
      check(`仲間がまわりに集まって、${name}を一緒に食べる`, far < 2.4, far);
    }
    await draw();
    await shot(`${dish}-${who === "仲間と" ? "together" : "alone"}`);
    await adv(2);
    await ok(`${who}、${name}を食べ終える`, "!game.meal.active");
    check(`${who}、${name}の代金は1人分`, before - await money() === price, before - await money());
    check(`${who}、${name}の効き目と残り時間が出る`, new RegExp(`^${label} 残り(90|8\\d)秒$`).test(await snack()), await snack());
  }

  for (const place of PLACES) await eat(place, "1体で");
  await together();
  for (const place of PLACES) await eat(place, "仲間と");

  await moveTo(await spotOf("crepe"));
  const before = await money();
  await push();
  await adv(1);
  await push();
  await adv(3);
  check("途中でやめると、お金が減らず、効き目も変わらない",
    !(await ev("game.meal.active")) && await money() === before && (await snack()).startsWith("足が速い"), await snack());

  await push();
  await adv(3.5);
  await ev("window.__top=0");
  if (phone) await press("#jump");
  else await tap("Space", " ");
  for (let i = 0; i < 8; i++) {
    await adv(0.1);
    await ev("window.__top=Math.max(window.__top,game.characters[game.active].position.y)");
  }
  check("屋台で食べたあとは、高く跳べる", await ev("window.__top") > 1, await ev("window.__top"));
}
