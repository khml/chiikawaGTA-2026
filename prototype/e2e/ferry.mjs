// 船着き場で渡し船を待って乗り、橋をくぐって別の船着き場で降りる。早送り、依頼の間、前をふさがれたときも見る。
import { ferryRoute, standOf } from "../src/ferry.ts";
import { LANDINGS } from "../src/river.ts";
import { createPilot } from "./pilot.mjs";

export default async function ({ adv, check, cmd, down, draw, ev, middleOf, ok, phone, shot, up }) {
  const pilot = createPilot({ adv, cmd, down, ev, middleOf, phone, up });
  const ferry = "game.features.get('ferry')";
  const ship = `${ferry}.ferry`;
  const me = "game.characters[game.active].position";
  const shown = "document.getElementById('prompt').textContent";
  await ev("game.clock.set(100);game.views.forEach(v=>v.traffic.cars.length=0);document.querySelectorAll('button').forEach(b=>b.textContent==='とばす'&&b.click())");
  const names = await ev(`${ship}.stops.map(s=>s.name)`);
  const landings = LANDINGS.filter(({ name }) => names.includes(name));
  const { landingOf } = ferryRoute(landings);
  const indexOf = (id) => landings.findIndex((o) => o.id === id);
  const upStop = (id) => landingOf.lastIndexOf(indexOf(id));

  const until = async (condition, seconds = 150) => {
    for (let i = 0; i < seconds; i++) {
      if (await ev(condition)) return true;
      await adv(1);
    }
    return false;
  };
  const press = async (selector) => {
    const [x, y] = await middleOf(selector);
    for (const type of phone ? ["touchStart", "touchEnd"] : ["mousePressed", "mouseReleased"]) {
      if (phone) await cmd("Input.dispatchTouchEvent", { type, touchPoints: type === "touchStart" ? [{ x, y }] : [] });
      else await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
    await adv(0.3);
  };
  const choose = async (text) => {
    await ev(`(()=>{const b=[...document.querySelectorAll('#ferry button')].find(b=>b.textContent===${JSON.stringify(text)});b.id='chosen';b.scrollIntoView({block:'center'})})()`);
    // 混んだ機械では、短く触れたつもりでも長押しと見なされて、押したことにならないことがある
    for (let i = 0; i < 3 && await ev("!document.getElementById('ferry').hidden"); i++) await press("#chosen");
    await ev("document.getElementById('chosen')?.removeAttribute('id')");
  };
  const stand = async (id) => {
    const { x, z } = standOf(landings[indexOf(id)]);
    await ev(`${me}.set(${x},0,${z});game.view.target=null`);
    await adv(0.5);
  };
  /** 待たずに確かめられるよう、船を stop の手前へ進めておく。 */
  const bring = (stop) => ev(`(()=>{const f=${ship};f.moveTo(f.marks[${stop}]-6)})()`);
  const look = async (name, toRiver = true) => {
    await draw();
    await shot(name);
    const triangles = await ev("game.drawn.triangles");
    console.log(`  ${name}: 三角形${triangles}、描画${await ev("game.drawn.calls")}回`);
    // 草原の西の端から町を見渡す眺めは、川ができる前から上限より多い
    if (toRiver) check(`${name}で描く三角形が上限以内`, triangles <= 745774 * 1.2, `${triangles}`);
  };
  const landed = (id) => {
    const { from } = landings[indexOf(id)];
    return `!${ferry}.riding&&game.characters.every(c=>Math.hypot(c.position.x-(${from.x}),c.position.z-(${from.z}))<9&&game.bounds.some(b=>c.position.x>=b.minX&&c.position.x<=b.maxX&&c.position.z>=b.minZ&&c.position.z<=b.maxZ))`;
  };

  await ev("game.together||document.getElementById('gather').click()");
  await stand("bridge");
  await ok("のりばで、来るまでの時間が出る", `/渡し船のりば（あと\\d+秒）/.test(${shown})`);
  await bring(upStop("bridge"));
  await until(`${ship}.at===${upStop("bridge")}`, 20);
  await ok("着くと「渡し船に乗る」になる", `${shown}.includes('渡し船に乗る')`);
  await look("stop", false);
  await pilot.use();
  await adv(1);
  await ok("仲間もいっしょに乗る", `${ferry}.riding&&game.characters.every(c=>c.riding)`);
  await ev("document.getElementById('left').style.visibility='hidden'");
  await until(`${ship}.at===null`, 12);
  await adv(1);
  await ok("走り出すと、次の船着き場の名前が出る", `${shown}.includes('次は')`);
  await until(`${ship}.pose().z<2`, 20);
  await look("under-bridge");
  await until(`${ship}.pose().z<-22`, 20);
  const yaw = await ev("game.view.yaw");
  if (phone) {
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 300, y: 330 }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 180, y: 330 }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await cmd("Input.dispatchMouseEvent", { type: "mousePressed", x: 640, y: 300, button: "left", clickCount: 1 });
    await cmd("Input.dispatchMouseEvent", { type: "mouseMoved", x: 480, y: 300, button: "left", buttons: 1 });
    await cmd("Input.dispatchMouseEvent", { type: "mouseReleased", x: 480, y: 300, button: "left", clickCount: 1 });
  }
  await adv(0.5);
  check("乗っている間に、視点を回せる", Math.abs((await ev("game.view.yaw")) - yaw) > 0.2);
  await look("riding");
  await ok("乗っている子は、船の上にいる", `game.characters.every(c=>{const p=${ship}.pose();return Math.hypot(c.position.x-p.x,c.position.z-p.z)<2.4})`);

  await pilot.use();
  await ok("行き先の画面がはみ出さず、押す所は40px以上", `(()=>{const panel=document.getElementById('ferry'),box=panel.getBoundingClientRect();
    return !panel.hidden&&box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight+.5&&[...panel.querySelectorAll('button')].every(b=>{const r=b.getBoundingClientRect();return r.width>=40&&r.height>=39.5})})()`);
  await shot("sheet");
  const next = await ev(`${ship}.next`);
  await choose(`次の${names[next]}で降りる`);
  check("次の船着き場で降りる", await until(`!${ferry}.riding`));
  await ok("降りた所は、船着き場のそばの陸", landed(landings[landingOf[next]].id));
  await look("off");

  await stand("beach");
  await pilot.use();
  await choose("山のふもとまで早送り");
  await adv(0.5);
  await ok("早送りすると、選んだ船着き場の陸にいる", landed("mountain"));

  await stand("beach");
  const start = await ev("game.board.mission.start");
  await ev(`${me}.set(${start.x},0,${start.z})`);
  await adv(0.5);
  await stand("beach");
  await ok("依頼が始まっている", "Boolean(game.board.active)");
  await pilot.use();
  await ok("依頼の間は、早送りのボタンを押せない", "(b=>b.length>0&&b.every(b=>b.disabled))([...document.querySelectorAll('#ferry button')].filter(b=>b.textContent.includes('早送り')))");
}
