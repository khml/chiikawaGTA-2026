// 広げた野原で、牧場の動物と触れ合い、花の迷路を歩いて抜け、途中で外へ出るまでを、画面の操作（PCはキー、スマートフォンはタッチ）で行う。
// あわせて、付いてくる仲間、車と迷路の入口、風車、記録の残り方、昼と夜の眺めを確かめる。
import { MAZE_COLUMNS, MAZE_ROWS, CELL, insideMaze } from "../src/areas/field/maze.ts";
import { MAZE, PEN } from "../src/areas/field/wide-plan.ts";
import { BODY_RADIUS, resolvePosition, square } from "../src/movement.ts";
import { createPilot } from "./pilot.mjs";

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** 入口から出口まで、通れる升を順にたどる点（野原の中心からの位置）。 */
function wayThrough() {
  const at = (c, r) => ({ x: MAZE.rect.minX + (c + 0.5) * CELL, z: MAZE.rect.minZ + (r + 0.5) * CELL });
  const cellOf = ({ x, z }) => [Math.floor((x - MAZE.rect.minX) / CELL), Math.floor((z - MAZE.rect.minZ) / CELL)];
  const open = (a, b) => [0.25, 0.5, 0.75].every((t) => {
    const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    return gap(p, resolvePosition(p, MAZE.walls, [square(200)], BODY_RADIUS)) < 1e-6;
  });
  const [sc, sr] = cellOf({ x: MAZE.entrance.at.x + 0.5, z: MAZE.entrance.at.z });
  const [gc, gr] = cellOf({ x: MAZE.exit.at.x - 0.5, z: MAZE.exit.at.z });
  const from = new Map([[`${sc},${sr}`, null]]);
  const queue = [[sc, sr]];
  for (const [c, r] of queue) {
    for (const [a, b] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) {
      if (a < 0 || b < 0 || a >= MAZE_COLUMNS || b >= MAZE_ROWS || from.has(`${a},${b}`) || !open(at(c, r), at(a, b))) continue;
      from.set(`${a},${b}`, [c, r]);
      queue.push([a, b]);
    }
  }
  const path = [];
  for (let cell = [gc, gr]; cell; cell = from.get(`${cell[0]},${cell[1]}`)) path.unshift(at(...cell));
  return [MAZE.entrance.at, ...path, MAZE.exit.at, MAZE.exit.outside];
}

export default async function (tools) {
  const { adv, check, cmd, ev, go, middleOf, ok, phone, reload, shot, tap, together, wait } = tools;
  const pilot = createPilot(tools);
  const field = "game.features.get('field-play')";
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  await together();
  const center = await ev("game.area.center");
  const world = ({ x, z }) => ({ x: x + center.x, z: z + center.z });
  const local = ({ x, z }) => ({ x: x - center.x, z: z - center.z });
  const here = () => ev("(({x,z})=>({x,z}))(game.characters[game.active].position)");
  const friends = () => ev("game.characters.filter((c,i)=>i!==game.active&&c.object.visible).map(({position:{x,z}})=>({x,z}))");
  const label = (id) => ev(`document.getElementById('${id}').textContent`);
  const press = async (selector) => {
    const [x, y] = await middleOf(selector);
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 7, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(60);
  };
  const act = async () => {
    if (phone) await press("#prompt");
    else await tap("KeyE", "e");
    await adv(0.2);
  };
  const jump = async () => {
    if (phone) await press("#jump");
    else await tap("Space", " ");
    await adv(0.2);
  };
  const look = async (p, yaw, pitch = 0.45, distance = 9) => {
    const q = world(p);
    await go(q.x, q.z);
    await ev(`Object.assign(game.view,{yaw:${yaw},pitch:${pitch},distance:${distance},target:null})`);
    await adv(0.6);
  };
  const beside = async (index) => {
    const a = await ev(`(({x,z})=>({x,z}))(${field}.ranch.animals[${index}])`);
    const q = world({ x: a.x - 1.1, z: a.z });
    await go(q.x, q.z);
    await adv(0.3);
  };

  // 牧場
  await look({ x: (PEN.minX + PEN.maxX) / 2 - 3, z: 0 }, -Math.PI / 2);
  await beside(0);
  check("動物のそばで「なでる」が出る", (await label("prompt")).includes("なでる"), await label("prompt"));
  check("ジャンプのボタンが「草をあげる」になる", (await label("jump")) === "草をあげる", await label("jump"));
  await act();
  await ok("なでると動物が喜ぶ", `${field}.ranch.animals.some(a=>a.mood==='happy')`);
  await adv(3.5);
  await beside(1);
  await jump();
  await ok("草をあげると動物が食べる", `${field}.ranch.animals.some(a=>a.mood==='eating')`);
  await shot("ranch-day");

  // 迷路を歩いて抜ける
  const start = world({ x: MAZE.entrance.outside.x - 1, z: MAZE.entrance.outside.z });
  await look(local(start), -Math.PI / 2, 0.75, 9);
  await adv(3);
  const way = wayThrough().map(world);
  for (const [i, p] of way.slice(0, 4).entries()) check(`迷路の中へ歩ける（${i}）`, await pilot.go(p, { reach: 0.45 }));
  await adv(1);
  await ok("入ると時間を計る", `${field}.run.running&&!document.getElementById('maze-status').hidden`);
  let others = await friends();
  check("仲間は迷路の外で待つ", others.length > 0 && others.every((p) => !insideMaze(MAZE, local(p)) && gap(local(p), MAZE.entrance.outside) < 4), JSON.stringify(others.map(local)));
  await shot("maze-inside-day");
  await jump();
  await ok("ジャンプを1回押しても、外へ出されず、時間を計り続ける", `${field}.run.running`);
  check("ボタンが「本当に出る」になる", (await label("jump")) === "本当に出る", await label("jump"));
  await adv(4);
  for (const p of way.slice(4)) await pilot.go(p, { reach: 0.45 });
  await pilot.stop();
  await adv(0.3);
  await ok("出口まで抜けると記録が残る", `${field}.book.best>0&&!${field}.run.running`);
  const best = await ev(`${field}.book.best`);
  await shot("maze-goal");
  await pilot.go(world({ x: MAZE.exit.outside.x + 9, z: MAZE.exit.outside.z }), { reach: 1 });
  await pilot.stop();
  await adv(2);
  others = await friends();
  const me = await here();
  check("抜けたあと、仲間が追いつく", others.every((p) => gap(p, me) < 6 && !insideMaze(MAZE, local(p))), JSON.stringify(others.map((p) => gap(p, me))));

  // 途中でやめる
  await look(local(start), -Math.PI / 2, 0.75, 9);
  await adv(2);
  for (const p of way.slice(0, 4)) await pilot.go(p, { reach: 0.45 });
  await pilot.stop();
  await jump();
  await adv(1);
  await jump();
  await adv(0.3);
  const out = local(await here());
  check("押し直すと入口の外へ出られる", !insideMaze(MAZE, out) && gap(out, MAZE.entrance.outside) < 1.5, JSON.stringify(out));
  await ok("やめた回は記録にしない", `!${field}.run.running&&${field}.book.best===${best}`);

  // 車は入口に入れない
  const gate = world(MAZE.entrance.at);
  await ev(`Object.assign(game.cars[0].state,{x:${gate.x - 4},z:${gate.z},heading:${Math.PI / 2},speed:0,steer:0})`);
  await go(gate.x - 4, gate.z + 1.4);
  await adv(0.3);
  await act();
  await adv(0.8);
  await ok("車に乗れる", "game.driving===0");
  await pilot.drive("gas");
  await adv(3);
  await pilot.release();
  const car = await ev("(({x})=>({x}))(game.cars[0].state)");
  check("車の鼻先は入口に入らない", car.x + 1.4 < gate.x + 0.7, `${car.x - gate.x}`);
  await shot("maze-car");
  await act();
  await adv(1);

  // 風車と眺め
  await ev("game.features.get('weather').set('rain')");
  await look({ x: -6, z: -15 }, 0, 0.35, 10);
  await adv(12);
  const sails = "game.views.find(v=>v.area.id==='field').detail.userData.sails";
  await ok("風車の羽は天気に合わせて回る", `${sails}.length===1&&${field}.windmill.speed>1&&${sails}[0].rotation.z===${field}.windmill.angle`);
  await ev("game.features.get('weather').set('sunny')");
  for (const [time, clock] of [["day", 0], ["night", 300]]) {
    await ev(`game.clock.set(${clock})`);
    await look({ x: 8, z: 22 }, -0.75, 0.65, 14);
    await shot(`maze-${time}`);
    await look({ x: 24, z: 3 }, -Math.PI / 2, 0.5, 12);
    await shot(`pen-${time}`);
    await look({ x: -33, z: -6 }, 0.9, 0.35, 11);
    await shot(`west-${time}`);
  }

  await reload();
  await adv(0.3);
  await ok("開き直しても、いちばんの記録が残る", `${field}.book.best===${best}`);
}
