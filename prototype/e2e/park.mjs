// お祭り広場の回転木馬と観覧車に、仲間と乗って降りるまでを、行動ボタン（PCはキー、スマートフォンはタッチ）で行う。
import { boardingSpot } from "../src/areas/festival/carousel.ts";
import { CAROUSEL } from "../src/areas/festival/park.ts";
import { BOX, WORKS } from "../src/town-works.ts";
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.park],
  suites: byScreen("park", [undefined, PHONES[0], PHONES[2]], { hash: "#area=festival" }),
};

export default async function ({ adv, ev, go, look, ok, shot, use }) {
  const prompt = "document.getElementById('prompt').textContent";
  const center = await ev("game.area.center");
  const world = ({ x, z }) => ({ x: x + center.x, z: z + center.z });
  const meadow = await ev("game.areas.find(a=>a.id==='meadow').center");
  const together = "game.characters.every(c=>c.riding&&c.object.visible)";
  const near = ({ x, z }) => `game.characters.every(c=>!c.riding&&c.position.y<0.5&&Math.hypot(c.position.x-(${x}),c.position.z-(${z}))<3.5)
    &&game.characters.every((c,i)=>game.characters.slice(i+1).every(o=>c.position.distanceTo(o.position)>0.5))`;
  const standAt = async ({ x, z }) => {
    await go(x, z);
    await adv(0.3);
  };

  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  await ev("game.together||document.getElementById('gather').click()");

  // のりばは、町づくりの箱にお金を入れると建つ
  await standAt({ x: meadow.x + BOX.x, z: meadow.z + BOX.z + 1 });
  await ev("game.shop.wallet.money=4000");
  await use();
  await ev("document.querySelector('#works [data-work=wheel] [data-give=all]').click()");
  await adv(0.3);
  await ev("game.features.get('works').close()");

  const stand = world(boardingSpot(CAROUSEL, CAROUSEL.face));
  const station = world(WORKS.find(({ id }) => id === "wheel").at);

  for (const time of ["day", "night"]) {
    await ev(`game.clock.set(${time === "night" ? 300 : 0})`);
    await standAt(stand);
    await look(CAROUSEL.face, 0.3, 8, 0.3);
    await ok(`${time}：回転木馬の乗り場で、乗るボタンが出る`, `${prompt}.includes('回転木馬に乗る')`);
    await use();
    await adv(6);
    await ok(`${time}：仲間と一緒に回転木馬に乗り、姿が見える`, together);
    await shot(`carousel-${time}`);
    await use();
    await adv(5);
    await ok(`${time}：降りると、乗り場の近くに重ならず立つ`, near(stand));

    await standAt(station);
    await look(-1.9, 0.25, 6, 0.3);
    await ok(`${time}：のりばで、観覧車に乗るボタンが出る`, `${prompt}.includes('観覧車に乗る')`);
    await use();
    await adv(2);
    await ok(`${time}：仲間と一緒にゴンドラに乗り、姿が見える`, together);
    await shot(`wheel-board-${time}`);
    await adv(16);
    await ok(`${time}：ゴンドラと一緒に高く上がる`, `${together}&&game.characters.every(c=>c.position.y>6)`);
    await shot(`wheel-ride-${time}`);
    await use();
    await adv(1);
    await ok(`${time}：降りると、乗り場の近くに重ならず立つ`, near(station));
  }
}
