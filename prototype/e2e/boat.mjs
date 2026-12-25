// 橋のそばの船着き場で舟を借り、橋をくぐって別の船着き場で返す。途中で降りたとき、仲間と乗ったとき、岸に当て続けたときも見る。
import { nearestOnRiver, onRiver, LANDINGS } from "../src/river.ts";
import { createPilot } from "./pilot.mjs";
import { createRower } from "./rower.mjs";

const landing = (id) => LANDINGS.find((o) => o.id === id);

export default async function ({ adv, check, cmd, down, draw, ev, middleOf, ok, phone, reload, shot, up }) {
  const pilot = createPilot({ adv, cmd, down, ev, middleOf, phone, up });
  const { hold, steer } = createRower({ cmd, down, phone, up });
  const boat = "game.features.get('boat')";
  const me = "game.characters[game.active].position";
  const shown = "document.getElementById('prompt').textContent";
  await ev("game.clock.set(100);game.views.forEach(v=>v.traffic.cars.length=0);document.querySelectorAll('button').forEach(b=>b.textContent==='とばす'&&b.click())");

  const row = async (goal, until, seconds) => {
    for (let t = 0; t < seconds; t += 0.25) {
      const at = await ev(`${boat}.boat&&{x:${boat}.boat.x,z:${boat}.boat.z,heading:${boat}.boat.heading}`);
      if (!at) return false;
      if (await ev(until)) return true;
      const { along } = nearestOnRiver(at);
      const end = nearestOnRiver(goal).along;
      const aim = Math.abs(end - along) < 9 ? goal : onRiver(along + Math.sign(end - along) * 7);
      await steer(at, aim);
      await adv(0.25);
    }
    return false;
  };
  const stand = async (id) => {
    const { from } = landing(id);
    await ev(`${me}.set(${from.x},0,${from.z});game.view.target=null`);
    await adv(0.5);
  };
  /** 船着き場の画面を開いて、自由にこぐほうを選ぶ。 */
  const board = async () => {
    await pilot.use();
    await ev("[...document.querySelectorAll('#rack button')].find(b=>b.textContent==='自由にこぐ').click()");
  };
  const look = async (name, toRiver = true) => {
    await draw();
    await shot(name);
    const triangles = await ev("game.drawn.triangles");
    console.log(`  ${name}: 三角形${triangles}、描画${await ev("game.drawn.calls")}回`);
    // 草原の西の端から町を見渡す眺めは、川ができる前から上限より多いので、川を向いた眺めだけを見る
    if (toRiver) check(`${name}で描く三角形が上限以内`, triangles <= 745774 * 1.2, `${triangles}`);
  };

  await stand("bridge");
  await ok("船着き場で、舟に乗る案内が出る", `${shown}.includes('舟に乗る')`);
  await look("landing", false);
  await board();
  await adv(1);
  await ok("乗ると、操作中の子が水の上にいる", `${boat}.riding&&Math.hypot(${me}.x-${boat}.boat.x,${me}.z-${boat}.boat.z)<1.5`);
  await ev("document.getElementById('left').style.visibility='hidden'");
  await ok("着いた所では、舟を返せる", `${shown}.includes('舟を返す')`);
  await adv(1);

  check("橋の下を上流へくぐれる", await row(onRiver(nearestOnRiver({ x: -70, z: 1 }).along - 14), `${boat}.boat.z<1`, 30), await ev(`${boat}.boat?.z.toFixed(1)`));
  await look("under-bridge");
  await row(onRiver(nearestOnRiver({ x: -70, z: 1 }).along - 22), `${boat}.boat.z<-17`, 20);
  await look("rowing");
  await ok("船着き場から離れると、案内は「おりる」になる", `${shown}.includes('舟をおりる')`);

  await ok("描き直しても、乗っている子は舟の上にいる", `Math.hypot(${me}.x-${boat}.boat.x,${me}.z-${boat}.boat.z)<1.2`);

  // 岸へこぎ続ける
  await hold("wa");
  await adv(8);
  await hold("");
  await ok("岸へこぎ続けても、舟は水の上にいる", `${boat}.riding`);
  const { x, z } = await ev(`({x:${boat}.boat.x,z:${boat}.boat.z})`);
  check("舟は川の中にいる", nearestOnRiver({ x, z }).gap < -0.4, `${nearestOnRiver({ x, z }).gap}`);
  const before = nearestOnRiver({ x, z }).along;
  await row(onRiver(before + 10), "false", 6);
  const later = await ev(`({x:${boat}.boat.x,z:${boat}.boat.z})`);
  check("そこから、また下流へ進める", nearestOnRiver(later).along > before + 5);
  await hold("");
  await pilot.use();
  await adv(0.5);
  await ok("川の途中で降りると、船着き場の陸に立つ", `!${boat}.riding&&game.bounds.some(b=>${me}.x>b.minX&&${me}.x<b.maxX&&${me}.z>b.minZ&&${me}.z<b.maxZ)&&${me}.y<0.3`);

  // 仲間と乗って、別の船着き場で返す
  await stand("beach");
  await ev("game.together||document.getElementById('gather').click()");
  await adv(1);
  await board();
  await adv(1.5);
  await ok("呼んでいる仲間も、同じ舟に乗る", `game.characters.every(c=>Math.hypot(c.position.x-${boat}.boat.x,c.position.z-${boat}.boat.z)<1.6)`);
  await look("together");
  const bridge = landing("bridge");
  await ev("game.clock.set(330)");
  check("海辺から森の橋まで、こいで行ける", await row(bridge.to, `${shown}.includes('舟を返す')&&${boat}.boat.z<40`, 60), await ev(`${boat}.boat?.z.toFixed(1)`));
  await hold("");
  await look("night", false);
  await pilot.use();
  await adv(1);
  await ok("別の船着き場で返せて、4人とも陸に立つ",
    `!${boat}.riding&&game.characters.every(c=>Math.hypot(c.position.x-(${bridge.from.x}),c.position.z-${bridge.from.z})<9&&c.position.x>-60)`);
  const wasX = await ev(`${me}.x`);
  check("降りたあと、歩いて町へ戻れる", await pilot.go({ x: -52, z: 2 }, { reach: 2, seconds: 40 }), `${wasX}`);

  await stand("bridge");
  await board();
  await adv(1);
  await row(onRiver(nearestOnRiver({ x: -70, z: 1 }).along - 14), `${boat}.boat.z<-8`, 30);
  await hold("");
  await ok("川の途中で舟に乗っている", `${boat}.riding&&!${shown}.includes('舟を返す')`);
  await reload();
  await adv(1);
  const landed = await ev(`({x:${me}.x,y:${me}.y,z:${me}.z,riding:${boat}.riding,
    inside:game.bounds.some(b=>${me}.x>b.minX&&${me}.x<b.maxX&&${me}.z>b.minZ&&${me}.z<b.maxZ)})`);
  check("舟に乗ったまま開き直すと、舟を降りて陸にいる",
    !landed.riding && landed.inside && landed.y < 0.3 && nearestOnRiver(landed).gap >= 0, JSON.stringify(landed));
  const { from } = landing("bridge");
  check("開き直したあと、歩いて船着き場へ行ける", await pilot.go(from, { reach: 1, seconds: 120 }), JSON.stringify(landed));
  await adv(0.5);
  await board();
  await adv(1);
  await ok("開き直したあと、また舟を借りられる", `${boat}.riding`);
}
