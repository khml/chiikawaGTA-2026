// プロペラを、キー（PC）かタッチ（スマートフォン）の操作で買って、飛んで、下りる。
// #limits を付けて開くと使えない場面を、#to= を付けて開くと、4mの高さから描く三角形を budget と同じ基準で測る。
import budget from "./budget.mjs";
import { createPilot } from "./pilot.mjs";
import { paths } from "./paths.mjs";
import { byScreen, PHONES, SCREENS } from "./screens.mjs";
import { townAreas } from "./areas.mjs";

export const checks = {
  files: [paths.areas, paths.areaSizes, paths.walls, paths.drawing, paths.settling, paths.frames, paths.camera,
    paths.character, paths.actions, paths.crew, paths.onFoot, paths.shopping, paths.flying, paths.talents],
  // 高い所からは遠くまで映るので、描く量はリリース前にエリアごとに測る。
  releaseOnly: ({ name }) => name.startsWith("fly-sky-"),
  suites: [
    ...["", "#limits"].flatMap((hash) => byScreen("fly", [undefined, PHONES[0], PHONES[2]], {
      prefix: hash ? "fly-limits" : "fly", hash,
    })),
    ...townAreas.flatMap(({ id }) => byScreen("fly", [undefined, ...SCREENS], {
      prefix: `fly-sky-${id}`, hash: `#to=${id}`,
    })),
  ],
};

const HEIGHT = "game.characters[game.active].position.y";
const FLYING = "Boolean(game.flight.flyer)";

/** 飛ぶ高さに保ったまま budget に測らせる。見る場所は budget が書き換える。 */
async function sky(tools) {
  const { adv, check, ev } = tools;
  await ev("game.shop.owned.add('propeller');game.flight.start(game.characters[0]);game.flight.left=Infinity;game.held.brake=true");
  await adv(2.5);
  await budget(tools);
  check("4mの高さのまま測れている", await ev(`${HEIGHT}===4`), await ev(HEIGHT));
}

export default async function (tools) {
  const { adv, check, ev, middleOf, ok, phone, press, shot, tap, wait } = tools;
  if (await ev("location.hash.startsWith('#to=')")) return sky(tools);
  const limits = await ev("location.hash==='#limits'");
  const pilot = createPilot(tools);
  // 通りがかりの車に押されると、着地の位置の確認が揺れる
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");

  /**
   * 指かマウスで押す。「お店に入る」を指で押した直後は、次のタップが click にならないことがあるので、
   * 人と同じように押し直す。
   */
  async function click(selector, index = 0) {
    await ev(`document.querySelectorAll(${JSON.stringify(selector)})[${index}].scrollIntoView({block:'nearest'})`);
    const [x, y] = await middleOf(selector, index);
    await ev("window.__clicked=false;addEventListener('click',()=>(window.__clicked=true),{capture:true,once:true})");
    for (let i = 0; i < 3 && !(await ev("window.__clicked")); i++) {
      await press([x, y]);
      await wait(300);
    }
    await adv(0.1);
  }
  /** 跳んで、空中で押し直して、押したままにする。 */
  async function takeOff() {
    await pilot.tapJump();
    await adv(0.2);
    await pilot.holdJump(true);
    await adv(0.1);
  }
  async function settle() {
    await pilot.release();
    await pilot.holdJump(false);
    for (let i = 0; i < 30 && (await ev(FLYING)); i++) await adv(0.3);
    await adv(0.3);
  }
  /** 画面の向きに合わせて、to へ向かうキーかスティックを倒す。 */
  async function steer(to, reach, seconds) {
    for (let t = 0; t < seconds; t += 0.1) {
      const s = await pilot.state();
      if (Math.hypot(to.x - s.x, to.z - s.z) < reach) break;
      const turn = Math.atan2(to.x - s.x, to.z - s.z) - s.yaw - Math.PI;
      await pilot.walk(Math.atan2(Math.sin(turn), Math.cos(turn)));
      await adv(0.1);
    }
    await pilot.release();
  }
  const line = () => ev("document.getElementById('flight').hidden?'':document.getElementById('flight').textContent");
  const label = () => ev("document.getElementById('jump').textContent");
  const clear = () => ev(`(()=>{const p=game.characters[game.active].position;
    return game.obstacles.every(o=>'r'in o?Math.hypot(p.x-o.x,p.z-o.z)>o.r+0.34
      :Math.hypot(Math.max(o.minX-p.x,0,p.x-o.maxX),Math.max(o.minZ-p.z,0,p.z-o.maxZ))>0.34)})()`);

  if (limits) {
    // 買うところは別の1本で確かめているので、持っていることにする
    await ev("game.shop.owned.add('propeller')");
    return forbidden();
  }

  await takeOff();
  await adv(0.3);
  check("プロペラを持っていなければ飛べない", !(await ev(FLYING)));
  await settle();

  const counter = await ev("game.areas.find(a=>a.shop).shop");
  const atShop = "!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('お店')";
  await pilot.go(counter, { until: atShop });
  // 400円を依頼でためると長いので、持っていることにする
  await ev("game.board.money=400");
  await pilot.use();
  await adv(0.3);
  await click('#shop-items button[aria-label^="プロペラ"]');
  await ok("お店でプロペラを400円で買える", "game.shop.owned.has('propeller')&&game.board.money===0");
  await shot("shop");
  await ok("買ったあとは、払い直すボタンにならない", "document.querySelector('#shop-items button[aria-label^=\"プロペラ\"]').disabled");
  await click("#shop-close");
  check("飛んでいないときは、時間の表示がない", (await line()) === "");

  const tree = await ev(`(()=>{const p=game.characters[game.active].position;
    return game.obstacles.filter(o=>o.kind==='tree').sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0]})()`);
  await takeOff();
  await ok("空中で押し直すと飛び始める", FLYING);
  await adv(0.3);
  await shot("takeoff");
  await adv(2);
  check("押している間は上がり、4mで止まる", (await ev(HEIGHT)) === 4, await ev(HEIGHT));
  check("飛んでいる間は、残り時間が出る", /^空を飛ぶ 残り\d秒$/.test(await line()), await line());
  check("飛んでいる間は、ジャンプのボタンが「上がる」になる", !phone || (await label()) === "上がる", await label());
  await ok("飛んでいる間は、行動のボタンが出ない", "document.getElementById('prompt').hidden");
  await shot("top");
  // 残り時間と食べ物の効き目が同時に出ても重ならないかを見るので、効き目は直接付ける
  await ev("game.shop.snackLeft=30");
  await adv(0.1);
  const overlaps = await ev(`(()=>{const box=s=>[...document.querySelectorAll(s)].map(e=>e.getBoundingClientRect()).filter(b=>b.width);
    const [mine]=box('#flight');const out=mine.left<0||mine.right>innerWidth||mine.top<0||mine.bottom>innerHeight;
    return (out?['画面の外']:[]).concat(['#snack','#money','#map','#mission-line>span','#mission-detail','#prompt','#buttons button','#menu-button','#turn button','#characters','#toast']
      .filter(s=>box(s).some(b=>b.left<mine.right-1&&b.right>mine.left+1&&b.top<mine.bottom-1&&b.bottom>mine.top+1)))})()`);
  check("残り時間の表示は画面に収まり、ほかの部品と重ならない", overlaps.length === 0, overlaps.join(" "));
  await shot("time");
  await ev("game.shop.snackLeft=0");

  await steer(tree, 0.4, 3.5);
  const toTree = `Math.hypot(game.characters[game.active].position.x-(${tree.x}),game.characters[game.active].position.z-(${tree.z}))`;
  await ok("木の上を越えて行ける", `${FLYING}&&${toTree}<0.6`);
  await shot("over-tree");
  await settle();
  await ok("離すと下りて、地面に着く", `!${FLYING}&&${HEIGHT}===0`);
  check("木の上で下りると、空いた所へ下ろす", await clear());
  await shot("landed");
  check("下りたあとは、使えるようになるまでの時間が出る", /^プロペラ休み \d+秒$/.test(await line()), await line());
  await takeOff();
  check("休みの間は飛べない", !(await ev(FLYING)));
  await settle();
  await adv(10);
  check("10秒たつと、表示が消える", (await line()) === "", await line());

  /** 乗り物、交代、依頼の間。 */
  async function forbidden() {
    const car = await ev("(({x,z})=>({x,z}))(game.cars[0].state)");
    await pilot.go(car, { until: "document.getElementById('prompt').textContent.includes('車に乗る')&&!document.getElementById('prompt').hidden" });
    await takeOff();
    await ok("車のそばで飛ぶと、乗るボタンは出ない", `${FLYING}&&document.getElementById('prompt').hidden`);
    if (!phone) {
      await tap("KeyE", "e");
      await adv(0.1);
      await ok("飛んでいる間は、車に乗れない", "game.driving<0");
    }
    await adv(1);
    await pilot.holdJump(false);
    const flyer = await ev("game.active");
    if (phone) {
      await click("#who-button");
      await click("#who-list button", 1);
    } else await tap("Digit2", "2");
    await adv(1.5);
    await ok("飛んでいる途中で交代すると、飛んでいたキャラは地面に下りる", `!${FLYING}&&game.active!==${flyer}&&game.characters[${flyer}].position.y<0.6`);
    await adv(10);

    /** 依頼の開始の光の手前へ移る。町の中を歩くと長いので、ここだけ位置を書き換える。 */
    async function approach(find) {
      const start = await ev(`game.areas.flatMap(a=>a.missions).find(${find}).start`);
      await ev(`game.characters[game.active].position.set(${start.x + 2.5},0,${start.z})`);
      await adv(1);
      return start;
    }
    async function quit() {
      if (phone) {
        await click("#menu-button");
        await click("#menu button", await ev("[...document.querySelectorAll('#menu button')].findIndex(b=>b.textContent==='依頼をやめる')"));
      } else await click("#quit");
      await adv(0.3);
    }

    const race = await approach("m=>m.title==='旗めぐりレース'");
    await takeOff();
    await steer(race, 0.5, 2);
    await ok("飛んだまま、レースの光に入ると始まる", "game.board.active&&game.board.mission.title==='旗めぐりレース'");
    await adv(2.5);
    await ok("レースが始まると、押していても下りる", `!${FLYING}&&${HEIGHT}===0`);
    await settle();
    await adv(10);
    await takeOff();
    check("レースの間は飛べない", !(await ev(FLYING)));
    await settle();
    await quit();
    await takeOff();
    await ok("依頼をやめると、また飛べる", `!game.board.active&&${FLYING}`);
    await settle();
    await adv(10);

    const errand = await approach("m=>m.title==='おにぎり配達'");
    await steer(errand, 0.5, 4);
    await ok("配達を受けられる", "game.board.active&&game.board.mission.title==='おにぎり配達'");
    const pickup = await ev("(({x,z})=>({x,z}))(game.board.stage.targets[0])");
    // 受け取り場所まで歩くと長いので、手前まで位置を書き換える
    await ev(`game.characters[game.active].position.set(${pickup.x + 2.5},0,${pickup.z})`);
    await adv(1);
    await takeOff();
    await steer(pickup, 1, 2);
    await adv(2.5);
    await ok("飛んだまま荷物を受け取ると、下りる", `Boolean(game.board.stage?.carry)&&!${FLYING}&&${HEIGHT}===0`);
    await settle();
    await adv(10);
    await takeOff();
    check("荷物を運ぶ間は飛べない", !(await ev(FLYING)));
    await settle();
  }
}
