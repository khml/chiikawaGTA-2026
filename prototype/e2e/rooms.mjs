// 本屋と4体の部屋。外の扉の目印から、入る、歩く、読む、飾る、出る、開き直すまでを、実際のキーと指で行う。
import { meadow } from "../src/areas/meadow/area.js";
import { ceilingAt } from "../src/room.ts";
import { doorsOf } from "../src/rooms.ts";

const DOORS = doorsOf([{ center: { x: 0, z: 0 }, local: meadow }]).filter(({ room }) => room.id !== "home");

export default async function ({ adv, check, cmd, draw, ev, middleOf, ok, phone, reload, shot, tap, wait }) {
  const touch = async (x, y) => {
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 1, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(80);
  };
  const asPhone = async () => {
    if (!phone) return;
    // 前の操作でキーを送ると画面がキーボード向けの配置になるので、先に触れてスマホの配置へ戻す
    await ev("dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch'}))");
    await adv(0.1);
  };
  const press = async () => {
    if (!phone) await tap("KeyE", "e");
    else {
      await asPhone();
      await touch(...await middleOf("#prompt"));
    }
    await adv(0.5);
  };
  const walk = async (key, seconds) => {
    const code = `Key${key.toUpperCase()}`;
    if (phone) {
      await asPhone();
      const [x, y] = await middleOf("#stick");
      const dy = key === "w" ? -90 : 90;
      await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 1, x, y }] });
      await cmd("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ id: 1, x, y: y + dy }] });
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
  /** 押せる大きさで画面に収まっているボタンを、文字で選んで押す。 */
  const push = async (panel, name) => {
    const at = await ev(`(()=>{const b=[...document.querySelectorAll('${panel} button')].find(b=>(b.querySelector('b')??b).textContent.startsWith('${name}'));
      if(!b)return null;b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      return b.contains(document.elementFromPoint(x,y))&&(${!phone}||r.height>=40)?[x,y]:null})()`);
    if (!at) return false;
    if (phone) await touch(...at);
    else {
      for (const type of ["mousePressed", "mouseReleased"]) {
        await cmd("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
      }
      await wait(50);
    }
    await adv(0.1);
    return true;
  };
  const inside = "game.characters[game.active].object.parent";
  const place = ({ x, z }) => ev(`game.characters[game.active].position.set(${x},0,${z})`);
  const fits = (selector) => ev(`(()=>{const r=document.querySelector('${selector}').getBoundingClientRect();
    return r.left>=-.5&&r.top>=-.5&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5})()`);
  const sound = async (room, label) => {
    const { camera: [x, y, z], people, screen } = await ev(`(()=>{const c=game.camera,p=game.characters[game.active].position,q=p.clone();
      q.y+=.5;q.project(c);return{camera:c.position.toArray(),screen:[q.x,q.y],
      people:game.characters.filter(k=>k.object.parent===${inside}).map(k=>[k.position.x,k.position.z])}})()`);
    const out = Math.hypot(x, z);
    check(`${room.name}・${label}：カメラが壁の内側で、操作中のキャラが映る`,
      out < room.size.radius && y < ceilingAt(out, room) && screen.every((v) => Math.abs(v) < 1), [x, y, z, ...screen]);
    check(`${room.name}・${label}：部屋のキャラが壁の外にも家具の中にもいない`,
      people.every(([a, b]) => Math.hypot(a, b) <= room.size.walkRadius + 1e-6
        && room.furniture.every((o) => Math.hypot(a - o.x, b - o.z) >= o.r)), people);
  };
  const bodyHeight = (index) => ev(`game.characters[${index}].object.getObjectByName('Body').position.y`);
  const calm = "game.traffic.cars.length=0;game.villagers.list.forEach(v=>Object.assign(v,{greeting:1e9,friend:{x:v.x,z:v.z+1}}))";

  await ev(calm);
  for (const door of DOORS) {
    const { room, x, z, face } = door;
    // 建物の正面から少し離れて、目印が見えるかを撮る
    await place({ x: x + Math.sin(face) * 1.6, z: z + Math.cos(face) * 1.6 });
    await ev(`Object.assign(game.view,{yaw:${face + 0.25},pitch:.25,target:null})`);
    await adv(0.3);
    await draw();
    await shot(`outside-${room.id}`);

    await place(door);
    await adv(0.5);
    await ok(`${room.name}の扉の前で、入る案内が出る`, `document.getElementById('prompt').textContent.includes('${room.enterLabel}')`);
    await press();
    await ok(`${room.name}に入れる`, `game.indoors&&game.room==='${room.id}'`);
    await draw();
    await shot(`inside-${room.id}`);
    await sound(room, "入った直後");

    if (room.owner !== null && room.owner !== 0) {
      await ok(`${room.name}の部屋では、持ち主が中で待っている`, `game.characters[${room.owner}].object.parent===${inside}`);
      const sat = await bodyHeight(room.owner);
      await ev("game.characters.forEach(c=>c.object.updateMatrixWorld())");
      await adv(0.5);
      await draw();
      await shot(`host-${room.id}`);
      check(`${room.name}は、座ってくつろいでいる`, sat < (await bodyHeight(0)) - 0.04, [sat, await bodyHeight(0)]);
    }
    if (room.owner === 0) {
      const standing = await bodyHeight(0);
      await adv(4);
      check("自分の部屋で立ち止まっていると、座る", (await bodyHeight(0)) < standing - 0.04, [standing, await bodyHeight(0)]);
      await draw();
      await shot("own-sit");
    }

    const from = await ev("game.characters[game.active].position.z");
    await walk("w", 5);
    check(`${room.name}の中を奥へ歩ける`, (await ev("game.characters[game.active].position.z")) < from - 1);
    await sound(room, "奥へ歩いた後");
    for (let i = 0; i < 8; i++) {
      await ev(`game.view.yaw=${(i * Math.PI) / 4}`);
      await adv(0.3);
      await sound(room, `視点${i * 45}度`);
      if (i % 2 === 0) {
        await draw();
        await shot(`${room.id}-yaw${i * 45}`);
      }
    }
    await ev("game.view.yaw=0;game.view.pitch=.32");

    if (room.shelf) {
      await ok("本棚の前で、本を読む案内が出る", "document.getElementById('prompt').textContent.includes('本を読む')");
      await ok("本屋には、もようがえがない", "!document.getElementById('decorate').getClientRects().length");
      await press();
      await ok("本の一覧が開き、8冊が並ぶ", "!document.getElementById('books').hidden&&document.querySelectorAll('#books li').length===8");
      check("本の一覧が画面に収まる", await fits("#books"));
      await draw();
      await shot("books-list");
      check("本を選んで開ける", await push("#books", "大きなプリンの話"));
      await ok("本の中身が読める", "document.querySelector('#books p').textContent.includes('大きなプリン')");
      check("本の画面が画面に収まる", await fits("#books"));
      await draw();
      await shot("books-page");
      check("本棚へもどれる", await push("#books", "本棚へもどる"));
      check("「閉じる」で閉じられる", await push("#books", "閉じる"));
      await ok("閉じても本屋の中にいる", "game.indoors&&document.getElementById('books').hidden");
    }

    await walk("s", 7);
    await ok(`${room.name}の扉の前で、外に出る案内が出る`, "document.getElementById('prompt').textContent.includes('外に出る')");
    await press();
    await ok(`${room.name}から外へ出る`, "!game.indoors");
    await ok(`${room.name}を出た所で、物にめり込んでいない`,
      "game.characters.every(k=>game.obstacles.every(o=>!('r' in o)||Math.hypot(k.position.x-o.x,k.position.z-o.z)>=o.r-1e-6))");
    const me = await ev("[game.characters[0].position.x,game.characters[0].position.z]");
    check(`${room.name}の扉の前へ出る`, Math.hypot(me[0] - x, me[1] - z) < 1, me);
  }

  // 同じ花びんを、2つの部屋に別々の場所へ飾る
  await ev("game.shop.receive('vase');game.shop.save()");
  const where = () => ev(`(()=>{const p=${inside}.getObjectByName('decor-vase');return p.visible?Math.sign(p.position.x):0})()`);
  for (const [id, spot] of [["chiikawa", "左の奥"], ["hachiware", "右の奥"]]) {
    await place(DOORS.find(({ room }) => room.id === id));
    await adv(0.5);
    await press();
    if (!phone) await tap("KeyG", "g");
    else {
      await asPhone();
      await touch(...await middleOf("#decorate"));
    }
    await adv(0.1);
    check(`${id}の部屋を飾れる`, (await push("#decor", spot)) && (await push("#decor-items", "花びん")));
    await adv(1);
    await draw();
    await shot(`decor-${id}`);
    check(`${id}の部屋に花びんが出る`, (await where()) !== 0);
    await push("#decor", "閉じる");
    await place({ x: 0, z: 2.6 });
    await adv(0.3);
    await press();
  }
  await reload();
  await adv(0.3);
  await ev(calm);
  for (const [id, side] of [["chiikawa", -1], ["hachiware", 1], ["usagi", 0]]) {
    await place(DOORS.find(({ room }) => room.id === id));
    await adv(0.5);
    await press();
    check(`開き直しても、${id}の部屋の飾りは自分の分だけ残る`, (await where()) === side, await where());
    await place({ x: 0, z: 2.6 });
    await adv(0.3);
    await press();
  }
}
