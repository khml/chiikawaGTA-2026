// 大通りの走り、信号、タイムトライアルを、キー（PC）かスティック（スマートフォン）で確かめる。
import { createPilot } from "./pilot.mjs";
import { TIME_TRIAL } from "../src/areas/meadow/time-trial.ts";
import { meadow } from "../src/areas/meadow/area.ts";
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.areaSizes, paths.layout, paths.drawer, paths.sheet, paths.driving, paths.screens, paths.streets,
    paths.boulevard, paths.road],
  suites: byScreen("boulevard", [undefined, PHONES[0]]),
};

const { from, to } = meadow.outskirts.reserved.boulevard;
// 町の車とバスは中央寄りの線を走るので、ぶつからない外側の車線から走り始める。東向きの左は北
const OUTER = from.z - 3.75;
const EAST = Math.PI / 2;

export default async function (tools) {
  const { adv, check, ev, go, ok, put, shot, together } = tools;
  const pilot = createPilot(tools);
  const car = "game.cars[0].state";
  await together();

  const junction = await ev("game.areas[0].nodes.north");
  await go(junction.x - 8, junction.z + 8);
  // バスがいると町の車が信号と関係なく止まりうるので、バスの走らない西向きの車線に置く
  await ev(`(()=>{const t=game.views[0].traffic;t.cars.length=1;const car=t.cars[0];t.release(car);
    window.__lane=t.lanes.find(l=>l.from==='lane-north'&&l.to==='north');t.putOn(car,__lane);
    car.travelled=__lane.length-__lane.stop-5;t.place(car);t.time=11})()`);
  const signalled = "game.views[0].traffic.cars[0]";
  await adv(6);
  await shot("0red");
  await ok("町の車は、赤のあいだは停止線の手前で止まる",
    `${signalled}.speed===0&&${signalled}.route[0]===__lane&&${signalled}.travelled<=__lane.length-__lane.stop+.1
      &&${signalled}.travelled>__lane.length-__lane.stop-1.5`);
  // 時計は11秒から6秒進んでいる。次の大通りの青は21秒から
  await adv(6.5);
  await ok("町の車は、青になると交差点へ進む",
    `${signalled}.route[0]!==__lane||${signalled}.travelled>__lane.length-__lane.stop+1`);
  await ev("game.views[0].traffic.cars.length=0");

  /** 車を置いて、歩いて隣に立った状態から乗る。 */
  const board = async (x, z, heading) => {
    await put(x, z, heading);
    await go(x - Math.cos(heading) * 1.4, z + Math.sin(heading) * 1.4);
    await adv(0.3);
    await pilot.use();
    await adv(0.8);
  };
  /** アクセルを入れたまま、条件を満たすまで進め、その間の最高速を返す。 */
  const floorIt = async (until) => {
    await pilot.drive("gas");
    const top = await ev(`(()=>{let top=0;for(let i=0;i<150&&!(${until});i++){game.advance(0.1);top=Math.max(top,${car}.speed)}return top})()`);
    await pilot.release();
    return top;
  };

  const narrow = meadow.roadside("E", "F", 0.1);
  await board(narrow.x, narrow.z, narrow.heading);
  await ev("window.__since=0");
  const slow = await floorIt("++__since>20");
  await pilot.stop();

  await ev(`Object.assign(${car},{x:${from.x + 1},z:${OUTER},heading:${EAST},speed:0,steer:0})`);
  await adv(0.2);
  const fast = await floorIt(`${car}.x>${to.x - 1}`);
  const end = await ev(`({driving:game.driving,x:${car}.x,z:${car}.z,heading:${car}.heading})`);
  check("大通りを西の端から東の端まで走り抜けられる",
    end.driving === 0 && end.x > to.x - 1 && Math.abs(end.z - from.z) < 5, JSON.stringify(end));
  await shot("1end");
  check("大通りでは、細い道より最高速が出る", fast > slow * 1.3, `大通り${fast.toFixed(1)}、細い道${slow.toFixed(1)}`);
  await pilot.stop();
  await pilot.use();
  await adv(1);

  const money = await ev("game.board.money");
  await ev(`game.board.choose(game.area.missions.find(m=>m.title==='${TIME_TRIAL.title}'))`);
  const { start } = TIME_TRIAL;
  await go(start.x, start.z - 3);
  await adv(0.2);
  await put(start.x, OUTER, EAST);
  await go(start.x, start.z);
  await adv(0.3);
  await ok("開始の光に入ると、タイムトライアルが始まる",
    `game.board.active&&game.board.mission.title==='${TIME_TRIAL.title}'`);
  await pilot.use();
  await adv(0.8);
  let passed = 0;
  for (const { x, z } of TIME_TRIAL.stages[0].targets) {
    const next = `game.board.active&&game.board.targets[0].x===${x}&&game.board.targets[0].z===${z}`;
    if (!(await ev(next)) || !(await pilot.go({ x, z }, { until: `!(${next})`, lane: true, seconds: 40 }))) break;
    passed++;
    if (passed === 2) await shot("2turn");
  }
  const result = await ev(`({active:game.board.active,money:game.board.money,left:game.board.timeLeft,
    toast:document.getElementById('toast').textContent})`);
  check("印を順に通って時間内に戻ると、タイムと報酬がもらえる",
    passed === TIME_TRIAL.stages[0].targets.length && !result.active && result.money >= money + TIME_TRIAL.reward
      && result.toast.includes("タイム"), JSON.stringify({ passed, ...result }));
  await shot("3goal");
}
