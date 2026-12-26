// 舟で山から海まで下れること、どの船着き場からも町へ歩けること、草原からどの町へも車と歩きで行けることを確かめる。
import { SIZES } from "../src/area-sizes.ts";
import { LANDINGS, nearestOnRiver, onRiver } from "../src/river.ts";
import { createPilot } from "./pilot.mjs";
import { createRower } from "./rower.mjs";
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.areas, paths.areaSizes, paths.layout, paths.walls, paths.boat, paths.river],
  suites: byScreen("wide-river", [undefined, PHONES[0]]),
};

const HOME = { bridge: "meadow" };

export default async function ({ adv, check, cmd, down, draw, ev, middleOf, ok, phone, shot, touch, up }) {
  const pilot = createPilot({ adv, cmd, down, ev, middleOf, phone, up });
  const { hold, steer } = createRower({ down, phone, touch, up });
  const boat = "game.features.get('boat')";
  const me = "game.characters[game.active].position";
  await ev("game.clock.set(100);game.views.forEach(v=>v.traffic.cars.length=0);document.querySelectorAll('button').forEach(b=>b.textContent==='とばす'&&b.click())");
  const stand = async ({ x, z }) => {
    await ev(`${me}.set(${x},0,${z});game.view.target=null`);
    await adv(0.5);
  };
  const halves = await ev("Object.fromEntries(game.areas.map(a=>[a.id,a.half]))");
  check("どの町も、表の広さで建っている", Object.entries(SIZES).every(([id, half]) => halves[id] === half), JSON.stringify(halves));

  const landing = (id) => LANDINGS.find((o) => o.id === id);
  await stand(landing("mountain").from);
  await pilot.use();
  await ev("[...document.querySelectorAll('#rack button')].find(b=>b.textContent==='自由にこぐ').click()");
  await adv(1);
  const goal = nearestOnRiver(landing("beach").to).along;
  let least = Infinity;
  let along = 0;
  for (let t = 0; t < 420 && goal - along > 3; t += 0.25) {
    const at = await ev(`${boat}.boat&&{x:${boat}.boat.x,z:${boat}.boat.z,heading:${boat}.boat.heading}`);
    if (!at) break;
    const near = nearestOnRiver(at);
    along = near.along;
    least = Math.min(least, -near.gap);
    await steer(at, onRiver(Math.min(goal, along + 7)));
    await adv(0.25);
  }
  await hold("");
  check("舟で、山のふもとから海辺の船着き場まで下れる", goal - along <= 3, `${along.toFixed()}/${goal.toFixed()}m`);
  check("下る間、舟はずっと水の上にいる", least > 0.4, `岸まで${least.toFixed(1)}m`);
  await draw();
  await shot("river-mouth");
  await pilot.use();
  await adv(0.5);

  const town = (id) => ev(`(()=>{const a=game.areas.find(o=>o.id==='${id}'),e=a.nodes.entry??Object.values(a.nodes)[0];return {x:e.x,z:e.z}})()`);
  for (const { id, name, from } of LANDINGS) {
    await stand(from);
    const area = HOME[id] ?? id;
    check(`${name}の船着き場から、町の道まで歩ける`, await pilot.go(await town(area), { reach: 2, seconds: 120 }) && (await ev("game.area.id")) === area, await ev(`${me}.x.toFixed()+','+${me}.z.toFixed()`));
  }

  const heart = await town("meadow");
  const others = Object.keys(halves).filter((id) => id !== "meadow");
  for (const id of others) {
    await stand(heart);
    check(`草原から${id}まで歩ける`, await pilot.go(await town(id), { reach: 2, seconds: 300 }), await ev(`${me}.x.toFixed()+','+${me}.z.toFixed()`));
  }
  const start = await ev("(()=>{const {x,z}=game.cars[0].state;return {x,z}})()");
  for (const id of others) {
    await ev(`(()=>{const s=game.cars[0].state;if(game.driving<0)${me}.set(s.x+Math.cos(s.heading)*1.4,0,s.z-Math.sin(s.heading)*1.4);else Object.assign(s,{x:${start.x},z:${start.z},speed:0});game.cars[0].damage.repair();game.view.target=null})()`);
    await adv(0.5);
    if ((await ev("game.driving")) < 0) {
      await pilot.use();
      await adv(0.8);
    }
    check(`草原から${id}まで車で行ける`, await pilot.go(await town(id), { reach: 4, seconds: 200 }), await ev("game.cars[0].state.x.toFixed()+','+game.cars[0].state.z.toFixed()"));
    await pilot.stop();
  }
  await ok("最後まで、町の景色が出ている", "game.area!==null&&game.drawn.triangles>0");
}
