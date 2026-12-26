// 町の車を代わってもらって、仲間と4人で乗り、走って降り、離れると町の車に戻る。
import { borrowCar } from "./borrow-car.mjs";
import { paths } from "./paths.mjs";

export const checks = {
  files: [paths.actions, paths.crew, paths.driving, paths.streets, paths.hud, paths.borrow, paths.exit, paths.action],
  suites: [{ name: "borrow" }],
};

export default async function (tools) {
  const { adv, check, down, ev, ok, shot, tap, up } = tools;
  const count = await borrowCar(tools);
  await tap("KeyF", "f");
  await ev(`(()=>{const s=game.lending.spare;const [p]=s.exits();game.characters[game.active].position.set(p.x,0,p.z)})()`);
  await adv(0.5);
  await ok("借りた車のそばでは「車に乗る」になる", "document.getElementById('prompt').textContent.includes('車に乗る')");
  await tap("KeyE", "e");
  await adv(1);
  await ok("借りた車に、仲間と4人で乗れる", "game.cars[game.driving]===game.lending.spare&&game.characters.every(c=>c.riding)");
  await ok("借りた車に乗っている間は、4人の姿が見えない", "game.characters.every(c=>!c.object.visible)");
  const from = await ev("({...game.lending.spare.state})");
  await down("KeyW", "w");
  await adv(1.2);
  await up("KeyW", "w");
  await shot("4drive");
  const moved = await ev(`Math.hypot(game.lending.spare.state.x-(${from.x}),game.lending.spare.state.z-(${from.z}))`);
  check("借りた車を運転できる", moved > 1, `${moved}`);
  await tap("KeyE", "e");
  await adv(3);
  await ok("降りた4人は、物、車、住人に埋まらない", `(()=>{const body=0.35;
    const solids=[...game.obstacles,...game.cars.flatMap(c=>c.circles),...game.lending.circles,
      ...game.traffic.circles,...game.villagers.circles];
    const gap=(p,o)=>'r' in o?Math.hypot(p.x-o.x,p.z-o.z)-o.r:Math.hypot(Math.max(o.minX-p.x,0,p.x-o.maxX),Math.max(o.minZ-p.z,0,p.z-o.maxZ));
    return game.driving<0&&game.characters.every(c=>!c.riding&&solids.every(o=>gap(c.position,o)>body))})()`);
  await ok("降りると、4人の姿が見える", "game.characters.every(c=>c.object.visible)");
  await shot("5off");
  await ev("(()=>{const s=game.lending.spare.state;game.characters[game.active].position.set(s.x>game.area.center.x?s.x-25:s.x+25,0,s.z)})()");
  await adv(1);
  await ok("20m以上離れると車を返し、町を走る車が元の台数に戻る", `!game.lending.loan&&game.traffic.cars.length===${count}`);
}
