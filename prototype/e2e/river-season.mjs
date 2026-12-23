// 橋のそばの川に舟を浮かべ、同じ所から、4つの季節の昼と夜と雨の川を撮り、浮かぶ物の入れ替わりと描く量を見る。
const LIMIT = 745774 * 1.2;
const SHOWN = "game.characters[0].object.parent.children.filter(o=>o.name.startsWith('river-')&&o.visible).map(o=>o.name.slice(6)).sort().join()";
const EXPECTED = {
  spring: ["petal", "glints,lamps,petal"],
  summer: ["lily", "firefly,glints,lamps,lily"],
  autumn: ["leaf", "glints,lamps,leaf"],
  winter: ["ice,snow", "glints,ice,lamps,snow"],
};

export default async function ({ adv, check, draw, ev, shot }) {
  const me = "game.characters[game.active].position";
  const weather = "game.features.get('weather')";
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  await ev("document.querySelectorAll('button').forEach(b=>b.textContent==='とばす'&&b.click())");
  await ev("document.getElementById('left').style.visibility='hidden'");
  const boat = "game.features.get('boat')";
  await ev(`${me}.set(-60,0,11)`);
  await adv(0.5);
  await ev(`${boat}.target({x:-60,z:11}).use()`);
  await ev("[...document.querySelectorAll('#rack button')].find(b=>b.textContent==='自由にこぐ').click()");
  // こぎ方の案内の吹き出しが消えてから撮る
  await adv(10);
  const look = async (name, expected, { season, sky = "sunny", clock }) => {
    await ev(`${weather}.choose('${season}');${weather}.set('${sky}');game.clock.set(${clock})`);
    // 流れで場所がずれないよう、撮るたびに舟を置き直す
    await ev(`Object.assign(${boat}.boat,{x:-70.6,z:22,heading:${Math.PI - 0.12},vx:0,vz:0});Object.assign(game.view,{yaw:${-0.12},pitch:0.68,distance:8,target:null})`);
    await adv(1.2);
    await draw();
    await shot(name);
    const triangles = await ev("game.drawn.triangles");
    const shown = await ev(SHOWN);
    console.log(`  ${name}: 三角形${triangles}、描画${await ev("game.drawn.calls")}回、${shown}`);
    check(`${name}で浮かぶ物が入れ替わる`, shown === expected, shown);
    check(`${name}で描く三角形が上限以内`, triangles <= LIMIT, `${triangles}`);
  };

  for (const [season, [day, night]] of Object.entries(EXPECTED)) {
    await look(`${season}-day`, day, { season, clock: 100 });
    await look(`${season}-night`, night, { season, clock: 330 });
  }
  await look("rain-day", "petal,ripple", { season: "spring", sky: "rain", clock: 100 });
  await look("rain-night", "glints,lamps,lily,ripple", { season: "summer", sky: "rain", clock: 330 });

  await ev(`${boat}.busy.use();${me}.set(0,0,0);game.view.target=null`);
  await adv(1);
  check("川から遠い所では、川に浮かぶ物を描かない", await ev(SHOWN) === "", await ev(SHOWN));
}
