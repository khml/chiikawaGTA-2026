// 住人が時間で移り、地図と掲示板で居場所が分かり、夜は呼び鈴で起こして会えることを、
// 行動ボタン（PCはキー、スマートフォンはタッチ）で確かめる。
import { NIGHT_TIME } from "../src/daytime.ts";

const routine = "game.features.get('routine')";

export default async function ({ adv, check, cmd, draw, ev, go, middleOf, ok, phone, shot, tap, wait }) {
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
  const state = (who) => ev(`${routine}.stateOf('${who}')`);
  const drawn = async (name) => {
    await draw();
    await adv(0.05);
    await draw();
    const { calls, triangles } = await ev("({calls:game.drawn.calls,triangles:game.drawn.triangles})");
    console.log(`描く手間 ${name}: 三角形${triangles} 回数${calls}`);
  };
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");

  await go(-4, -3);
  await adv(0.5);
  await drawn("草原の食卓の前 朝");

  // 昼の場所まで歩くところを、そばで見る
  await ev("game.clock.set(91)");
  await go(4, 3);
  await adv(3);
  check("昼になると、食いしん坊が食卓を離れて歩く", (await state("gourmet")).walking, JSON.stringify(await state("gourmet")));
  await shot("routine-walking");
  await adv(25);
  check("昼の場所に着く", !(await state("gourmet")).walking);

  if (phone) {
    await press("#menu-button");
    await ev("[...document.querySelectorAll('#menu button, button')].find(b=>b.textContent==='依頼の掲示板').click()");
  } else await ev("game.notice.show()");
  await adv(0.1);
  await ok("掲示板に、4人のいまの居場所が出る", "document.querySelectorAll('#notice li[data-resident]').length===4");
  await ev("document.querySelector('#notice li[data-resident]').scrollIntoView()");
  await shot("routine-notice");
  await ev("document.querySelector('#notice li[data-resident=gourmet] button').click()");
  await ok("掲示板から、住人へ案内を始められる", "game.features.get('route').guidance.destination?.id==='resident:gourmet'");
  await ev("game.features.get('route').guidance.stop()");

  if (phone) await ev("game.features.get('route').places()");
  await ok("地図の行き先に、4人が今の居場所で並ぶ",
    // 山の住人は持ち場を離れないので、居場所を添えずに並ぶ
    "(()=>{const r=game.features.get('routine');const p=game.features.get('route').places().filter(p=>p.kind==='resident'&&r.stateOf(p.id.slice(9)));return p.length===4&&p.every(p=>p.label.includes('（'))})()");

  await ev(`game.clock.set(${NIGHT_TIME})`);
  await go(30, 30);
  await adv(1);
  // 道の上に立つと立ち止まるので、着くまで離れて待つ
  await go(18, 14);
  await adv(60);
  await go(7.7, 17.8);
  await adv(0.5);
  check("夜は、家で眠る", (await state("gourmet")).asleep, JSON.stringify(await state("gourmet")));
  await ok("呼び鈴のボタンが出る", "document.getElementById('prompt').textContent.includes('呼び鈴')");
  await shot("routine-bell");
  await act();
  check("呼び鈴で起きて、会える", !(await state("gourmet")).asleep);
  await ok("依頼を受けられる", "document.getElementById('prompt').textContent.includes('依頼をきく')||document.getElementById('prompt').textContent.includes('おはなし')");
  await shot("routine-woken");
  await drawn("食いしん坊の家の前 夜");
  await act();
  await adv(0.5);
  await shot("routine-asked");
}
