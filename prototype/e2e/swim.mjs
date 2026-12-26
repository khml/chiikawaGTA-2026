// 海で泳ぐ。浅い所から沖、桟橋からの出入り、浮き輪、ついて来る仲間を、実際のキーと指で確かめる。
import { beach, rope } from "../src/areas/beach/area.ts";
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.areaSizes, paths.walls, paths.frames, paths.camera, paths.cast, paths.character, paths.actions,
    paths.crew, paths.onFoot, paths.leisure, paths.water, paths.party, paths.action, paths.waterProps, paths.sea],
  suites: byScreen("swim", [undefined, PHONES[0], PHONES[2]], { prefix: "swim-beach", hash: "#area=beach" }),
};

const { shoreAt, pier, rental } = beach.sea;
const WEST = -8;
// カメラの向き。前へ進む操作が、沖と浜のどちらへ向くかが決まる
const TO_SEA = Math.PI;
const TO_SHORE = 0;

export default async function ({ adv, check, down, ev, look, middleOf, ok, phone, press, shot, tap, together, touch, up, wait }) {
  const { x: cx, z: cz } = await ev("({x:game.area.center.x,z:game.area.center.z})");
  const me = "game.characters[game.active]";
  const local = `(()=>{const p=${me}.position;return {x:p.x-${cx},y:p.y,z:p.z-${cz}}})()`;
  const stand = async (x, z) => {
    await ev(`${me}.position.set(${x + cx},0,${z + cz})`);
    await adv(0.5);
  };
  const face = (yaw, pitch = 0.32, distance = phone ? 5.8 : 4.2) => look(yaw, pitch, distance);
  /** 前へ進む操作を seconds の間続ける。 */
  const forward = async (seconds, during) => {
    if (phone) {
      const [x, y] = await middleOf("#stick");
      await touch("touchStart", [[1, x, y]]);
      await touch("touchMove", [[1, x, y - 34]]);
    } else await down("KeyW", "w");
    await adv(seconds);
    await during?.();
    if (phone) await touch("touchEnd", []);
    else await up("KeyW", "w");
    await wait(50);
  };
  const act = () => (phone ? press("#prompt") : tap("KeyE", "e"));
  const prompt = "document.getElementById('prompt').textContent";

  await ev("game.traffic.cars.length=0;game.clock.set(0)");
  if (phone) await ev("dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch'}))");

  await stand(WEST, shoreAt(WEST) - 0.5);
  await face(TO_SEA);
  await forward(3, async () => {
    await ok("浅い所は、足をつけて歩く", `${me}.depth>0&&!${me}.swimming&&${me}.speed>0.2&&${me}.speed<0.9`);
    await shot("1wade");
  });
  await forward(6, async () => {
    await ok("深い所へ入ると、操作しなくても泳ぎ始める", `${me}.swimming&&${me}.object.rotation.x>0.5&&${me}.position.y<-0.2`);
    await face(TO_SEA + 0.9);
    await adv(0.05);
    await shot("2swim");
  });
  await adv(1.5);
  await ok("手を離すと、体を起こして浮かぶ", `${me}.swimming&&Math.abs(${me}.object.rotation.x)<0.1&&${me}.speed<0.05&&${me}.position.y>-0.7`);
  await shot("3float");
  await face(TO_SEA);
  await forward(16);
  const edge = await ev(local);
  check("ロープの手前で止まる", edge.z > rope.z - 1.5 && edge.z < rope.z, JSON.stringify(edge));
  await shot("4rope");

  await face(TO_SHORE);
  await forward(22);
  await ok("浜へ泳いで戻ると、また歩く", `${me}.depth===0&&${me}.position.y===0&&!${me}.swimming`);

  await stand(pier.x, pier.to - 2);
  await face(TO_SEA);
  await forward(3.2);
  await ok("桟橋の先から海へ入れる", `${me}.swimming&&${me}.position.y<-0.2`);
  await face(TO_SHORE);
  await adv(0.3);
  await shot("5pier");
  await forward(4);
  const top = await ev(local);
  check("はしごの所から、桟橋へ上がれる", top.y === 0 && top.z < pier.to && Math.abs(top.x - pier.x) < pier.half, JSON.stringify(top));

  await stand(rental.x, rental.z);
  await ok("海の家の前で、浮き輪を借りるボタンが出る", `${prompt}.includes('うきわを借りる')`);
  await act();
  await adv(0.1);
  await ok("借りた浮き輪が体に付き、ボタンは返すに変わる", `${me}.floating&&${prompt}.includes('うきわを返す')`);
  await face(TO_SHORE + 0.5);
  await shot("6borrow");
  await stand(WEST, 24);
  await face(TO_SEA);
  await forward(2);
  const before = await ev(local);
  await adv(1);
  const after = await ev(local);
  check("浮き輪では、手を離しても漂う", after.z - before.z > 0.1, `${before.z} → ${after.z}`);
  await ok("浮き輪では、体を起こしたまま浮かぶ", `${me}.swimming&&Math.abs(${me}.object.rotation.x)<0.1&&${me}.position.y>-0.4`);
  await face(TO_SHORE + 0.6);
  await shot("7ring");
  await stand(rental.x, rental.z);
  await act();
  await adv(0.1);
  await ok("浮き輪を返せる", `!${me}.floating&&${prompt}.includes('うきわを借りる')`);

  await stand(WEST, 15);
  await together();
  await adv(0.5);
  await ev(`game.characters.forEach((c,i)=>i===game.active||c.position.set(${WEST + cx}+i*0.8-1.2,0,${14 + cz}))`);
  await face(TO_SEA);
  await forward(12);
  await adv(2);
  await ok("呼んだ仲間は、泳いでついて来る", `game.together&&game.characters.every(c=>c.swimming&&Math.hypot(c.position.x-${me}.position.x,c.position.z-${me}.position.z)<5)`);
  await face(TO_SHORE + 0.5, 0.35, 6);
  await shot("8friends");
  await face(TO_SHORE);
  await forward(20);
  await adv(3);
  await ok("呼んだまま浜へ戻ると、全員が陸へ上がる", "game.together&&game.characters.every(c=>c.depth===0&&c.position.y===0)");
  await face(TO_SEA);
  const swimmers = "JSON.stringify(game.characters.map(c=>[+(c.position.x-game.area.center.x).toFixed(1),+(c.position.z-game.area.center.z).toFixed(1),c.swimming]))";
  await forward(phone ? 22 : 26);
  const offshore = await ev(swimmers);
  check("もう一度、みんなで沖まで泳げる", JSON.parse(offshore).every(([, , swimming]) => swimming), offshore);
  await ev("document.getElementById('gather').click()");
  await adv(25);
  check("沖で解散すると、仲間は浅い所まで泳いで戻る", await ev(`!game.together&&game.characters.every((c,i)=>i===game.active?c.swimming:!c.swimming)`), await ev(swimmers));

  await ev("game.clock.set(300)");
  for (const index of phone ? [0] : [0, 1, 2, 3]) {
    if (!phone) await tap(`Digit${index + 1}`, `${index + 1}`);
    await stand(-6, 21);
    await face(TO_SEA);
    await forward(1.6, async () => {
      await ok(`${index + 1}人目も、夜の海を泳げる`, `${me}.swimming&&game.night===1`);
      await face(TO_SEA + 0.8, 0.3, 3.6);
      await adv(0.05);
      await shot(`9night-swim${index + 1}`);
    });
    if (phone) continue;
    await adv(1.5);
    await face(TO_SEA + 0.4, 0.3, 3.6);
    await shot(`9night-float${index + 1}`);
    await ev("game.clock.set(0)");
    await face(TO_SEA);
    await forward(1.2, async () => {
      await face(TO_SEA + 1.3, 0.25, 3);
      await adv(0.05);
      await shot(`9day-swim${index + 1}`);
    });
    await ev("game.clock.set(300)");
  }
}
