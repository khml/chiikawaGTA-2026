// 停留所で待って乗り、景色を見ながら進み、別の停留所で降りる。早送りと、依頼の間の扱いも見る。
import { meadow } from "../src/areas/meadow/area.js";

export default async function ({ adv, cmd, draw, ev, go, middleOf, ok, phone, reload, shot, tap, together }) {
  const stops = meadow.outskirts.reserved.busStops;
  /** スマートフォンは指で、PCはマウスで押す。 */
  const press = async (selector) => {
    await ev(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: "center" })`);
    const [x, y] = await middleOf(selector);
    if (phone) {
      await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
    await adv(0.2);
  };
  const action = async () => {
    if (phone) await press("#prompt");
    else await tap("KeyE", "e");
    await adv(0.2);
  };
  const choose = (text) => ev(`[...document.querySelectorAll('#bus button')].find((b) => b.textContent === ${JSON.stringify(text)}).click()`);
  const label = "document.getElementById('prompt').textContent";
  const bus = "game.features.get('bus').bus";
  /** 条件を満たすまで、ゲームの時間を進める。 */
  const until = async (condition) => {
    for (let i = 0; i < 150 && !(await ev(condition)); i++) await adv(1);
  };
  const free = `game.characters.every((c) => game.obstacles.every((o) => o.r === undefined
    || Math.hypot(c.position.x - o.x, c.position.z - o.z) > o.r + 0.3))`;

  await together();
  await go(stops[1].x, stops[1].z);
  await adv(0.5);
  await ok("停留所で、来るまでの時間が出る", `/バス停（あと\\d+秒）/.test(${label})`);
  await until(`${bus}.at === 1`);
  await ok("バスが着くと「バスに乗る」になる", `${label}.includes('バスに乗る')`);
  await draw();
  await shot("0stop");
  await action();
  await adv(1);
  await ok("仲間も一緒に乗る", "game.characters.every((c) => c.riding)");
  await until(`${bus}.at === null`);
  await adv(3);
  await ok("走っている間は、次の停留所の名前が出る", `${label}.includes('次は${stops[2].name}')`);
  await draw();
  await shot("1riding");
  if (phone) await ev("document.querySelectorAll('button').forEach((b) => b.textContent === '写真を撮る' && b.click())");
  else await tap("KeyP", "p");
  await adv(0.2);
  await ok("乗っている間は、写真の画面を開かない", "document.getElementById('photo').hidden");
  await action();
  await ok("行き先の画面が、左右と上下にはみ出さず、押す所は40px以上", `(()=>{const panel=document.getElementById('bus');const box=panel.getBoundingClientRect();
    return !panel.hidden&&box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight+.5&&panel.scrollWidth<=panel.clientWidth
      &&[...panel.querySelectorAll('button')].every(b=>{const r=b.getBoundingClientRect();return r.width>=40&&r.height>=39.5})})()`);
  await shot("2sheet");
  await choose(`次の${stops[2].name}で降りる`);
  await until("game.characters.every((c) => !c.riding)");
  await ok("別の停留所で、4人そろって降りる", `game.characters.every((c) => Math.hypot(c.position.x - (${stops[2].x}), c.position.z - (${stops[2].z})) < 3)`);
  await ok("降りた所は、物の中ではない", free);
  await draw();
  await shot("3off");

  await until(`${bus}.at !== 2`);
  await action();
  await choose(`${stops[4].name}まで早送り`);
  await adv(0.5);
  await ok("早送りすると、選んだ停留所の前にいる",
    `Math.hypot(game.characters[game.active].position.x - (${stops[4].x}), game.characters[game.active].position.z - (${stops[4].z})) < 3 && ${bus}.at === 4`);

  const start = await ev("game.board.mission.start");
  await go(start.x, start.z);
  await adv(0.3);
  await go(stops[4].x, stops[4].z);
  await adv(0.3);
  await action();
  await ok("依頼の間も、乗れる", "game.board.active && game.characters[game.active].riding");
  await until(`${bus}.at === null`);
  await action();
  await ok("依頼の間は、早送りが押せない", `[...document.querySelectorAll('#bus .stack button')].filter((b) => b.textContent.includes('早送り')).every((b) => b.disabled)
    && !document.getElementById('bus').hidden`);
  await press("#bus header button");
  await reload();
  await adv(0.5);
  await press("#resume .stack button");
  await adv(0.5);
  await ok("乗っている間に開き直すと、乗った停留所で歩ける状態から続く", `game.board.active && game.characters.every((c) => !c.riding)
    && Math.hypot(game.characters[game.active].position.x - (${stops[4].x}), game.characters[game.active].position.z - (${stops[4].z})) < 3 && ${free}`);
}
