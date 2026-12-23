// 丸いおうちへの出入りと、部屋の中の操作。画面写真は部屋の見え方を確かめるもので、キャラは写さない。
import { meadow } from "../src/areas/meadow/area.js";
import { ceilingAt, ROOM, ROOM_FURNITURE, WALK_RADIUS } from "../src/room.js";

const home = meadow.landmarks.find(({ kind }) => kind === "home");
const DOOR = { x: home.x, z: home.z + home.r + 0.6 };

export default async function ({ adv, check, cmd, ev, middleOf, ok, phone, shot, tap, wait }) {
  const touch = async (x, y) => {
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 1, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(80);
  };
  const press = async ({ advance = true } = {}) => {
    if (!phone) return tap("KeyE", "e");
    // 前の操作でキーを送ると画面がキーボード向けの配置になるので、先に触れてスマホの配置へ戻す
    await ev("dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch'}))");
    if (advance) await adv(0.1);
    await touch(...await middleOf("#prompt"));
  };
  const place = (p) => ev(`game.characters[game.active].position.set(${p.x},0,${p.z})`);
  const photo = async (name) => {
    await ev("game.characters.forEach(c=>c.object.scale.setScalar(0))");
    await adv(0.1);
    await shot(name);
    await ev("game.characters.forEach(c=>c.object.scale.setScalar(1))");
  };
  /** 部屋の中の様子。キャラの画面上の位置は -1〜1 が画面の中。 */
  const look = () => ev(`(()=>{const c=game.camera,p=game.characters[game.active].position;
    const q=p.clone();q.y+=0.5;q.project(c);
    return{camera:[c.position.x,c.position.y,c.position.z],screen:[q.x,q.y,q.z],
      people:game.characters.map(k=>[k.position.x,k.position.z])}})()`);
  const sound = async (label) => {
    const { camera: [x, y, z], screen, people } = await look();
    const out = Math.hypot(x, z);
    check(`${label}：カメラが部屋の内側`, out < ROOM.radius && y < ceilingAt(out), [x, y, z]);
    check(`${label}：操作中のキャラが画面に映る`, screen.every((v) => Math.abs(v) < 1), screen);
    const members = await ev("game.characters.map(k=>k.object.parent===game.characters[game.active].object.parent)");
    check(`${label}：部屋のキャラが壁の外にいない`,
      people.every(([a, b], i) => !members[i] || Math.hypot(a, b) <= WALK_RADIUS + 1e-6), people);
    check(`${label}：部屋のキャラが家具に埋まらない`,
      people.every(([a, b], i) => !members[i] || ROOM_FURNITURE.every((o) => Math.hypot(a - o.x, b - o.z) >= o.r)), people);
  };
  // スマホはキーではなくスティックで歩けることを確かめる
  const walk = async (code, key, seconds) => {
    if (phone) {
      await ev("dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch'}))");
      await adv(0.1);
      const [x, y] = await middleOf("#stick");
      const [dx, dy] = { w: [0, -90], a: [-90, 0], s: [0, 90] }[key];
      await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 1, x, y }] });
      await cmd("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ id: 1, x: x + dx, y: y + dy }] });
      await wait(80);
      await adv(seconds);
      await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await wait(80);
    } else {
      await cmd("Input.dispatchKeyEvent", { type: "keyDown", code, key });
      await adv(seconds);
      await cmd("Input.dispatchKeyEvent", { type: "keyUp", code, key });
    }
    await adv(0.3);
  };

  await place(DOOR);
  await adv(0.5);
  await ok("扉の前で、おうちに入る案内が出る", "document.getElementById('prompt').textContent.includes('おうちに入る')");

  await ev("game.board.active=true;game.board.timeLeft=30");
  // 依頼の中身がないまま時間を進めると町の側が動けないので、押した直後だけを調べる
  await press({ advance: false });
  await ok("依頼の途中は入れない", "!game.indoors");
  await ok("入れない理由が出る", "document.getElementById('toast').textContent.includes('依頼の途中')");
  await ev("game.board.active=false");
  await adv(3);

  await press();
  const before = await ev("JSON.stringify(game.traffic.circles)");
  await adv(1);
  await ok("Eで部屋に入る", "game.indoors");
  await ok("町の地図と依頼の表示は隠れる",
    "['map','mission'].every(i=>getComputedStyle(document.getElementById(i)).visibility==='hidden')");
  await sound("1人で入った直後");
  await ev("game.board.active=true;game.board.timeLeft=30");
  await adv(3);
  await ok("部屋にいる間、依頼の時間が減らない", "game.board.timeLeft===30");
  check("部屋にいる間、町の車は動かない", (await ev("JSON.stringify(game.traffic.circles)")) === before);
  await ev("game.board.active=false");
  await photo("1day");

  const at = () => ev("game.characters[game.active].position.z");
  const start = await at();
  await walk("KeyW", "w", 4);
  check("奥へ歩ける", (await at()) < start - 1, [start, await at()]);
  await sound("奥へ歩いた後");
  for (let i = 0; i < 8; i++) {
    await ev(`game.view.yaw=${(i * Math.PI) / 4}`);
    await adv(0.5);
    await sound(`視点${i * 45}度`);
  }
  await ev("game.view.yaw=0");

  await tap("KeyN", "n");
  await adv(2);
  await ok("部屋の中でも夜にできる", "game.night===1");
  await photo("2night");

  await tap("Digit2", "2");
  await adv(1);
  await ok("交代した相手は部屋に入る", "game.active===1&&game.indoors");
  await sound("交代の後");
  await tap("KeyF", "f");
  await adv(2);
  await sound("みんなを呼んだ後");
  await ok("呼ぶと全員が部屋にいる",
    "game.characters.every(k=>k.object.parent===game.characters[game.active].object.parent)");
  await walk("KeyA", "a", 2);
  await sound("4人で歩いた後");
  await tap("KeyF", "f");
  await adv(1);
  await sound("解散の後");

  await ev("game.view.yaw=0");
  await walk("KeyS", "s", 5);
  await ok("扉の前で、外に出る案内が出る", "document.getElementById('prompt').textContent.includes('外に出る')");
  await press();
  // 出たあとは思い思いに歩き出すので、出てすぐの位置を見る
  const outside = await ev("game.characters.map(k=>[k.position.x,k.position.z])");
  await adv(1);
  await ok("Eで外へ戻る", "!game.indoors");
  check("全員が扉の前の近くへ出る", outside.every(([x, z]) => Math.hypot(x - DOOR.x, z - DOOR.z) < 3.5), outside);
  await ok("家や物にめり込んでいない",
    "game.characters.every(k=>game.obstacles.every(o=>!('r' in o)||Math.hypot(k.position.x-o.x,k.position.z-o.z)>=o.r))");

  await tap("KeyF", "f");
  await adv(2);
  await place(DOOR);
  await adv(0.5);
  await press();
  await adv(1);
  await ok("仲間を呼んでいるときは、みんなで入る",
    "game.indoors&&game.characters.every(k=>k.object.parent===game.characters[game.active].object.parent)");
  await sound("4人で入った直後");
  await photo("3together");
}
