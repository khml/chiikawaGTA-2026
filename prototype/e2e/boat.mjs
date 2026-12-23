// 橋のそばの船着き場で舟を借り、橋をくぐって別の船着き場で返す。途中で降りたとき、仲間と乗ったとき、岸に当て続けたときも見る。
import { nearestOnRiver, onRiver, LANDINGS } from "../src/river.ts";
import { createPilot } from "./pilot.mjs";

const landing = (id) => LANDINGS.find((o) => o.id === id);

export default async function ({ adv, check, cmd, down, draw, ev, middleOf, ok, phone, shot, up }) {
  const pilot = createPilot({ adv, cmd, down, ev, middleOf, phone, up });
  const boat = "game.features.get('boat')";
  const me = "game.characters[game.active].position";
  const shown = "document.getElementById('prompt').textContent";
  await ev("game.clock.set(100);game.views.forEach(v=>v.traffic.cars.length=0);document.querySelectorAll('button').forEach(b=>b.textContent==='とばす'&&b.click())");

  /** 押したままの操作を替える。PCはW・A・S・D、スマートフォンはスティック。 */
  let held = "";
  const keys = { w: "KeyW", a: "KeyA", s: "KeyS", d: "KeyD" };
  const hold = async (wanted) => {
    if (wanted === held) return;
    if (phone) {
      const touch = (type, touchPoints) => cmd("Input.dispatchTouchEvent", { type, touchPoints });
      const [x, y] = [80, phone[1] - 120];
      const to = { id: 3, x: x + (wanted.includes("d") ? 34 : wanted.includes("a") ? -34 : 0), y: y + (wanted.includes("w") ? -44 : wanted.includes("s") ? 44 : 0) };
      if (!held) await touch("touchStart", [{ id: 3, x, y }]);
      if (wanted) await touch("touchMove", [to]);
      else await touch("touchEnd", []);
    } else {
      for (const key of held) if (!wanted.includes(key)) await up(keys[key], key);
      for (const key of wanted) if (!held.includes(key)) await down(keys[key], key);
    }
    held = wanted;
  };
  const row = async (goal, until, seconds) => {
    for (let t = 0; t < seconds; t += 0.25) {
      const at = await ev(`${boat}.boat&&{x:${boat}.boat.x,z:${boat}.boat.z,heading:${boat}.boat.heading}`);
      if (!at) return false;
      if (await ev(until)) return true;
      const { along } = nearestOnRiver(at);
      const end = nearestOnRiver(goal).along;
      const aim = Math.abs(end - along) < 9 ? goal : onRiver(along + Math.sign(end - along) * 7);
      const off = Math.atan2(aim.x - at.x, aim.z - at.z) - at.heading;
      const turn = Math.atan2(Math.sin(off), Math.cos(off));
      await hold(`${Math.abs(turn) > 1.2 ? "" : "w"}${Math.abs(turn) < 0.15 ? "" : turn > 0 ? "a" : "d"}` || "w");
      await adv(0.25);
    }
    return false;
  };
  const stand = async (id) => {
    const { from } = landing(id);
    await ev(`${me}.set(${from.x},0,${from.z});game.view.target=null`);
    await adv(0.5);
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
  await pilot.use();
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
  await pilot.use();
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
}
