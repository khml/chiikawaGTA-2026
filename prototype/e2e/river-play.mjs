// 船着き場の画面から、2つの川下りと流れもの集めを終わりまで遊ぶ。途中でやめたときのお金と、開き直したあとの記録も見る。
import { nearestOnRiver, onRiver } from "../src/river.ts";
import { startOf } from "../src/river-play.ts";
import { createPilot } from "./pilot.mjs";
import { createRower } from "./rower.mjs";

export default async function ({ adv, check, cmd, down, draw, ev, middleOf, ok, phone, reload, shot, up }) {
  const pilot = createPilot({ adv, cmd, down, ev, middleOf, phone, up });
  const { hold, steer } = createRower({ cmd, down, phone, up });
  const me = "game.characters[game.active].position";
  const play = "game.features.get('river-play')";
  const boat = "game.features.get('boat').boat";
  const ready = () => ev("game.clock.set(100);game.views.forEach(v=>v.traffic.cars.length=0);document.querySelectorAll('button').forEach(b=>b.textContent==='とばす'&&b.click())");
  const money = () => ev("game.board.money");
  await ready();

  const choose = async (text) => {
    await ev(`(()=>{const b=[...document.querySelectorAll('#rack button')].find(b=>b.textContent.startsWith(${JSON.stringify(text)}));b.id='chosen';b.scrollIntoView({block:'center'})})()`);
    const [x, y] = await middleOf("#chosen");
    if (phone) {
      await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    await adv(0.3);
  };
  const openRack = async (id) => {
    const { from } = startOf(id);
    await ev(`${me}.set(${from.x},0,${from.z});game.view.target=null`);
    await adv(0.5);
    await pilot.use();
  };
  const look = async (name) => {
    await draw();
    await shot(name);
    const triangles = await ev("game.drawn.triangles");
    console.log(`  ${name}: 三角形${triangles}、描画${await ev("game.drawn.calls")}回`);
    check(`${name}で描く三角形が上限以内`, triangles <= 745774 * 1.2, `${triangles}`);
  };
  /** 遊びが終わるまで、goalOf の返す所へこぐ。 */
  const row = async (goalOf, seconds, name) => {
    for (let t = 0; t < seconds; t += 0.4) {
      const at = await ev(`${play}.playing&&{x:${boat}.x,z:${boat}.z,heading:${boat}.heading,next:${play}.race?.gates[${play}.race.next],items:${play}.gathering?.items}`);
      if (!at) return true;
      await steer(at, goalOf(at));
      await adv(0.4);
      if (Math.abs(t - 12) < 0.01) await look(at.next ? `race-${name}` : "gather");
    }
    return false;
  };
  const toGate = ({ x, z, next }) => {
    const { along } = nearestOnRiver({ x, z });
    return next.along - along < 9 ? next.middle : onRiver(along + 7);
  };
  const toItem = (at) => {
    const near = (o) => Math.hypot(o.x - at.x, o.z - at.z);
    const front = at.items.filter((o) => Math.cos(Math.atan2(o.x - at.x, o.z - at.z) - at.heading) > 0.5).sort((a, b) => near(a) - near(b))[0];
    return front ?? onRiver(nearestOnRiver(at).along + 7);
  };

  await openRack("easy");
  await ok("船着き場の画面がはみ出さず、押す所は40px以上", `(()=>{const panel=document.getElementById('rack'),box=panel.getBoundingClientRect();
    return !panel.hidden&&box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight+.5&&[...panel.querySelectorAll('button')].every(b=>{const r=b.getBoundingClientRect();return r.width>=40&&r.height>=39.5})})()`);
  await shot("rack");

  // 途中でやめる
  const before = await money();
  await choose("いそぎの川下り");
  await ok("選ぶと、出発する船着き場で舟に乗る", `${play}.playing&&Math.hypot(${boat}.x-(${startOf("fast").to.x}),${boat}.z-(${startOf("fast").to.z}))<2`);
  await hold("w");
  await adv(3);
  await hold("");
  await ok("遊びの間は、「やめておりる」が出る", "document.getElementById('prompt').textContent.includes('やめておりる')");
  await pilot.use();
  await adv(0.5);
  await ok("やめると、陸に立って、遊びの表示が消える", `!${boat}&&!${play}.playing&&document.getElementById('river-status').hidden`);
  check("途中でやめても、お金は変わらない", (await money()) === before);

  // 旗の外側を通りすぎたところへ舟を置く。こいで外すと、流れと岸の押し戻しで通ってしまうことがある
  await openRack("fast");
  await choose("いそぎの川下り");
  await adv(0.3);
  await ev(`(()=>{const {middle:m,poles:[p]}=${play}.race.gates[0],{sin,cos}=Math,h=Math.atan2(p.x-m.x,p.z-m.z)-Math.PI/2;Object.assign(${boat},{x:p.x+(p.x-m.x)*.3+sin(h)*.8,z:p.z+(p.z-m.z)*.3+cos(h)*.8})})()`);
  await adv(0.3);
  await ok("旗を通りそこねても、続けられる", `${play}.playing&&${play}.race.missed===1`);
  check("旗を通りそこねても、お金は減らない", (await money()) === before);
  await pilot.use();
  await adv(0.5);

  let had = before;
  for (const [id, name, limit] of [["easy", "のんびり川下り", 90], ["fast", "いそぎの川下り", 120]]) {
    await openRack(id);
    await choose(name);
    check(`${name}を、終わりまでこげる`, await row(toGate, limit, id));
    await hold("");
    const now = await money();
    check(`${name}で、お礼をもらえる`, now > had, `${had}→${now}`);
    had = now;
    await ok(`${name}の記録が残る`, `${play}.book.records.times.${id}>0`);
    await pilot.use();
    await adv(0.5);
  }

  await openRack("easy");
  await choose("流れもの集め");
  check("流れもの集めを、終わりまで遊べる", await row(toItem, 70));
  await hold("");
  const most = await ev(`${play}.book.records.most`);
  check("集めた分だけ、お礼をもらえる", most > 0 && (await money()) > had, `${most}こ`);
  await pilot.use();
  await adv(0.5);

  const records = await ev(`${play}.book.records`);
  await reload();
  await ready();
  check("開き直しても、記録が残る", JSON.stringify(await ev(`${play}.book.records`)) === JSON.stringify(records));
  await openRack("easy");
  await ok("船着き場の画面で、いちばんの記録を見られる",
    `(t=>t.includes(${JSON.stringify(`${records.times.easy.toFixed(1)}秒`)})&&t.includes('${most}こ'))(document.getElementById('rack').textContent)`);
}
