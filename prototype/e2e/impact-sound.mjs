// ぶつかる、壊れるときの効果音。耳では確かめられないので、鳴らした音の名前の記録を読む。
import { paths } from "./paths.mjs";

export const checks = {
  files: [paths.sound, paths.tuning, paths.impactSounds],
  suites: [{ name: "impact-sound" }],
};

export default async function ({ adv, check, down, ev, ok, tap, up, wait }) {
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  await tap("KeyQ", "q");
  for (let i = 0; i < 20 && !(await ev("game.audio.state==='running'")); i++) await wait(100);
  const heard = () => ev("game.audio.log.splice(0).map(({name})=>name)");

  // 車の横まで行って乗る。あとは車の状態を置き直して、相手へぶつける
  await ev(`(()=>{const s=game.cars[0].state;game.characters[game.active].position.set(s.x+Math.cos(s.heading)*1.5,0,s.z-Math.sin(s.heading)*1.5)})()`);
  await adv(0.3);
  await tap("KeyE", "e");
  await adv(0.8);
  await ok("車に乗る", "game.driving===0");

  /** pick で選んだ物へ、南から speed でぶつかる。相手がいるエリアへ移ってから走らせる。 */
  async function crash(pick, speed) {
    const target = await ev(`(()=>{const all=game.areas.flatMap(a=>a.obstacles);
      // 手前に別の物があると、先にそちらへ当たって違う音が鳴る
      const clear=o=>!all.some(p=>p!==o&&Math.abs(p.x-o.x)<(p.r??2)+1.6&&p.z>o.z-o.r&&p.z<o.z+o.r+4.5+(p.r??2));
      const o=game.areas.flatMap(a=>a.obstacles).filter(o=>"r" in o&&(${pick})(o)).find((o,_,found)=>found.length===1||clear(o))??null;return o&&{x:o.x,z:o.z,r:o.r,kind:o.kind}})()`);
    if (!target) return null;
    await ev(`(()=>{const c=game.cars[0];c.damage.repair();Object.assign(c.state,{x:${target.x},z:${target.z + target.r + 2.4},heading:Math.PI,speed:0})})()`);
    await adv(0.5);
    await heard();
    await ev(`game.cars[0].state.speed=${speed}`);
    await down("KeyW", "w");
    await adv(0.6);
    await up("KeyW", "w");
    return heard();
  }
  const expect = async (label, pick, speed, name) => {
    const names = await crash(pick, speed);
    check(label, names?.includes(name), names ? names.join() : "相手が見つからない");
  };

  await expect("茂みが散ると、がさっと鳴る", "o=>o.kind==='bush'", 5, "rustle");
  await expect("花が散ると、ふぁさっと鳴る", "o=>o.kind==='hibiscus'", 4, "rustle");
  await expect("木が倒れると、みしっどさっと鳴る", "o=>o.kind==='tree'||o.kind==='wood'", 7, "fell");
  await expect("木の小物が壊れると、からんと鳴る", "o=>o.kind==='table'||o.kind==='signboard'", 5, "clatter");
  await expect("風船が壊れると、ぽんと鳴る", "o=>o.kind==='balloons'", 4, "pop");
  await expect("干し草が壊れると、ばさっと鳴る", "o=>o.kind==='pile'", 5, "hay");
  await expect("壊れない物に当たると、ごつんと鳴る", "o=>o.kind==='rock'||o.kind==='stump'", 3, "bonk");
  await expect("壊れない物に強く当たると、低い音になる", "o=>o.kind==='rock'||o.kind==='stump'", 8, "bang");

  // 停めてある別の車の南から走らせる
  const parked = await ev("(({x,z})=>({x,z}))(game.cars[1].state)");
  await ev(`(()=>{const c=game.cars[0];c.damage.repair();Object.assign(c.state,{x:${parked.x},z:${parked.z + 4.5},heading:Math.PI,speed:0})})()`);
  await adv(0.5);
  await heard();
  await ev("game.cars[0].state.speed=6");
  await down("KeyW", "w");
  await adv(0.6);
  await up("KeyW", "w");
  const bumped = await heard();
  check("停めてある車にぶつかると、ごつんと鳴る", bumped.includes("bonk") || bumped.includes("bang"), bumped.join());

  await adv(2);
  await heard();
  for (const [amount, name, label] of [[50, "parts", "部品が外れる"], [75, "hiss", "煙が出る"], [100, "stall", "止まる"], [0, "repaired", "直る"]]) {
    await ev(`game.cars[0].damage.amount=${amount}`);
    await adv(0.2);
    const names = await heard();
    check(`車が${label}と、決めた音が鳴る`, names.includes(name), names.join());
  }

  // 傷みを置き換える間に車が止まって降ろされるので、乗り直してから確かめる
  await ev(`(()=>{const c=game.cars[0];c.damage.repair();const s=c.state;s.speed=0;
    game.characters[game.active].position.set(s.x+Math.cos(s.heading)*1.5,0,s.z-Math.sin(s.heading)*1.5)})()`);
  await adv(0.5);
  if (!(await ev("game.driving>=0"))) await tap("KeyE", "e");
  await adv(0.8);
  await ok("乗り直せる", "game.driving===0");
  await tap("KeyM", "m");
  const broken = () => ev("game.destruction.broken.size");
  const before = await broken();
  const crashed = await crash("o=>o.kind==='bush'&&!game.destruction.broken.has(o.id)", 6);
  const smashed = await broken() > before;
  const knocked = await crash("o=>o.kind==='rock'||o.kind==='stump'", 8);
  check("音を消していると、壊れる音もぶつかる音も鳴らない",
    smashed && crashed?.length === 0 && knocked?.length === 0 && await ev("game.driving===0"),
    `壊れた=${smashed} ${crashed} ${knocked}`);
  await tap("KeyM", "m");
}
