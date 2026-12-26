// 視点に触れず、左手のスティックだけで町を歩き、車で走る。
import { createPilot } from "./pilot.mjs";
import { meadow } from "../src/areas/meadow/area.ts";
import { paths } from "./paths.mjs";
import { PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.walls, paths.frames, paths.camera, paths.drawer, paths.actions, paths.driving, paths.walkFeel,
    paths.driveFeel, paths.touch],
  suites: [PHONES[0], PHONES[2]].map((phone) => ({ name: `one-hand-${phone.join("x")}`, file: "one-hand", phone })),
};

const { nodes, shop } = meadow;
// 後ろから見えていれば、行き先を見ながら進める
const BEHIND = Math.PI / 3;
const off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export default async function (tools) {
  const { adv, check, ev, ok, phone, press, together, touch } = tools;
  await together();
  const pilot = createPilot(tools);
  await ev(`(()=>{game.characters[game.active].position.set(${shop.x},0,${shop.z});Object.assign(game.view,{yaw:0,sinceDrag:9});
    window.__fastest=0;window.__watch=()=>{window.__fastest=Math.max(__fastest,game.characters[game.active].speed)}})()`);
  const home = nodes["lane-north"];
  check("スティックだけで、お店から住宅地まで歩ける", await pilot.go(home, { reach: 2, seconds: 60 }), JSON.stringify(await pilot.state()));
  const { yaw, heading } = await ev("({yaw:game.view.yaw,heading:game.characters[game.active].object.rotation.y})");
  check("着いたとき、視点は進んだ向きの後ろにある", off(yaw, heading + Math.PI) < BEHIND, `視点${yaw.toFixed(2)} 向き${heading.toFixed(2)}`);
  const fastest = await ev("__fastest");
  check("長い道では、走り続けて速くなる", fastest > 3, fastest);
  await adv(1.5);
  const gaps = await ev("(()=>{const p=game.characters[game.active].position;return game.characters.map(c=>+Math.hypot(c.position.x-p.x,c.position.z-p.z).toFixed(1))})()");
  check("仲間もいっしょに着いている", gaps.every((gap) => gap < 5), gaps);

  await press("#menu-button");
  await press("#menu button", 2);
  await press("#guide-all button");
  await ok("「操作の説明」で、視点が付いてくる動きを切れ、説明は開いたまま",
    "document.querySelector('#guide-all button').textContent.endsWith('切')&&!document.getElementById('guide-all').hidden");
  await ok("説明と切り替えが画面に収まる",
    "(()=>{const r=document.getElementById('guide-all').getBoundingClientRect(),b=document.querySelector('#guide-all button').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&b.height>=40})()");
  const before = await ev("game.view.yaw");
  await touch("touchStart", [[1, phone[0] * 0.6, phone[1] * 0.45]]);
  await touch("touchEnd", []);
  await pilot.walk(-Math.PI / 2);
  await adv(2);
  await pilot.release();
  check("切ると、横へ歩いても視点が変わらない", (await ev("game.view.yaw")) === before);
}
