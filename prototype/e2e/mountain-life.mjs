// 山の番人と花育ての4つの依頼を、行動ボタン（PCはキー、スマートフォンはタッチ）で受けて終え、
// 掲示板と地図に山の住人が出ること、山の池で釣れて林で虫がとれること、頂上の夜の描く量を確かめる。
import { NIGHT_TIME } from "../src/daytime.ts";

// この確認を足す前の上限（e2e/budget.mjs の目安の1.2倍）
const MOST_TRIANGLES = 745774 * 1.2;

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
  // 「引く」と「網をふる」は、ジャンプのボタンが役目を替える
  const jump = async () => {
    if (phone) await press("#jump");
    else await tap("Space", " ");
    await adv(0.3);
  };
  const look = async (yaw, pitch, distance) => {
    await ev(`Object.assign(game.view,{yaw:${yaw},pitch:${pitch},distance:${distance},target:null})`);
    await adv(0.8);
  };
  const promptHas = (text) => `document.getElementById('prompt').textContent.includes('${text}')`;
  await ev("document.querySelectorAll('button').forEach(b=>b.textContent==='とばす'&&b.click())");
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  const center = await ev("game.areas.find(a=>a.id==='mountain').center");
  const at = (x, z) => go(center.x + x, center.z + z);

  await go(center.x, center.z - 6);
  await ev("game.clock.set(300)");
  await look(3.14, 0.22, 6);
  await draw();
  const drawn = await ev("({triangles:game.drawn.triangles,calls:game.drawn.calls})");
  console.log(`  頂上の夜: 三角形${drawn.triangles}、描画${drawn.calls}回`);
  check("頂上の夜の三角形が上限以内", drawn.triangles <= MOST_TRIANGLES, `${drawn.triangles}`);
  await ev("game.clock.set(0)");

  /** 住人のそばに立って依頼を受け、目的地を順に回って終える。 */
  const play = async (who, title, x, z) => {
    await at(x, z);
    await adv(0.5);
    await ok(`${title}: 依頼を聞ける`, promptHas("依頼"));
    const before = await ev("game.board.money");
    await act();
    await ok(`${title}: 始まる`, `game.board.active&&game.board.mission.title==='${title}'&&game.board.mission.from==='${who}'`);
    let shown = false;
    for (let i = 0; i < 12 && (await ev("game.board.active")); i++) {
      const target = await ev("game.board.targets[0]");
      await go(target.x + (shown ? 0 : 2.5), target.z + (shown ? 0 : 2.5));
      if (!shown) {
        shown = true;
        await look(0.79, 0.5, 7);
        await shot(`target-${title}`);
        await go(target.x, target.z);
      }
      await adv(0.4);
    }
    await ok(`${title}: 終わって報酬がもらえる`, `!game.board.active&&game.board.money>${before}`);
    await adv(4);
  };

  await at(-4.6, -13.6);
  await look(2.4, 0.35, 6);
  await shot("hutkeeper");
  await play("hutkeeper", "頂上への荷物運び", -4.8, -14.2);
  await play("hutkeeper", "迷子の羊さがし", -4.8, -14.2);
  await at(-15.6, 19);
  await look(-0.8, 0.35, 7);
  await shot("grower");
  await play("grower", "花の種まき", -15.8, 18.4);
  await ev(`game.clock.set(${NIGHT_TIME})`);
  await adv(1);
  await play("grower", "夜の星さがし", -15.8, 18.4);
  await ev("game.clock.set(0)");
  await adv(1);

  if (phone) {
    await press("#menu-button");
    await ev("[...document.querySelectorAll('#menu button, button')].find(b=>b.textContent==='依頼の掲示板').click()");
  } else await ev("game.notice.show()");
  await adv(0.1);
  await ok("掲示板に、山の住人4人が出る", "document.querySelectorAll('#notice li[data-mountain]').length===4");
  await ok("掲示板に、番人と花育ての依頼が出る",
    "['頂上への荷物運び','迷子の羊さがし','花の種まき','夜の星さがし'].every(t=>[...document.querySelectorAll('#notice b')].some(b=>b.textContent===t))");
  await ev("document.querySelector('#notice li[data-mountain=grower]').scrollIntoView({block:'center'})");
  await shot("notice");
  // そばにいると、案内はすぐに「着いた」で終わる
  await at(0, 30);
  await adv(0.3);
  await ev("document.querySelector('#notice li[data-mountain=grower] button').click()");
  await ok("掲示板から、花育てへ案内を始められる", "game.features.get('route').guidance.destination?.id==='resident:grower'");
  await ev("game.features.get('route').guidance.stop()");
  await ok("地図の行き先に、番人と花育てと山の池が出る",
    "(()=>{const p=game.features.get('route').places();return ['resident:hutkeeper','resident:grower'].every(id=>p.some(q=>q.id===id))&&p.some(q=>q.label==='ぽこぽこ山の池')})()");

  await ev("game.shop.receive('rod');game.shop.receive('net')");
  await at(-30, -26.5);
  await look(3.14, 0.55, 9);
  await ok("山の池の岸で、釣りができる", promptHas("釣りをする"));
  await act();
  for (let i = 0; i < 60 && (await ev("game.features.get('fishing').phase")) !== "bite"; i++) await adv(0.2);
  await shot("pond");
  await jump();
  await adv(1);
  await ok("山の魚が図鑑に残る", "['kumomasu','iwadojo','wakakusa','hoshimasu','yukidama'].some(id=>game.features.get('field-guide').guide.countOf(id))");

  await at(26, -25);
  await adv(8);
  const bug = await ev("game.features.get('bugs').list.find(b=>b.fled===null)");
  check("東の林に、虫が出る", bug, JSON.stringify(bug));
  if (bug) {
    await go(bug.x, bug.z + 0.9);
    await look(0, 1.1, 8);
    await shot("bug");
    await jump();
    await ok("山の虫が図鑑に残る", "['minechou','kokedama','iwatobi','ginkuwa','yotsuyu'].some(id=>game.features.get('field-guide').guide.countOf(id))");
  }
}
