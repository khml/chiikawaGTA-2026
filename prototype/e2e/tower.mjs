// 展望台に昇り、眺め、望遠鏡をのぞき、降りるまでを、行動ボタン（PCはキー、スマートフォンはタッチ）で行う。
// あわせて、昼と夜の眺め、描く量、滑空、開き直したあとの位置を確かめる。
import { around, DECK_HEIGHT, doorOf, FACE, scopeOf } from "../src/areas/meadow/tower.ts";
import { RESERVED } from "../src/areas/meadow/outskirts.ts";

// 描く三角形の上限は、基準の1.2倍
const TRIANGLES = 745774 * 1.2;

export default async function ({ adv, check, cmd, draw, ev, go, middleOf, ok, phone, shot, tap, wait }) {
  const center = RESERVED.tower;
  const tower = "game.features.get('tower')";
  const press = async (selector) => {
    const [x, y] = await middleOf(selector);
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 7, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(60);
  };
  const act = async () => {
    if (phone) await press("#prompt");
    else await tap("KeyE", "e");
    await adv(0.3);
  };
  const jump = async () => {
    if (phone) await press("#jump");
    else await tap("Space", " ");
    await adv(0.3);
  };
  const promptIs = async (name, label) => check(name, (await ev("document.getElementById('prompt').textContent")).includes(label),
    await ev("document.getElementById('prompt').textContent"));
  const all = (condition) => `game.characters.every(c=>{const r=Math.hypot(c.position.x-(${center.x}),c.position.z-(${center.z}));return ${condition}})`;
  const look = async (angle, pitch = 0.22) => {
    // 塔の側から angle の向きを見る
    await ev(`Object.assign(game.view,{yaw:${angle + Math.PI},pitch:${pitch},target:null})`);
    await adv(0.3);
  };
  const measure = async (name) => {
    await draw();
    await adv(0.05);
    await draw();
    const { calls, triangles } = await ev("({calls:game.drawn.calls,triangles:game.drawn.triangles})");
    check(`${name}：描く三角形が上限に収まる（${triangles}、描く回数${calls}）`, triangles < TRIANGLES);
    console.log(`描く手間 ${name}: 三角形${triangles} 回数${calls}`);
  };

  const door = doorOf(center);
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  await go(door.x, door.z);
  await adv(0.3);
  await promptIs("扉の前で、昇るボタンが出る", "展望台にのぼる");
  await shot("tower-door");
  await act();
  await ok("4人とも上にいる", all(`Math.abs(c.position.y-${DECK_HEIGHT})<0.01&&r<3.6`));
  await promptIs("上で、降りるボタンが出る", "展望台を降りる");

  for (const [time, clock] of [["day", 0], ["night", 300]]) {
    await ev(`game.clock.set(${clock})`);
    for (const [name, angle] of [["town", FACE], ["north", Math.PI], ["west", -Math.PI / 2]]) {
      await look(angle);
      await shot(`tower-${name}-${time}`);
      await measure(`上 ${name} ${time}`);
    }
  }
  await ev("game.clock.set(0)");

  // 外へ歩き続けても落ちない
  await look(0);
  // スマートフォンの幅でキーを押すと、部品の置き方がPC向けに替わるので、スティックで歩く
  if (phone) {
    const [x, y] = await middleOf("#stick");
    const touch = (type, touchPoints) => cmd("Input.dispatchTouchEvent", { type, touchPoints });
    await touch("touchStart", [{ id: 3, x, y }]);
    await touch("touchMove", [{ id: 3, x, y: y - 45 }]);
    await wait(60);
    await adv(5);
    await touch("touchEnd", []);
  } else {
    await cmd("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyW", key: "w" });
    await adv(5);
    await cmd("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyW", key: "w" });
  }
  await ok("歩き続けても落ちない", all(`Math.abs(c.position.y-${DECK_HEIGHT})<0.01&&r<3.6`));

  const scope = scopeOf(center);
  await go(scope.x, scope.z);
  await ev(`game.characters[game.active].position.y=${DECK_HEIGHT}`);
  await adv(0.2);
  await promptIs("望遠鏡の前で、のぞくボタンが出る", "望遠鏡をのぞく");
  await act();
  await ok("望遠鏡をのぞくと大きく見える", "game.camera.fov<30");
  // 草原の端と、となりのエリアを、昼と夜で残す
  for (const [time, clock] of [["day", 0], ["night", 300]]) {
    await ev(`game.clock.set(${clock})`);
    // となりのエリアは、真ん中の位置を向く
    for (const [name, x, z] of [["town", 0, 0], ["field", 0, -110], ["forest", -110, 0], ["beach", 0, 110], ["festival", 110, 0]]) {
      await look(Math.atan2(x - center.x, z - center.z), 0.1);
      await shot(`tower-scope-${name}-${time}`);
      await measure(`望遠鏡 ${name} ${time}`);
    }
  }
  await ev("game.clock.set(0)");
  await act();
  await ok("望遠鏡をやめると元の大きさに戻る", "game.camera.fov>=50");

  const back = around(center, FACE + Math.PI, 2.6);
  await go(back.x, back.z);
  await ev(`game.characters[game.active].position.y=${DECK_HEIGHT}`);
  await adv(0.2);
  await act();
  await ok("降りると4人とも地上の扉の前にいる", all("c.position.y<1&&r<4.5"));

  // 滑空
  await act();
  await tap("Digit4", "4");
  await adv(0.3);
  // キーで交代すると部品の置き方がPC向けになるので、画面に一度触れて戻す
  if (phone) await press("#stick");
  await adv(0.3);
  await look(FACE);
  await jump();
  await ok("モモンガは滑空で飛び出せる", `Boolean(${tower}.gliding)`);
  await adv(3);
  await shot("tower-glide");
  await adv(16);
  // 待っている仲間はときどき小さく跳ねるので、高さがちょうど0とは限らない
  await ok("滑空は地面で終わり、4人とも下にいる", `!${tower}.aloft&&game.characters.every(c=>c.ground===0&&c.position.y<1)`);
  await ok("降りた所は物に重ならない", `(()=>{const p=game.characters[game.active].position;
    return game.obstacles.every(o=>'r' in o?Math.hypot(o.x-p.x,o.z-p.z)>=o.r:!(p.x>o.minX&&p.x<o.maxX&&p.z>o.minZ&&p.z<o.maxZ))})()`);
  await shot("tower-landed");

  await go(door.x, door.z);
  await adv(0.3);
  await act();
  await cmd("Page.reload");
  await wait(1500);
  for (let i = 0; i < 60 && !(await ev("!!window.game")); i++) await wait(500);
  await ok("開き直すと地上から始まる", `!${tower}.aloft&&game.characters.every(c=>c.ground===0&&c.position.y<1)`);
}
