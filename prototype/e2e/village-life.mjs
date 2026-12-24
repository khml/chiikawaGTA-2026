// 舟で水車の里に着いて住人に話しかけ、粉ひきと舟大工の4つの依頼を、行動ボタン（PCはキー、スマートフォンはタッチ）で受けて終える。
// 掲示板と地図に里の住人が出ること、止めた舟の上から川の魚が釣れることも確かめる。
import { NIGHT_TIME } from "../src/daytime.ts";
import { LANDINGS, nearestOnRiver, onRiver } from "../src/river.ts";
import { createPilot } from "./pilot.mjs";
import { createRower } from "./rower.mjs";

const landing = (id) => LANDINGS.find((o) => o.id === id);

export default async function ({ adv, check, cmd, down, draw, ev, go, middleOf, ok, phone, shot, tap, up, wait }) {
  const { hold, steer } = createRower({ cmd, down, phone, up });
  const pilot = createPilot({ adv, cmd, down, ev, middleOf, phone, up });
  const boat = "game.features.get('boat')";
  const press = async (selector) => {
    const [x, y] = await middleOf(selector);
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 1, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(80);
  };
  const act = async () => {
    if (phone) await press("#prompt");
    else await tap("KeyE", "e");
    await adv(0.3);
  };
  const jump = async () => {
    if (phone) await press("#jump");
    else await tap("Space", " ");
    await adv(0.3);
  };
  const look = async (yaw, pitch, distance) => {
    await ev(`Object.assign(game.view,{yaw:${yaw},pitch:${pitch},distance:${distance},target:null})`);
    await adv(0.8);
  };
  const see = async (name) => {
    await draw();
    await shot(name);
    console.log(`  ${name}: 三角形${await ev("game.drawn.triangles")}、描画${await ev("game.drawn.calls")}回`);
  };
  const promptHas = (text) => `!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('${text}')`;
  await ev("game.clock.set(100);document.querySelectorAll('button').forEach(b=>b.textContent==='とばす'&&b.click())");
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  const center = await ev("game.areas.find(a=>a.id==='village').center");
  const at = (x, z) => go(center.x + x, center.z + z);
  const toLanding = async (id) => {
    const { from } = landing(id);
    await go(from.x, from.z);
    await adv(0.5);
  };

  /** 船着き場で舟を借りる。 */
  const board = async () => {
    await act();
    await ev("[...document.querySelectorAll('#rack button')].find(b=>b.textContent==='自由にこぐ').click()");
    await adv(0.5);
  };
  /** 川の真ん中をたどって goal へこぐ。until が真になったら止まる。 */
  const row = async (goal, until, seconds) => {
    let done = false;
    for (let t = 0; t < seconds && !done; t += 0.25) {
      done = await ev(until);
      if (done) break;
      const now = await ev(`(({x,z,heading})=>({x,z,heading}))(${boat}.boat)`);
      const { along } = nearestOnRiver(now);
      const end = nearestOnRiver(goal).along;
      await steer(now, Math.abs(end - along) < 9 ? goal : onRiver(along + Math.sign(end - along) * 7));
      await adv(0.25);
    }
    await hold("");
    return done;
  };

  // 上流の橋の船着き場から舟で来て、里の舟大工に話しかける
  await toLanding("bridge");
  await board();
  check("舟で水車の里の船着き場に着ける", await row(landing("village").to, `${promptHas("舟を返す")}&&${boat}.boat.z<-50`, 60),
    await ev(`${boat}.boat?.z.toFixed(1)`));
  await see("arrived");
  await act();
  await ok("里の陸に上がる", `!${boat}.riding`);
  await at(20.4, 21.6);
  await look(-2.2, 0.35, 7);
  await ok("舟大工に、依頼を聞ける", promptHas("依頼"));
  await see("shipwright");

  const talk = async (who, title, x, z) => {
    await at(x, z);
    await adv(0.5);
    await ok(`${title}: 依頼を聞ける`, promptHas("依頼"));
    const before = await ev("game.board.money");
    await act();
    await ok(`${title}: 始まる`, `game.board.active&&game.board.mission.title==='${title}'&&game.board.mission.from==='${who}'`);
    return before;
  };
  const paid = async (title, before) => {
    await ok(`${title}: 終わって報酬がもらえる`, `!game.board.active&&game.board.money>${before}`);
    await adv(4);
  };
  const walkTargets = async (name) => {
    let shown = false;
    for (let i = 0; i < 12 && (await ev("game.board.active&&!game.board.stage.afloat&&!game.board.stage.carry")); i++) {
      const target = await ev("game.board.targets[0]");
      if (!shown) {
        shown = true;
        await go(target.x + 2.5, target.z + 2.5);
        await look(0.79, 0.5, 7);
        await see(name);
      }
      await go(target.x, target.z);
      await adv(0.4);
    }
  };

  // 流された帽子
  const beforeHat = await talk("shipwright", "流された帽子", 20.4, 21.6);
  await toLanding("village");
  await board();
  await adv(1);
  await see("hat");
  const hat = "game.board.targets[0]";
  for (let t = 0; t < 60 && (await ev("game.board.active")); t += 2) await row(await ev(hat), "!game.board.active", 2);
  await paid("流された帽子", beforeHat);
  await row(landing("village").to, promptHas("舟を返す"), 40);
  await act();

  // 歯車さがし
  const beforeGear = await talk("miller", "水車の歯車さがし", 1.6, -1.2);
  await walkTargets("gear");
  await paid("水車の歯車さがし", beforeGear);

  // 粉ぶくろの川の便
  const beforeFlour = await talk("miller", "粉ぶくろの川の便", 1.6, -1.2);
  await walkTargets("flour");
  await toLanding("village");
  await board();
  await ev("document.getElementById('left').style.visibility='hidden'");
  await see("delivery");
  await row(landing("bridge").to, `${promptHas("舟を返す")}&&${boat}.boat.z>-10`, 60);
  await ok("舟に乗っている間は、まだ届かない", "game.board.active");
  await act();
  await adv(0.5);
  await paid("粉ぶくろの川の便", beforeFlour);

  // 夜の川の見回り
  await ev(`game.clock.set(${NIGHT_TIME})`);
  await adv(1);
  const beforeNight = await talk("shipwright", "夜の川の見回り", 20.4, 21.6);
  await toLanding("village");
  await board();
  await adv(1);
  await see("patrol-night");
  for (let i = 0; i < 4 && (await ev("game.board.active")); i++) {
    const boatAt = await ev(`({x:${boat}.boat.x,z:${boat}.boat.z})`);
    const lamps = await ev("game.board.targets.map(({x,z})=>({x,z}))");
    const gap = (p) => Math.hypot(p.x - boatAt.x, p.z - boatAt.z);
    const [next] = lamps.sort((a, b) => gap(a) - gap(b));
    await row(next, `!game.board.active||game.board.targets.length<${lamps.length}`, 60);
    if (i === 1) await see("patrol-lamp");
  }
  await paid("夜の川の見回り", beforeNight);
  await ev("game.clock.set(100)");

  // 舟の上の釣り
  await ev("game.shop.receive('rod')");
  await adv(1.5);
  const jumpLabel = "document.getElementById('jump').textContent";
  await ok("止めた舟では、ジャンプのボタンが「釣りをする」になる", `game.features.get('fishing').action?.label==='釣りをする'${phone ? `&&${jumpLabel}.includes('釣り')` : ""}`);
  await jump();
  for (let i = 0; i < 60 && (await ev("game.features.get('fishing').phase")) !== "bite"; i++) await adv(0.2);
  await see("boat-fishing");
  await jump();
  await adv(1);
  await ok("舟の上で、川の魚が図鑑に残る", "['ayu','oikawa','ugui','unagi','gigi'].some(id=>game.features.get('field-guide').guide.countOf(id))");
  await row(landing("village").to, promptHas("舟を返す"), 60);
  await act();

  if (phone) {
    await press("#menu-button");
    await ev("[...document.querySelectorAll('#menu button, button')].find(b=>b.textContent==='依頼の掲示板').click()");
  } else await ev("game.notice.show()");
  await adv(0.1);
  await ok("掲示板に、里の住人3人が出る", "['miller','shipwright','farmer'].every(id=>document.querySelector('#notice li[data-village='+id+']'))&&document.querySelectorAll('#notice li[data-village]').length===3");
  await ok("掲示板に、里の4つの依頼が出る",
    "['水車の歯車さがし','粉ぶくろの川の便','流された帽子','夜の川の見回り'].every(t=>[...document.querySelectorAll('#notice b')].some(b=>b.textContent===t))");
  await ev("document.querySelector('#notice li[data-village=miller]').scrollIntoView({block:'center'})");
  await see("notice");
  await at(0, 20);
  await adv(0.3);
  await ev("document.querySelector('#notice li[data-village=miller] button').click()");
  await ok("掲示板から、粉ひきへ案内を始められる", "game.features.get('route').guidance.destination?.id==='resident:miller'");
  await ev("game.features.get('route').guidance.stop()");
  await ok("地図の行き先に、粉ひきと舟大工が出る",
    "['resident:miller','resident:shipwright'].every(id=>game.features.get('route').places().some(q=>q.id===id))");
  await at(3.4, -1.2);
  await look(0.3, 0.35, 6);
  await see("miller");

  const [passage] = await ev("game.area.passages");
  const me = "game.characters[game.active].position";
  /** 森の北の出口（里への通路の始まり）から、歩きか車で里の中へ向かう。 */
  const fromForest = async (by) => {
    await ok(`${by}で里へ向かう前は、森にいる`, "game.area.id==='forest'");
    const entered = await pilot.go({ x: center.x, z: center.z + 22 }, { reach: by === "車" ? 3 : 1, seconds: 120 });
    await pilot.stop();
    check(`森から${by}で里に入れる`, entered && (await ev("game.area.id")) === "village", JSON.stringify(await pilot.state()));
  };
  await ev(`game.views.forEach(v=>v.traffic.cars.length=0);${me}.set(${passage[0].x},0,${passage[0].z});game.view.target=null`);
  await adv(0.5);
  await fromForest("歩き");

  await ev(`Object.assign(game.cars[0].state,{x:${passage[0].x},z:${passage[0].z},heading:Math.PI,speed:0,steer:0})`);
  await ev(`${me}.set(${passage[0].x + 1.4},0,${passage[0].z});game.view.target=null`);
  await adv(0.5);
  await pilot.use();
  await pilot.release();
  await adv(1);
  await ok("森で車に乗れる", "game.driving===0");
  await fromForest("車");
}
