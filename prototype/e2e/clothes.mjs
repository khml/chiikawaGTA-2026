// 服と着ぐるみを、4体が着た姿で並べる。
const WEAR = ["apron", "happi", "cape", "pajama", "dino", "star"];

export default async function ({ adv, check, draw, ev, ok, phone, shot }) {
  await ev("game.views.forEach(v=>v.traffic.cars.length=0);game.clock.set(0)");
  const { x, z } = await ev("({x:game.areas[0].center.x,z:game.areas[0].center.z})");
  const line = (turn) => ev(`game.characters.forEach((c,i)=>{c.position.set(${x}-1.65+i*1.1,0,${z}+9);c.object.rotation.y=${turn}})`);
  const look = (yaw, distance) => ev(`Object.assign(game.view,{yaw:${yaw},pitch:0.16,distance:${distance},target:null,sinceDrag:0})`);
  for (const id of WEAR) {
    await ev(`game.characters.forEach(c=>c.wear({hat:'crown',clothes:'${id}'}))`);
    for (const [side, turn] of [["front", 0], ["back", Math.PI], ["side", 1.1]]) {
      await line(turn);
      await look(0, phone ? 7 : 4.2);
      await adv(0.05);
      await line(turn);
      await draw();
      await shot(`${id}-${side}`);
    }
  }
}
