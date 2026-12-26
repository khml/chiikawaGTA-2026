// 大きな森の奥を歩く。木の上の家に昇って座り、望遠鏡をのぞき、降りる。きのこの谷で弾み、泉の切り株に座る。
import { DEEP_HALF, EXITS, ENTRY, SPRING, TREEHOUSE, VALLEY } from "../src/areas/forest/deep-plan.ts";
import { ladderFoot, TREE_DECK_HEIGHT } from "../src/areas/forest/treehouse.ts";
import { forest } from "../src/areas/forest/area.ts";
import { SEATS } from "../src/areas/forest/spring.ts";
import { PADS } from "../src/areas/forest/valley.ts";
import { seatsOf, SIZES } from "../src/area-sizes.ts";
import { scopeOf } from "../src/lookout-deck.ts";

export default async function ({ adv, check, cmd, ev, go, middleOf, ok, phone, shot, tap, wait }) {
  const middle = seatsOf(SIZES).forest;
  const inWoods = ({ x, z }) => ({ x: middle.x + x, z: middle.z + z });
  const house = inWoods(TREEHOUSE);
  const { face } = TREEHOUSE;
  const feature = "game.features.get('treehouse')";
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
  const promptIs = async (name, label) => {
    const text = await ev("document.getElementById('prompt').textContent");
    check(name, text.includes(label), text);
  };
  const look = async (from, to, pitch = 0.25, distance = 8) => {
    await ev(`Object.assign(game.view,{yaw:${Math.atan2(from.x - to.x, from.z - to.z)},pitch:${pitch},distance:${distance},target:null})`);
    await adv(0.3);
  };
  const dayAndNight = async (name) => {
    for (const [time, clock] of [["day", 0], ["night", 300]]) {
      await ev(`game.clock.set(${clock})`);
      await adv(0.3);
      await shot(`${name}-${time}`);
    }
    await ev("game.clock.set(0)");
    await adv(0.3);
  };
  const all = (condition) => `game.characters.every(c=>{const r=Math.hypot(c.position.x-(${house.x}),c.position.z-(${house.z}));return ${condition}})`;

  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");

  const foot = ladderFoot(house, face);
  await go(foot.x, foot.z);
  await look(foot, house, 0.1, 10);
  await ok("森は120m四方", `game.area.id==="forest"&&game.area.half===${DEEP_HALF}`);
  await promptIs("はしごの下で、のぼるボタンが出る", "はしごで木の家にのぼる");
  await dayAndNight("treehouse-foot");
  await act();
  await ok("4人とも木の上にいる", all(`Math.abs(c.position.y-${TREE_DECK_HEIGHT})<0.01&&r<3.6`));
  await promptIs("上で、降りるボタンが出る", "はしごを降りる");
  await dayAndNight("treehouse-deck");

  await jump();
  await ok("縁側に4人で座れる", `${feature}.sitting&&${all(`Math.abs(c.position.y-${TREE_DECK_HEIGHT})<0.01`)}`);
  await shot("treehouse-sit");
  await act();
  await ok("立てる", `!${feature}.sitting&&${feature}.aloft`);

  const scope = scopeOf(house, face);
  await ev(`(()=>{const p=game.characters[game.active].position;p.x=${scope.x};p.z=${scope.z}})()`);
  await adv(0.2);
  await promptIs("望遠鏡の前で、のぞくボタンが出る", "望遠鏡をのぞく");
  await act();
  await ok("望遠鏡をのぞくと大きく見える", "game.camera.fov<30");
  await dayAndNight("treehouse-scope");
  await act();
  await ok("望遠鏡をやめると元の大きさに戻る", "game.camera.fov>=50");

  await ev(`(()=>{const p=game.characters[game.active].position;p.x=${2 * house.x - scope.x};p.z=${2 * house.z - scope.z}})()`);
  await adv(0.2);
  await act();
  await ok("降りると4人とも地上にいる", `!${feature}.aloft&&${all("c.position.y<1&&r<8")}`);

  const valley = inWoods(VALLEY);
  const pad = { x: valley.x + PADS[0].x, z: valley.z + PADS[0].z };
  await go(valley.x + 6, valley.z - 6);
  await look({ x: valley.x + 6, z: valley.z - 6 }, valley);
  await dayAndNight("mushroom-valley");
  await ev(`(()=>{const p=game.characters[game.active].position;p.x=${pad.x};p.z=${pad.z}})()`);
  await ok("谷に、踏むと弾むきのこがある", `game.features.get('forest-touch').pads.pads.length===${PADS.length}`);

  const spring = inWoods(SPRING);
  const seat = { x: spring.x + SEATS[2].x, z: spring.z + SEATS[2].z };
  await go(seat.x, seat.z);
  await adv(0.3);
  await look(seat, spring, 0.3, 9);
  await dayAndNight("spring");
  await promptIs("泉の切り株の前で、座るボタンが出る", "水辺にすわる");
  await act();
  await ok("泉のほとりに座れる", "game.features.get('forest-touch').sitting");
  await shot("spring-sit");
  await act();
  await ok("立って、また歩ける", "!game.features.get('forest-touch').sitting&&game.characters[game.active].position.y===0");

  for (const id of [ENTRY, EXITS.north]) {
    const node = inWoods(forest.nodes[id]);
    const sign = inWoods(forest.signs.find(({ junction }) => junction === id));
    await go(node.x, node.z);
    await look(node, sign, 0.2, 5);
    await shot(`sign-${id}`);
  }
}
