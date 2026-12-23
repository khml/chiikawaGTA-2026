// 依頼の途中で開き直し、「続きから」で最後まで終える、段階の始めから遊ぶ、「やめる」を選ぶ。
import { createPilot } from "./pilot.mjs";

const RECORD = "chiikawa-town:resume";
const NARROW = [[320, 568], [568, 320]];

export default async function (tools) {
  const { adv, check, cmd, ev, go, middleOf, ok, phone, reload, shot, tap, wait } = tools;
  const pilot = createPilot(tools);
  const me = "game.characters[game.active].position";
  const hidden = "document.getElementById('resume').hidden";
  const record = () => ev(`JSON.parse(localStorage.getItem('${RECORD}') ?? '{}').run ?? null`);
  const state = () => ev(`({ title: game.board.current?.title, active: game.board.active, stage: game.board.stageIndex,
    left: game.board.targets.length, time: game.board.timeLeft, money: game.shop.wallet.money })`);

  async function press(text) {
    const index = await ev(`[...document.querySelectorAll('#resume button')].findIndex(b => b.textContent === '${text}')`);
    const [x, y] = await middleOf("#resume button", index);
    if (phone) {
      await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
    await adv(0.3);
  }

  /** 依頼の開始の光に、外から入る。 */
  async function begin(area, title) {
    const { x, z, index } = await ev(`(() => { const area = game.areas.find(a => a.id === '${area}');
      const index = area.missions.filter(m => !m.night && !m.from && !m.spot).findIndex(m => m.title === '${title}');
      return { ...area.missions.find(m => m.title === '${title}').start, index } })()`);
    await go(x, z - 3);
    await adv(0.3);
    await ev(`game.board.index = ${index}; game.board.special = undefined`);
    await go(x, z);
    await adv(0.3);
    check(`「${title}」を受ける`, (await state()).title === title && (await state()).active, JSON.stringify(await state()));
  }
  async function visit(target) {
    await ev(`${me}.set(${target.x}, 0, ${target.z})`);
    await adv(0.3);
  }
  /** 残りを集め、最後の1つは歩いて取る。 */
  async function finish(title) {
    const before = (await state()).money;
    for (let i = 0; i < 20 && (await state()).active; i++) {
      const [target, left, stage] = await ev("[{ x: game.board.targets[0].x, z: game.board.targets[0].z }, game.board.targets.length, game.board.stageIndex]");
      if (left > 1 || stage + 1 < await ev("game.board.mission.stages.length")) await visit(target);
      else {
        await ev(`${me}.set(${target.x}, 0, ${target.z - 2.4}); game.view.target = null`);
        await adv(0.1);
        await pilot.go(target, { until: "!game.board.active" });
        await pilot.stop();
      }
    }
    const after = await state();
    check(`「${title}」を最後まで終えて、報酬をもらえる`, !after.active && after.money > before, JSON.stringify(after));
    check("終えた依頼の記録は残らない", await record() === null, JSON.stringify(await record()));
  }

  /** 選ぶ画面が出て、選ぶまで町が進まないことを見る。 */
  async function asked(title, picture) {
    await ok("選ぶ画面に、依頼の名前と2つのボタンが出る", `!${hidden} && game.features.get('resume').open
      && document.getElementById('resume').textContent.includes('${title}')
      && [...document.querySelectorAll('#resume button')].filter(b => b.getClientRects().length).map(b => b.textContent).join() === '続きから,やめる'`);
    const before = await ev(`[game.clock.time, localStorage.getItem('${RECORD}')]`);
    await adv(5);
    await tap("KeyE", "e");
    await tap("Escape");
    // キーを押すとPCの画面に切り替わるので、触れてスマートフォンの画面に戻す
    if (phone) await ev("dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' }))");
    await adv(1);
    const after = await ev(`[game.clock.time, localStorage.getItem('${RECORD}')]`);
    check("選ぶまで時間は進まず、閉じることもできない",
      JSON.stringify(after) === JSON.stringify(before) && !(await ev(hidden)) && !(await state()).active, JSON.stringify([before, after]));
    for (const [width, height] of phone ? [phone, ...NARROW] : [[]]) {
      if (width) {
        await cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
        await wait(300);
      }
      await ok(`${width ? `${width}x${height}` : "PC"}で、はみ出さず、押す所は40px以上`, `(() => {
        const panel = document.getElementById('resume'), box = panel.getBoundingClientRect();
        return box.left >= 0 && box.right <= innerWidth + .5 && box.top >= 0 && box.bottom <= innerHeight + .5
          && panel.scrollWidth <= panel.clientWidth && panel.scrollHeight <= panel.clientHeight + 1
          && [...panel.querySelectorAll('button')].filter(b => b.getClientRects().length)
            .every(b => { const r = b.getBoundingClientRect(); return r.width >= 40 && r.height >= 39.5 }) })()`);
      await shot(width ? `${picture}-${width}x${height}` : picture);
    }
    if (phone) await cmd("Emulation.setDeviceMetricsOverride", { width: phone[0], height: phone[1], deviceScaleFactor: 1, mobile: true });
  }

  await ok("記録がなければ、何も出さない", hidden);

  // 集めて回る依頼
  await begin("beach", "貝ひろい");
  for (let i = 0; i < 3; i++) await visit(await ev("game.board.targets[0]"));
  await adv(10);
  let before = await state();
  await reload();
  await asked("貝ひろい", "1ask");
  await press("続きから");
  await shot("2resumed");
  let now = await state();
  check("集めた数と残り時間を引き継いで再開する",
    now.active && now.left === before.left && now.time <= before.time && now.time > before.time - 2, JSON.stringify([before, now]));
  await reload();
  await press("続きから");
  check("開き直しを繰り返しても、残り時間は増えない", (await state()).time <= now.time, JSON.stringify([now, await state()]));
  await finish("貝ひろい");
  await reload();
  await ok("終えたあとに開き直しても、選ぶ画面は出ない", hidden);

  // 届ける依頼。荷物を積んだ車ごと
  await begin("beach", "うきわのお届け");
  await visit(await ev("game.board.targets[0]"));
  await visit(await ev("game.board.targets[0]"));
  await ev(`(() => { const car = game.cars.map(c => ({ c, gap: c.distanceTo(${me}) })).sort((a, b) => a.gap - b.gap)[0].c;
    ${me}.set(car.exits()[0].x, 0, car.exits()[0].z) })()`);
  await adv(0.3);
  await tap("KeyE", "e");
  await adv(1);
  await ok("届ける途中で、車に乗る", "game.driving >= 0 && game.board.stageIndex === 1");
  before = await state();
  const parked = await ev("(({ x, z }) => ({ x, z }))(game.cars[game.driving].state)");
  const driven = await ev("game.driving");
  await reload();
  if (phone) await ev("dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' }))");
  await press("続きから");
  now = await state();
  check("届け先の残りを引き継いで再開する", now.stage === 1 && now.left === before.left, JSON.stringify([before, now]));
  const car = await ev(`(() => { const car = game.cars[${driven}];
    return { driving: game.driving, x: car.state.x, z: car.state.z, gap: car.distanceTo(${me}) } })()`);
  check("車は元の所にあり、降りてそばに立っている",
    car.driving === -1 && Math.hypot(car.x - parked.x, car.z - parked.z) < 0.5 && car.gap < 2.5, JSON.stringify([parked, car]));
  await shot("3car");
  await finish("うきわのお届け");

  // play を持つ依頼
  await begin("beach", "貝もぐり");
  await visit(await ev("game.board.targets[0]"));
  await tap("Space", " ");
  await adv(2.5);
  before = await state();
  check("1つ目の貝を取る", before.left === 7, JSON.stringify(before));
  await reload();
  await press("続きから");
  now = await state();
  check("play を持つ依頼は、段階の始めから、残り時間はそのままで再開する",
    now.active && now.left === 8 && now.time <= before.time && now.time > before.time - 2, JSON.stringify([before, now]));
  await shot("4diving");

  // 選んで「やめる」
  before = await state();
  await reload();
  await press("やめる");
  now = await state();
  check("「やめる」を選ぶと、報酬も罰もなく町を歩ける",
    !now.active && now.money === before.money && await ev(hidden) && await record() === null, JSON.stringify(now));
  await reload();
  await ok("やめた依頼は、次に開いても聞かれない", hidden);

  // 舞台の上の遊び
  const stage = await ev("game.areas.find(a => a.id === 'festival').missions.find(m => m.spot).start");
  await visit(stage);
  await ev("game.board.begin()");
  await adv(1.5);
  await ok("演奏会が始まる", "game.concert.active");
  await reload();
  await press("続きから");
  await adv(0.5);
  await ok("演奏会は、曲の始めから再開する", "game.concert.active && game.board.active && game.concert.play.results.length === 0");
  await shot("5concert");
  await ev("game.board.cancel()");
  await adv(0.3);

  // 壊れた記録と、なくなった依頼
  for (const [label, text] of [["壊れた記録", "{"], ["なくなった依頼の記録",
    JSON.stringify({ run: { id: "a", area: "meadow", title: "なくなった依頼", mark: "x", stage: 0, left: [0], timeLeft: 10,
      retry: 0, times: 0, who: 0, together: false, x: 0, z: 0, car: null }, ended: [] })]]) {
    await ev(`localStorage.setItem('${RECORD}', ${JSON.stringify(text)})`);
    await reload();
    await ok(`${label}があっても、ふつうに遊び始められる`, `${hidden} && !game.board.active`);
  }
  const start = await ev(`({ x: ${me}.x, z: ${me}.z })`);
  await ev("game.view.target = null");
  await tap("Space", " ");
  await adv(0.2);
  await ok("そのまま動ける", `${me}.y > 0 || ${me}.x !== ${start.x}`);
}
