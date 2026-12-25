// 町めぐりバスに草原で乗り、となりの4つの町で順に降りる。乗り場の案内と、地図からの道案内も見る。
export default async function ({ adv, draw, ev, go, middleOf, ok, phone, cmd, reload, shot, tap, together }) {
  const tour = "game.features.get('tour-bus')";
  const bus = `${tour}.bus`;
  const label = "document.getElementById('prompt').textContent";
  const stands = JSON.parse(await ev(`JSON.stringify(${tour}.stands.map(({ id, name, x, z }) => ({ id, name, x, z })))`));
  const press = async (x, y) => {
    if (phone) {
      await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
    await adv(0.2);
  };
  const action = async () => {
    if (phone) await press(...await middleOf("#prompt"));
    else await tap("KeyE", "e");
    await adv(0.2);
  };
  const until = async (condition, seconds = 150) => {
    for (let i = 0; i < seconds && !(await ev(condition)); i++) await adv(1);
  };
  const hint = "document.body.innerText.includes('バスは無料')";

  const start = stands.findIndex(({ id }) => id === "tour-north");
  await together();
  await go(stands[start].x, stands[start].z);
  // 仲間を呼んだ知らせを読み終わるまで、案内は待つ
  await until(hint, 5);
  await ok("乗り場に初めて近づくと、無料で乗れることを知らせる", hint);
  await draw();
  await shot("0stop");
  await reload();
  await together();
  await go(stands[start].x, stands[start].z);
  await adv(0.8);
  await ok("開き直しても、同じ案内は出ない", `!${hint}`);

  const other = stands.find(({ id }) => id === "tour-south");
  await go(other.x, other.z);
  await adv(0.8);
  await ok("別の乗り場でも、もう出ない", `!${hint}`);
  await go(stands[start].x, stands[start].z);
  // もう停まっていたら、発車の間際かもしれないので、次に着くのを待つ
  await until(`${bus}.at !== ${start}`, 20);
  await until(`${bus}.at === ${start}`, 500);
  await adv(0.2);
  await ok("着くと「町めぐりバスに乗る」になる", `${label}.includes('町めぐりバスに乗る')`);
  await action();
  await adv(1);
  await ok("仲間も一緒に乗る", "game.characters.every((c) => c.riding)");
  const towns = { "tour-festival": "festival", "tour-beach": "beach", "tour-forest": "forest", "tour-field": "field" };
  for (let k = 1; k < stands.length + 1; k++) {
    const i = (start + k) % stands.length;
    const town = towns[stands[i].id];
    await until(`${bus}.at === null`, 20);
    await until(`${bus}.at === ${i}`);
    if (!town) continue;
    await action();
    await ok(`${stands[i].name}で、4人そろって降りる`, `game.characters.every((c) => !c.riding && Math.hypot(c.position.x - (${stands[i].x}), c.position.z - (${stands[i].z})) < 5)
      && (({ center, half }) => Math.max(Math.abs(game.characters[0].position.x - center.x), Math.abs(game.characters[0].position.z - center.z)) < half)(game.areas.find(({ id }) => id === '${town}'))`);
    await draw();
    await shot(`1${town}`);
    if (await ev(`${bus}.at === ${i}`)) {
      await go(stands[i].x, stands[i].z);
      await adv(0.2);
      await action();
    }
    await ok(`${stands[i].name}から、また乗れる`, "game.characters.every((c) => c.riding)");
  }
  await until(`${bus}.at === ${start}`);
  await action();

  await go(2, -22);
  if (phone) {
    await press(...await middleOf("#map"));
    await press(...await middleOf("#route-open"));
  } else await tap("KeyV", "v");
  await adv(0.3);
  const route = "game.features.get('route')";
  await ok("地図に、草原のバスと町めぐりバスの乗り場が出る", `${route}.open && ${route}.places().filter(({ kind }) => kind === 'bus').length === 11`);
  await draw();
  await shot("2map");
  await press(...await ev(`${route}.screenOf({ x: ${stands[start].x}, z: ${stands[start].z} })`));
  // 近くの印と重なる大きさの画面では、一覧から選ぶ
  await ev(`[...document.querySelectorAll('#route-map .choices button')].find((b) => b.textContent.includes('${stands[start].name}'))?.click()`);
  await ok("乗り場の印を押すと、その名前が出る", `document.querySelector('#route-map .info').textContent.includes('バス停：${stands[start].name}')`);
  await press(...await middleOf("#route-map .go"));
  await adv(0.3);
  await ok("「ここへ案内」で、足元の矢印が出る", `${route}.guidance.destination?.label === '${stands[start].name}' && ${route}.arrows > 0`);
  await shot("3guide");
}
