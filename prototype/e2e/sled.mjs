// 山の小屋でそりを借りてすべり、返す。時間を競う依頼を終え、車で3つの台を跳ぶ。
// キー（PC）かタッチの操作で行い、記録が開き直しても残ることを確かめる。
import { COUNTER, COURSES } from "../src/areas/mountain/sled.ts";
import { rampsIn } from "../src/loose.ts";
import { createPilot } from "./pilot.mjs";

export default async function ({ adv, check, cmd, down, ev, go, middleOf, ok, phone, put, reload, shot, up, wait }) {
  const pilot = createPilot({ adv, cmd, down, ev, middleOf, phone, up });
  await ok("山から始まる", "game.area.id==='mountain'");
  const center = await ev("game.area.center");
  const at = ({ x, z }) => ({ x: center.x + x, z: center.z + z });
  const sled = "game.features.get('sled')";
  const shown = "document.getElementById('prompt').textContent";
  await ev("game.clock.set(0);game.views.forEach(v=>v.traffic.cars.length=0)");

  const press = async (selector, index = 0) => {
    const [x, y] = await middleOf(selector, index);
    const touch = (type, touchPoints) => cmd("Input.dispatchTouchEvent", { type, touchPoints });
    if (phone) {
      await touch("touchStart", [{ id: 7, x, y }]);
      await wait(60);
      await touch("touchEnd", []);
    } else {
      for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
    await wait(60);
  };

  /** こぎながら、次の行き先へ曲がる。スマートフォンはスティック、PCはW、A、D。 */
  const steer = async (side) => {
    if (phone) {
      const [x, y] = [80, phone[1] - 120];
      const touch = (type, touchPoints) => cmd("Input.dispatchTouchEvent", { type, touchPoints });
      await touch("touchStart", [{ id: 3, x, y }]);
      await touch("touchMove", [{ id: 3, x: x - side * 40, y: y - 40 }]);
      await adv(0.15);
      return touch("touchEnd", []);
    }
    await down("KeyW", "w");
    if (side) await down(side > 0 ? "KeyA" : "KeyD", side > 0 ? "a" : "d");
    await adv(0.15);
    if (side) await up(side > 0 ? "KeyA" : "KeyD", side > 0 ? "a" : "d");
    await up("KeyW", "w");
  };
  const rideTo = async (points, until) => {
    let next = 0;
    for (let i = 0; i < 300; i++) {
      const state = await ev(`${sled}.sled&&{x:${sled}.sled.x,z:${sled}.sled.z,heading:${sled}.sled.heading}`);
      if (!state) return false;
      const goal = at(points[next]);
      if (next < points.length - 1 && Math.hypot(goal.x - state.x, goal.z - state.z) < 2.4) next++;
      if (await ev(until)) return true;
      const off = Math.atan2(goal.x - state.x, goal.z - state.z) - state.heading;
      const turn = Math.atan2(Math.sin(off), Math.cos(off));
      await steer(Math.abs(turn) < 0.12 ? 0 : Math.sign(turn));
    }
    return false;
  };
  const useButton = async () => {
    await pilot.use();
    await pilot.release();
    await adv(0.2);
  };
  const borrow = async (index) => {
    await go(at(COUNTER).x, at(COUNTER).z);
    await adv(0.3);
    await ok("小屋の前で、そりを借りるを選べる", `${shown}.includes('そりを借りる')`);
    await useButton();
    await ok("そり小屋の画面は、画面に収まり、押す所は40px以上", `(()=>{const s=document.getElementById('sled'),b=s.getBoundingClientRect();return !s.hidden&&b.left>=0&&b.right<=innerWidth+1&&b.top>=0&&b.bottom<=innerHeight+1&&[...s.querySelectorAll('.stack button')].every(x=>x.getBoundingClientRect().height>=40)})()`);
    if (index === 0) await shot("1hut");
    await press("#sled .stack button", index);
    await adv(0.3);
  };

  const money = await ev("game.board.money");
  await borrow(0);
  await ok("そりに乗る", `Boolean(${sled}.sled)&&game.characters[game.active].riding`);
  await shot("2start");
  const easy = COURSES.easy.points;
  await rideTo(easy.slice(1), `${sled}.sled.z>${center.z + 4}`);
  await shot("3slope");
  const reached = await rideTo(easy.slice(2).concat([{ x: -1, z: 24 }]), `${shown}.includes('そりを返す')`);
  check("ふもとまですべって、返却所で返すを選べる", reached, await ev(shown));
  await shot("4return");
  await useButton();
  await ok("返すと歩きに戻る", `!${sled}.sled&&!game.characters[game.active].riding`);
  await ok("ジャンプ台の長さが残る", `${sled}.book.records.jumps.sled[0]>0`);

  await borrow(1);
  await ok("時間を競う依頼が始まる", "game.board.active&&game.board.mission.title.includes('やさしい')");
  await rideTo(easy.slice(1), "!game.board.active");
  await ok("時間内にゴールすると、記録と報酬が残る", `${sled}.book.records.times.easy>0&&${sled}.book.records.times.easy<30`);
  await shot("5goal");
  await useButton();

  for (const [i, ramp] of rampsIn({ id: "mountain", center }).entries()) {
    const [sin, cos] = [Math.sin(ramp.heading), Math.cos(ramp.heading)];
    const from = { x: ramp.x - sin * 4, z: ramp.z - cos * 4 };
    await put(from.x, from.z, ramp.heading);
    await go(from.x + cos * 1.6, from.z - sin * 1.6);
    await adv(0.5);
    await useButton();
    await ok(`${i + 1}番目の台の前で車に乗れる`, "game.driving===0");
    await pilot.drive("gas");
    await adv(1.5);
    if (i === 0) await shot("6jump");
    await adv(0.6);
    await pilot.drive(null);
    await pilot.stop();
    await adv(3);
    await ok(`${i + 1}番目の台で車が跳んだ長さが残る`, `${sled}.book.records.jumps.car[${i}]>0`);
    // 跳んだあとに横転していると、ボタンの役目が「車を起こす」になる
    if (await ev("game.features.get('loose').bodies.get(game.cars[0]).stuck")) await useButton();
    await useButton();
    await ok("車を降りられる", "game.driving===-1");
  }
  const records = await ev(`JSON.stringify(${sled}.book.records)`);
  await reload();
  check("開き直しても記録が残る", (await ev(`JSON.stringify(${sled}.book.records)`)) === records, records);
  check("そりは無料で、時間を競う依頼の報酬で増えるだけ", (await ev("game.board.money")) >= money + COURSES.easy.reward);
}
