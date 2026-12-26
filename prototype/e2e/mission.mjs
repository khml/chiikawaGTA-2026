// ミッションの開始から報酬まで。配達は実際のキー操作で運転する。
import { door } from "./spots.mjs";
import { meadow } from "../src/areas/meadow/area.ts";
import { TIME_TRIAL as trial } from "../src/areas/meadow/time-trial.ts";
import { paths } from "./paths.mjs";

export const checks = {
  files: [paths.spots, paths.layout, paths.walls, paths.frames, paths.character, paths.actions, paths.crew,
    paths.driving, paths.errands, paths.hud, paths.haul, paths.missions, paths.walkFeel, paths.physics,
    paths.terrain, paths.meal, paths.guide, paths.flying, paths.talents, paths.map],
  quick: true,
  suites: [{ name: "mission" }],
};

const { missions: MISSIONS, roadside } = meadow;

export default async function ({ adv, down, ev, go, ok, put, shot, tap, together, up }) {
  await together();

  await ok(
    "起動直後は最初の依頼を案内する",
    "document.getElementById('mission-title').textContent.includes('おにぎり配達')&&!game.board.active",
  );

  await go(0.6, 3.8);
  await adv(0.1);
  await ok("黄色い光に入ると始まる", "game.board.active&&!document.getElementById('timer').hidden");
  await go(door.x, door.z);
  await adv(0.2);
  await tap("KeyE", "e");
  await adv(1);
  await ok("ミッション中に乗車できる", "game.driving===0");
  const steer = `(tx,tz)=>{const s=game.cars[0].state;const want=Math.atan2(tx-s.x,tz-s.z);return Math.atan2(Math.sin(want-s.heading),Math.cos(want-s.heading))}`;
  const driveTo = async (pts, limit) => {
    let used = 0;
    let l = 0,
      r = 0,
      w = 0;
    for (const [wi, [x, zz]] of pts.entries()) {
      while (used < limit) {
        const [d, e, sp] = await ev(
          `(()=>{const s=game.cars[0].state;return [Math.hypot(${x}-s.x,${zz}-s.z),(${steer})(${x},${zz}),s.speed]})()`,
        );
        if (d < (wi === pts.length - 1 ? 1.7 : 2.6)) break;
        const nl = e > 0.08,
          nr = e < -0.08,
          nw = !(Math.abs(e) > 0.5 && sp > 3.5) && !(d < 7 && sp > 4.5);
        if (nl != l) {
          await (nl ? down : up)("KeyA", "a");
          l = nl;
        }
        if (nr != r) {
          await (nr ? down : up)("KeyD", "d");
          r = nr;
        }
        if (nw != w) {
          await (nw ? down : up)("KeyW", "w");
          w = nw;
        }
        await adv(0.1);
        used += 0.1;
      }
    }
    await up("KeyA", "a");
    await up("KeyD", "d");
    await up("KeyW", "w");
  };
  const r0 = roadside("E", "F", 0.1);
  const pts = (a, b, s = 0, e = 1, l = -0.0) =>
    Array.from({ length: 6 }, (_, i) => {
      const p = roadside(a, b, s + ((e - s) * (i + 0.5)) / 6, l);
      return [p.x, p.z];
    });
  await ev("game.traffic.cars.length=0");
  const g1 = MISSIONS[0].stages[0].targets[0],
    g2 = MISSIONS[0].stages[1].targets[0];
  await put(r0.x, r0.z, r0.heading);
  await driveTo([...pts("E", "F", 0.15, 0.42), [g1.x, g1.z]], 15);
  await ok("運転してお店で受け取れる", "game.board.stageIndex===1");
  await ok("荷物を運んでいる表示が出る", "document.getElementById('mission-text').textContent.includes('届けよう')");
  await shot("3carry");
  await driveTo(
    [...pts("E", "F", 0.55, 0.95), ...pts("F", "C"), ...pts("C", "B"), ...pts("B", "A", 0, 0.8), [g2.x, g2.z]],
    50,
  );

  await ok("制限時間内に届けて報酬をもらえる", "game.board.money>100&&game.board.index===1");
  await ok("次の依頼に切り替わる", "document.getElementById('mission-title').textContent.includes('お花')");
  // 周は終えた数で決まるので、飛ばした依頼も終えたことにする
  await ev("game.board.index=2;game.board.done=2;game.board.wait()");
  await down("Space", " ");
  await adv(1);
  await up("Space", " ");
  await tap("KeyE", "e");
  await adv(0.5);
  await ok("降りられる", "game.driving===-1");
  await go(11, 16);
  // 撮る間はゲームが進まないので、カメラが追いつくまで先に進める
  await adv(1);
  await shot("5weed");
  const wd = MISSIONS[2].stages[0].targets.map((t) => [t.x, t.z]);
  // 操作中のちいかわは、近くの草をもう1本いっしょに抜く
  await go(...wd[0]);
  await adv(0.05);
  await ok("ちいかわは草を2本まとめて抜く", "game.board.remaining.length===6");
  for (const [x, zz] of wd.slice(1)) {
    await go(x, zz);
    await adv(0.05);
  }
  await ok("草むしりを終えると、1周の残りの4件目を案内する", "game.board.index===3&&game.board.round===0");
  // 開始の光は、外にいるところを一度見てからでないと始まらない。車道に立たせないよう、歩道の上で出入りする
  const aside = [trial.start.x + 6, trial.start.z];
  await go(...aside);
  await adv(0.1);
  await go(trial.start.x, trial.start.z);
  await adv(0.1);
  await ok("4件目は、大通りの開始の光で始まる", `game.board.active&&game.board.mission.title==='${trial.title}'`);
  await go(...aside);
  await adv(trial.seconds + 1);
  await ok(
    "時間切れで失敗する",
    "!game.board.active&&document.getElementById('toast').textContent.includes('時間切れ')",
  );
}
