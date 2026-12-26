// 大きなキメラのボス戦を、キー（PC）かタッチ（スマートフォン）の操作だけで、受けて、追いかけて、つついて、報酬まで行う。
import { LEVELS } from "../src/quality.ts";
import { createPilot } from "./pilot.mjs";
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.errands, paths.streets, paths.traffic, paths.hunt, paths.boss, paths.quests],
  suites: byScreen("boss", [undefined, PHONES[0]], { hash: "#area=field" }),
};

// budget.mjs と同じ基準。元の草原を6か所から見た平均
const BASELINE = 745_774;
const TITLE = "キメラを追え";
const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** again を付けると、見失う、時間切れ、車が壊れる、のあとでも終えられるかを確かめる。 */
export async function play(tools, { again = false } = {}) {
  const { adv, check, draw, ev, ok, shot } = tools;
  const pilot = createPilot(tools);
  const start = await ev(`game.areas.flatMap(a=>a.missions).find(m=>m.title==='${TITLE}').start`);
  const ask = "!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('依頼をきく')";
  const label = () => ev("document.getElementById('jump').textContent");
  const now = () => ev(`(()=>{const c=game.cars[game.driving]?.state,p=c??game.characters[game.active].position,b=game.board,f=b.play?.foes[0];
    return {x:p.x,z:p.z,heading:c?.heading,speed:c?.speed,yaw:game.view.yaw,driving:Boolean(c),active:b.active,left:b.timeLeft,
      foe:f&&{x:f.x,z:f.z,state:f.state,hp:f.hp,age:f.age},tiredness:b.play?.tiredness}})()`);
  const cars = () => ev("game.cars.map((c,i)=>({i,x:c.state.x,z:c.state.z,broken:c.damage.amount>=100}))");
  const drawn = [];

  /** いちばん近い、壊れていない車に歩いて乗る。 */
  async function board() {
    const me = await now();
    const [car] = (await cars()).filter(({ broken }) => !broken).sort((a, b) => gap(a, me) - gap(b, me));
    await pilot.go(car, { until: "!document.getElementById('prompt').hidden&&/乗る|のる/.test(document.getElementById('prompt').textContent)" });
    await pilot.use();
    await adv(0.3);
    return ev("game.driving>=0");
  }

  async function getOut() {
    await pilot.stop();
    await pilot.use();
    await adv(0.3);
  }

  /** キメラの通った跡をたどって追う。まっすぐ向かうと、曲がり角で道ばたの物に当たる。 */
  async function chase(until, seconds = 150) {
    const trail = [];
    const stuck = { x: Infinity, z: 0 };
    for (let t = 0, tick = 1; t < seconds; t += 0.1, tick++) {
      const me = await now();
      if (!me.foe || until(me)) {
        await pilot.release();
        return t;
      }
      const last = trail.at(-1);
      if (last && gap(last, me.foe) > 6) trail.length = 0;
      if (!last || gap(last, me.foe) > 0.4) trail.push(me.foe);
      if (gap(me, me.foe) > 13 || !me.driving) {
        await pilot.go(me.foe, { reach: 9, seconds: 4 });
        trail.length = 0;
        continue;
      }
      while (trail.length > 1 && gap(trail[0], me) < 3.2) trail.shift();
      const error = turnTo(me.heading, Math.atan2(trail[0].x - me.x, trail[0].z - me.z));
      if (tick % 20 === 0) {
        if (gap(stuck, me) < 0.6 && gap(me, me.foe) > 5) {
          await pilot.drive("back", -Math.sign(error), me.speed);
          await adv(1);
          continue;
        }
        Object.assign(stuck, { x: me.x, z: me.z });
      }
      const rush = gap(me, me.foe) < 4 ? 3 : Math.abs(error) < 0.35 ? 8 : Math.abs(error) < 1.2 ? 3.5 : 2;
      await pilot.drive(me.speed < rush ? "gas" : me.speed > rush + 1.5 ? "brake" : null,
        Math.abs(error) > 0.06 ? Math.sign(error) * Math.min(1, Math.abs(error) / 0.3) : 0, me.speed);
      await adv(0.1);
      if (me.foe.state === "run" && tick % 40 === 0) {
        await draw();
        drawn.push((await ev("game.drawn.triangles")) / BASELINE);
      }
    }
    await pilot.release();
    return null;
  }

  const tired = ({ foe }) => foe.state === "tired";

  /** 止まったキメラのそばまで行き、降りてつつく。倒しきれなければ false。 */
  async function poke() {
    if ((await now()).driving) await getOut();
    let shown = false;
    for (let t = 0; t < 25; t += 0.1) {
      const me = await now();
      if (!me.active || ["dizzy", "flee"].includes(me.foe.state)) break;
      if (me.foe.state === "run") return false;
      const turn = turnTo(me.yaw + Math.PI, Math.atan2(me.foe.x - me.x, me.foe.z - me.z));
      const close = gap(me, me.foe) < 2.6;
      await pilot.walk(close ? null : turn);
      if (close) {
        if (!shown) {
          shown = true;
          check("止まったキメラのそばでは、ジャンプのボタンが「つつく」に替わる", (await label()) === "つつく", await label());
          await shot("4tired");
        }
        await pilot.tapJump();
      }
      await adv(0.1);
    }
    await pilot.release();
    return true;
  }

  // 影が切れると少なく数えるので、budget.mjs と同じく、影を付けたまま固定する
  await ev(`game.quality.level=${LEVELS.length - 1};game.quality.apply(${JSON.stringify(LEVELS[0])})`);
  // 討伐を3回終えた所から始める。討伐そのものは hunt.mjs で確かめる
  await ok("討伐を終えるまでは、キメラの依頼が出ない", `game.board.questOf('explorer').title!=='${TITLE}'`);
  await ev(`(()=>{const b=game.board;b.finished.set('怖いやつの討伐',3);b.offers.get('explorer').turn=1})()`);
  await pilot.go(start, { until: ask });
  await pilot.use();
  await adv(0.3);
  await ok("探検家から、キメラの依頼を受けられる", `game.board.active&&game.board.mission.title==='${TITLE}'`);
  await shot("1start");
  check("歩いて車に乗れる", await board());
  const plaza = await ev("game.board.stage.targets[0]");
  const arrived = await pilot.go(plaza, { until: "Boolean(game.board.play)", seconds: 200, lane: true });
  check("時間内に、車で森の広場へ着ける", arrived, JSON.stringify(await now()));
  await adv(0.6);
  await ok("広場で、キメラが出る", "game.board.play?.foes[0].look==='chimera'");
  const fit = await ev("(()=>{const e=document.getElementById('mission-next');return !e.getClientRects().length||e.scrollWidth<=e.clientWidth+1})()");
  check("依頼の1行の案内が、途中で切れない", fit);
  const { foe: born, ...me } = await now();
  check("キメラが車に重ならずに現れる", gap(born, me) > 5, `${gap(born, me).toFixed(1)}m`);
  await draw();
  await shot("2appear");
  console.log(`  広場に着いた時の残り${(await now()).left.toFixed(0)}秒`);
  const money = await ev("game.board.money");

  if (again) {
    // 見失って、戻ってくるのを待つ
    await chase(({ tiredness }) => tiredness > 0.2);
    await pilot.stop();
    let far = 0;
    let back = false;
    for (let t = 0; t < 60 && !back; t += 0.2) {
      const { foe, ...me } = await now();
      far = Math.max(far, gap(foe, me));
      back = far > 24 && gap(foe, me) < 18;
      await adv(0.2);
    }
    check("車を止めて見失っても、近くに戻ってくる", back, `最も離れて${far.toFixed(0)}m`);
    // 残り時間だけを縮める。待つと4分かかる
    await ev("game.board.timeLeft=0.1");
    await adv(0.3);
    await ok("時間切れになっても、お金が減らず、時間が戻って続けられる", `game.board.active&&game.board.money===${money}&&game.board.timeLeft>200`);
    // 途中で車が傷みきったとき
    await ev("(()=>{const c=game.cars[game.driving];c.damage.amount=99.9})()");
    await ev("game.cars[game.driving].damage.amount=100");
    await adv(0.5);
    if ((await now()).driving) await getOut();
    check("車が壊れても、別の車に乗り換えて続けられる", (await board()) && (await now()).active, JSON.stringify(await cars()));
  }

  const seconds = await chase(tired, 200);
  check("近くを走り続けると、疲れて止まる", seconds !== null, JSON.stringify(await now()));
  console.log(`  疲れるまで${seconds?.toFixed(0)}秒、残り${(await now()).left.toFixed(0)}秒`);
  // 着くまでに走り出したら、人と同じように、もう一度追う
  for (let i = 0; i < 3 && !(await poke()); i++) {
    await board();
    await chase(tired);
  }
  await adv(0.8);
  await draw();
  await shot("5dizzy");
  for (let t = 0; t < 8 && (await now()).active; t += 0.2) {
    await adv(0.2);
    if (await ev("Boolean(game.board.play?.nut)")) await shot("6nut");
  }
  await ok("操作だけで追い払って、お金と木の実の置物をもらえる",
    `!game.board.active&&game.board.money>=${money + 800}&&game.shop.owned.has('acorn')&&document.getElementById('toast').textContent.includes('成功')`);
  await shot("7end");
  check("終わると、ジャンプのボタンに戻る", (await label()) === "ジャンプ");
  const ratio = drawn.reduce((sum, n) => sum + n, 0) / drawn.length;
  check(`追いかけている間に描く三角形が、平均で元の草原の1.2倍以下（${ratio.toFixed(2)}倍、${drawn.length}場面）`, ratio <= 1.2);
  console.log(`  描く三角形: 平均${ratio.toFixed(2)}倍、最大${Math.max(...drawn).toFixed(2)}倍`);
}

export default (tools) => play(tools);
