// 水車の里の畑と粉屋。花と茶葉を摘み、粉をひき、石がまで焼いて食べる。開き直しても残ることと、花畑の4つの季節を見る。
import { seatsOf, SIZES } from "../src/area-sizes.ts";
import { BAKE_SPOT, FARM_HALF, GARDEN, GRIND_SPOT, OVEN, PATCHES, TEA } from "../src/areas/village/farm-plan.ts";
import { BAKE_SECONDS } from "../src/harvest.ts";
import { EATING_SECONDS } from "../src/meal.ts";

export default async function ({ adv, check, cmd, ev, go, middleOf, ok, phone, reload, shot, tap, wait }) {
  const middle = seatsOf(SIZES).village;
  const at = ({ x, z }) => ({ x: middle.x + x, z: middle.z + z });
  const harvest = "game.features.get('bakery').harvest";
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
  const click = async (selector) => {
    await ev(`document.querySelector(${JSON.stringify(selector)}).click()`);
    await adv(0.2);
  };
  const look = async (from, to, pitch = 0.35, distance = 8) => {
    await ev(`Object.assign(game.view,{yaw:${Math.atan2(from.x - to.x, from.z - to.z)},pitch:${pitch},distance:${distance},target:null})`);
    await adv(0.3);
  };
  const promptIs = async (name, label) => {
    const text = await ev("document.getElementById('prompt').textContent");
    check(name, text.includes(label), text);
  };
  const stand = async (spot) => {
    const p = at(spot);
    await go(p.x, p.z);
    await adv(0.3);
  };
  const calm = () => ev("game.views.forEach(v=>v.traffic.cars.length=0)");

  await calm();
  const [flower, tea] = ["flower", "tea"].map((crop) => PATCHES.find((patch) => patch.crop === crop));
  await stand(flower);
  await ok("里は90m四方", `game.area.id==="village"&&game.area.half===${FARM_HALF}`);
  await promptIs("花畑で、つむボタンが出る", "花をつむ");
  await act();
  await ok("花を2つ持っている", `${harvest}.materials.flower===2`);
  check("摘んだ所は、すぐには摘めない", !(await ev("document.getElementById('prompt').textContent")).includes("花をつむ"));

  await stand(tea);
  await promptIs("茶畑で、つむボタンが出る", "茶葉をつむ");
  await act();
  await ok("茶葉を2つ持っている", `${harvest}.materials.tea===2`);
  await look(at({ x: TEA.maxX + 3, z: 0 }), at(tea), 0.4, 11);
  await shot("tea-field-day");
  await ev("game.clock.set(300)");
  await adv(0.3);
  await shot("tea-field-night");
  await ev("game.clock.set(0)");

  await stand(GRIND_SPOT);
  await promptIs("水車小屋の横で、粉をひくボタンが出る", "粉をひく");
  await act();
  await ok("粉を2つ持っている", `${harvest}.materials.flour===2`);

  await stand(BAKE_SPOT);
  await look(at(BAKE_SPOT), at(OVEN), 0.3, 7);
  await promptIs("石がまの前で、使うボタンが出る", "石がまを使う");
  await act();
  await ok("焼く物を選ぶ画面に、3種類が並ぶ", "!document.getElementById('bakery').hidden&&document.querySelectorAll('#bakery [data-bake]').length===3");
  const box = await ev("(()=>{const r=document.getElementById('bakery').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom,innerWidth,innerHeight]})()");
  check("画面からはみ出さない", box[0] >= 0 && box[1] >= 0 && box[2] <= box[4] && box[3] <= box[5], box.join());
  await shot("bakery-sheet");
  await click("[data-bake=petalbread] button");
  await ok("花びらパンを焼いている", `${harvest}.baking?.id==="petalbread"`);
  await adv(1.5);
  await shot("bakery-baking");
  await adv(BAKE_SECONDS);
  await ok("焼き上がると1つ持っている。材料は減っている", `${harvest}.foods.petalbread===1&&${harvest}.materials.flower===0&&${harvest}.materials.flour===1`);

  await reload();
  await calm();
  await ok("開き直しても、摘んだ物と焼いた物が残っている", `${harvest}.foods.petalbread===1&&${harvest}.materials.tea===2&&${harvest}.materials.flour===1`);
  await stand(BAKE_SPOT);
  await look(at(BAKE_SPOT), at(OVEN), 0.3, 7);
  const money = await ev("game.board.money");
  await act();
  await click("[data-bake=petalbread] button:last-of-type");
  await ok("食べている", "game.meal.active");
  await adv(1);
  await shot("bakery-eat");
  await adv(EATING_SECONDS);
  await ok("食べ終えると1つ減り、効き目がつく", `!game.meal.active&&${harvest}.foods.petalbread===0&&game.shop.effect.kind==="reach"`);
  check("お金は減らない", await ev("game.board.money") === money);
  await ev("game.clock.set(300)");
  await adv(0.3);
  await shot("bakery-night");
  await ev("game.clock.set(0)");

  await stand({ x: -1.5, z: GARDEN.maxZ + 1 });
  await look(at({ x: 4, z: GARDEN.maxZ + 3 }), at({ x: -4, z: (GARDEN.minZ + GARDEN.maxZ) / 2 }), 0.42, 10);
  for (const season of ["spring", "summer", "autumn", "winter"]) {
    await ev(`game.features.get('weather').choose('${season}')`);
    await adv(0.5);
    await shot(`garden-${season}`);
  }
  await ev("game.features.get('weather').choose('spring');game.clock.set(300)");
  await adv(0.3);
  await shot("garden-night");
  await ev("game.features.get('weather').choose(null)");
}
