// 夜の森の肝だめしを、キー（PC）かタッチ（スマートフォン）の操作だけで、始めからお宝を持ち帰るまで行う。
import { LEVELS } from "../src/quality.js";
import { createPilot } from "./pilot.mjs";

const TITLE = "夜の森の肝だめし";
// budget.mjs と同じ基準。エリアを分ける前の草原で描いていた三角形の数の平均と、その上限の倍率
const BASELINE = 745_774;
const GROWTH = 1.2;

export default async function (tools) {
  const { adv, check, cmd, draw, ev, middleOf, ok, phone, shot, tap } = tools;
  const pilot = createPilot(tools);
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  const gate = await ev(`game.areas.flatMap(a=>a.missions).find(m=>m.title==='${TITLE}').start`);
  // 開始の光から離れて、もう一度入るための場所
  const outside = { x: gate.x - 1, z: gate.z + 3.5 };
  const money = () => ev("game.board.money");
  const toast = () => ev("document.getElementById('toast').textContent");
  const where = () => ev("(({x,z})=>({x,z}))(game.characters[game.active].position)");
  const guards = () => ev("game.board.play.guards.map(({x,z,heading,state})=>({x:x-game.area.center.x,z:z-game.area.center.z,heading,state}))");
  /** 写真の向き。0なら南から北を、1.57なら東から西を見る。 */
  const look = (yaw, pitch = 0.45, distance = phone ? 6.4 : 6) =>
    ev(`Object.assign(game.view,${JSON.stringify({ yaw, pitch, distance })})`);
  async function picture(name, yaw, pitch, distance) {
    await look(yaw, pitch, distance);
    await adv(0.05);
    await shot(name);
  }
  /** 画面の部品を指かマウスで押す。 */
  async function press(selector) {
    if (!phone) return ev(`document.querySelector('${selector}').click()`);
    const [x, y] = await middleOf(selector);
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
  const nightItem = "#menu button:nth-child(2)";
  async function toggleNight() {
    if (!phone) return tap("KeyN", "n");
    await press("#menu-button");
    await press(nightItem);
  }
  const center = await ev("game.area.center");
  /** ここから下の場所は、森の中の座標で書く。 */
  const world = ({ x, z }) => ({ x: x + center.x, z: z + center.z });
  const go = (x, z, reach = 0.6) => pilot.go(world({ x, z }), { reach, seconds: 60 });

  async function begin() {
    await pilot.go(outside, { seconds: 60 });
    await pilot.go(gate, { until: "game.board.active" });
    await adv(0.3);
  }

  await pilot.go(gate, { reach: 0.5 });
  await adv(0.3);
  await ok("昼は、開始の場所に立っても始まらない", "!game.board.active&&!game.board.play");
  await toggleNight();
  await adv(2);
  await begin();
  await ok(`夜は、開始の光に入ると「${TITLE}」が始まる`,
    `game.board.active&&game.board.mission.title==='${TITLE}'&&game.board.play.guards.length===3`);

  // 朝が来るはずの時間まで待つ
  await adv(200);
  await ok("遊んでいる間は、どれだけ待っても朝にならない", "game.night===1");
  if (phone) {
    await press("#menu-button");
    await ok("「☰」に、昼にする項目を出さない", `document.querySelector('${nightItem}').hidden`);
    await press("#menu-button");
  } else {
    await ok("右下の昼と夜のボタンを出さない", "document.getElementById('daynight').hidden");
    await toggleNight();
    await adv(2);
    await ok("Nキーを押しても、夜のまま", "game.night===1");
  }
  await picture("1start", 1.57, 0.4, 8);

  // 描く量は、遊んでいる最中の5か所で測る。場所を回る操作は長いので、位置を直接置き換える
  await ev(`game.quality.level=${LEVELS.length - 1};game.quality.apply(${JSON.stringify(LEVELS[0])})`);
  const views = [[17, 4, 1.57], [8, 5, 1.57], [-2, 5, 1.57], [-10, 4, 1.57], [-16, 3, -1.57]];
  for (const distance of phone ? [5.8, 8.7] : [7]) {
    let total = 0;
    for (const [x, z, yaw] of views) {
      await ev(`game.characters[game.active].position.set(${center.x + x},0,${center.z + z});Object.assign(game.view,{yaw:${yaw},pitch:0.3,distance:${distance},target:null})`);
      await adv(0.1);
      await draw();
      total += await ev("game.drawn.triangles");
    }
    const ratio = total / views.length / BASELINE;
    check(`遊んでいる最中の三角形が、元の草原の${GROWTH}倍以下（距離${distance}で${ratio.toFixed(2)}倍）`, ratio <= GROWTH);
    console.log(`  肝だめし中${phone ? `（${phone.join("x")}、距離${distance}）` : ""}: ${ratio.toFixed(2)}倍`);
  }
  await ev(`game.characters[game.active].position.set(${gate.x},0,${gate.z})`);
  await adv(0.2);

  if (phone) {
    await press("#menu-button");
    const index = await ev("[...document.getElementById('menu').children].findIndex(b=>b.textContent==='依頼をやめる')");
    await press(`#menu button:nth-child(${index + 1})`);
  } else await press("#quit");
  await adv(0.3);
  await ok("やめると、昼と夜の切り替えが戻る", "!game.board.active&&!document.getElementById('daynight').hidden&&!document.querySelector('#menu button:nth-child(2)').hidden");

  await begin();
  await ok("やめたあと、同じ夜にもう一度受けられる", "game.board.active&&!!game.board.play.guards");
  const rich = await money();

  // 道の南側を通って、見回りの明かりをよける
  await go(12, 5.6);
  await picture("2patrol", 1.57, 0.55, 8);
  const facing = await guards();
  check("見回りが3体とも歩いている", facing.length === 3);

  // 道の真ん中で待って、見つかる
  await go(8.5, 1.4);
  let seen = false;
  let before = await where();
  for (let i = 0; i < 400; i++) {
    const [first] = await guards();
    if (first.state === "rest") break;
    if (!seen && first.state === "chase") {
      seen = true;
      await picture("3chase", 1.57, 0.55, 7);
    }
    before = await where();
    await adv(0.1);
  }
  const after = await where();
  check("明かりに入ると追いかけてくる", seen);
  check("追いつかれると、少し手前に戻される", Math.hypot(after.x - before.x, after.z - before.z) > 3, JSON.stringify({ before, after }));
  check("追いつかれてもお金は減らず、続きから遊べる", (await money()) === rich && (await ev("game.board.active")));
  check("追いつかれたことを知らせる", (await toast()).includes("つかまった"), await toast());
  await picture("4caught", 1.57, 0.55, 8);

  await go(5.4, 5.6);
  await go(5.4, 4.9, 0.3);
  await adv(0.4);
  await ok("茂みのそばで止まると、隠れられる", "game.board.play.hidden&&document.getElementById('mission-text').textContent.includes('茂み')");
  await picture("5hide", 0.3, 0.55, 5.5);

  await go(-5.2, 5.4);
  /** 西の端の見回りが北へ向かい、南側が暗くなるまで、茂みのそばで待って渡る。 */
  async function cross(from, to) {
    await go(from.x, from.z, 0.3);
    for (let i = 0; i < 600; i++) {
      const [, , west] = await guards();
      if (west.state === "patrol" && west.z < 2 && Math.cos(west.heading) < -0.9) break;
      await adv(0.1);
    }
    await go(to.x, to.z);
  }
  const east = { x: -10, z: 5.6 };
  const west = { x: -16.4, z: 4.4 };
  await cross(east, west);
  // 追われていない場面を撮るため、西の見回りが北の端へ離れるのを待つ
  for (let i = 0; i < 600; i++) {
    const [, , guard] = await guards();
    if (guard.state === "patrol" && guard.z < -4) break;
    await adv(0.1);
  }
  await go(-16, 2.3, 0.3);
  await picture("6treasure", 1.2, 0.6, 5);
  await pilot.go(world({ x: -16, z: 0 }), { until: "game.board.play.carrying" });
  await ok("歩いて行くと、お宝を手に入れる", "game.board.play.carrying");

  // 西の見回りの道に立って、お宝を持ったまま追いつかれる
  await go(-13.1, 2.4);
  for (let i = 0; i < 600 && (await ev("game.board.play.carrying")); i++) await adv(0.1);
  await ok("お宝を持って追いつかれると、お宝を落とす", "!game.board.play.carrying&&game.board.active");
  check("お金は減らない", (await money()) === rich);
  const dropped = await ev("(({x,z})=>({x,z}))(game.board.targets[0])");
  // 戻された所へカメラが追いつくのを待つ
  await adv(1);
  await picture("7dropped", 1.57, 0.6, 8);
  // 落とした場所は見回りの道の上なので、離れるのを待って拾う
  await go(west.x, west.z, 0.3);
  for (let i = 0; i < 600; i++) {
    const [, , guard] = await guards();
    if (guard.state === "patrol" && guard.z < -2 && Math.cos(guard.heading) < -0.9) break;
    await adv(0.1);
  }
  await pilot.go(dropped, { until: "game.board.play.carrying" });
  await ok("落としたお宝を、拾い直せる", "game.board.play.carrying");
  // 知らせが消えてから撮る。頭の上のお宝に重なる
  await adv(3.2);
  await picture("8carry", -1.57, 0.5, 5);

  // 持ち帰る。途中でつかまったら、落とした所へ拾いに戻る
  for (let again = 0; again < 4 && (await ev("game.board.active")); again++) {
    if (!(await ev("game.board.play.carrying"))) {
      const [x, z] = await ev("[game.board.targets[0].x,game.board.targets[0].z]");
      await pilot.go({ x, z }, { until: "game.board.play.carrying" });
    }
    if ((await where()).x < center.x - 11) await cross(west, east);
    for (const [x, z] of [[-5.2, 5.4], [3, 6], [12, 5.6]]) if ((await where()).x < center.x + x) await go(x, z, 1);
    await pilot.go(gate, { until: "!game.board.active" });
  }
  await ok("お宝を入口まで持ち帰ると、成功して報酬がもらえる",
    `!game.board.active&&game.board.money===${rich}+350&&document.getElementById('toast').textContent.includes('成功')`);
  await adv(0.3);
  await ok("終わると、昼と夜の切り替えが戻る", "!document.getElementById('daynight').hidden&&!document.querySelector('#menu button:nth-child(2)').hidden");
  await picture("9goal", 1.57, 0.4, 7);
}
