// 掲示板で依頼を選び、案内に従って始めて終えるまでを操作で確かめる。続けて、自動操縦で5つの級を受ける。
import { meadow } from "../src/areas/meadow/area.ts";
import { RANKS } from "../src/notice-board.ts";
import { covered, spilled } from "./fits.mjs";
import { createPilot } from "./pilot.mjs";

const { notice: BOARD } = meadow;
const WEEDING = "草むしり";

export default async function (tools) {
  const { adv, brief, check, ev, go, ok, phone, reload, shot, wait, middleOf, cmd } = tools;
  const pilot = createPilot(tools);
  const press = async (selector, index = 0) => {
    await ev(`document.querySelectorAll(${JSON.stringify(selector)})[${index}].scrollIntoView({block:'nearest'})`);
    if (!phone) return ev(`document.querySelectorAll(${JSON.stringify(selector)})[${index}].click()`);
    const [x, y] = await middleOf(selector, index);
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 7, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(80);
  };
  const choose = async (label) => {
    const button = `#notice-items button[aria-label="${label}"]`;
    await press(button);
    // スティックを倒した直後の1回目のタップは、画面なしのChromeがクリックにしないことがある
    if (await ev("game.notice.open")) await press(button);
    await adv(0.1);
  };
  const title = "document.getElementById('mission-title').textContent";
  const open = async () => {
    await go(BOARD.x, BOARD.z);
    await adv(0.5);
    await pilot.use();
    await adv(0.2);
  };
  const quiet = () => ev("game.traffic.cars.length=0");

  await quiet();
  await go(BOARD.x, BOARD.z + 3);
  await adv(0.5);
  check("掲示板まで歩いて行ける", await pilot.go(BOARD, { reach: 0.6 }));
  await adv(0.2);
  await ok("そばに立つと「掲示板を見る」が出る", "!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('掲示板を見る')");
  await pilot.use();
  await adv(0.2);
  await ok("掲示板が開く", "game.notice.open");
  await ok("すべてのエリアの依頼と、お手伝いが並ぶ", `(()=>{const shown=[...document.querySelectorAll('#notice-items li div b')].map(b=>b.textContent);
    return game.areas.every(a=>a.missions.every(m=>shown.includes(m.title)))&&shown.includes('ラーメン屋のお手伝い')})()`);
  await ok("夜だけの依頼は、理由を示して選べない", "(()=>{const b=document.querySelector('[aria-label=\"案内する：夜の宝探し\"]');return b.disabled&&b.closest('li').textContent.includes('暗くなると')})()");
  await ok("ボタンは40px以上で、横にはみ出さない", `[...document.querySelectorAll('#notice button')].every(b=>{const r=b.getBoundingClientRect(),p=document.getElementById('notice').getBoundingClientRect();return r.height>=39.5&&r.left>=p.left&&r.right<=p.right+1})`);
  const hidden = await ev(covered("#notice button"));
  check("どのボタンも、送ると、ほかの部品に隠れずに押せる", !hidden, hidden);
  const wide = await ev(spilled("#notice"));
  check("文字が枠からはみ出さない", !wide, wide);
  await shot("1board");

  await choose(`案内する：${WEEDING}`);
  await ok("選ぶと閉じて、案内がその依頼を示し、その場では始めない", `!game.notice.open&&!game.board.active&&${title}==='掲示板の依頼：${WEEDING}'`);
  await shot("2guide");
  await press(phone ? "#menu-button" : "#quit");
  if (phone) await press("#menu button:nth-child(4)");
  await adv(0.1);
  await ok("案内は取り消せる", `game.notice.picked===null&&!${title}.startsWith('掲示板')`);
  if (phone) {
    await press("#menu-button");
    await ev("[...document.querySelectorAll('#menu button')].find((b)=>b.textContent==='依頼の掲示板').dataset.e2e='notice'");
    await press("#menu [data-e2e=notice]");
    await ok("「☰」からも掲示板を開ける", "game.notice.open");
  } else await open();
  // 依頼を終えるまでの道のりと、級の時間は、画面の大きさを使わない
  if (brief) return;
  await choose(`案内する：${WEEDING}`);

  const start = await ev(`game.areas[0].missions.find(m=>m.title==='${WEEDING}').start`);
  await quiet();
  await pilot.go(start, { until: "game.board.active", seconds: 40 });
  await ok("案内の場所へ行くと、選んだ依頼が始まる", `game.board.active&&game.board.mission.title==='${WEEDING}'&&game.notice.picked===null`);
  for (let i = 0; i < 12 && await ev("game.board.active"); i++) {
    const weed = await ev("(()=>{const p=game.characters[game.active].position;return [...game.board.targets].sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0]})()");
    await pilot.go(weed, { until: `!game.board.active||!game.board.targets.some(t=>t.x===${weed.x}&&t.z===${weed.z})`, seconds: 15 });
  }
  await ok("終えられる", `!game.board.active&&game.board.timesOf('${WEEDING}')===1&&game.board.money>0`);
  await reload();
  await quiet();
  await open();
  await ok("開き直しても、終えた回数が残る", `document.querySelector('[aria-label="案内する：${WEEDING}"]').closest('li').textContent.includes('終えた回数 1回')`);
  await press("#notice-close");

  // 時間の余りは、ゲームの中で進んだ時間で測る
  const count = () => ev("(()=>{const advance=game.advance.bind(game);window.__used=0;game.advance=s=>{if(game.board.active)window.__used+=s;advance(s)}})()");
  await count();
  for (const [i, grade] of RANKS.entries()) {
    await open();
    await choose(`${grade.name}を受ける`);
    const exam = await ev("game.areas.find(a=>a.id==='field').missions.find(m=>m.exam).start");
    await go(exam.x, exam.z + 3);
    await adv(0.5);
    await quiet();
    await ev("window.__used=0");
    await pilot.go(exam, { until: "game.board.active", seconds: 10 });
    await ok(`${grade.name}が始まる`, `game.board.active&&game.board.timeLeft<=${grade.seconds}&&game.board.text?.includes('${grade.name}')`);
    for (let n = 0; n < grade.count + 5 && await ev("game.board.active"); n++) {
      const weed = await ev("(()=>{const p=game.characters[game.active].position;return [...game.board.targets].sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0]})()");
      await pilot.go(weed, { until: `!game.board.active||!game.board.targets.some(t=>t.x===${weed.x}&&t.z===${weed.z})`, seconds: 15 });
    }
    const used = await ev("window.__used");
    console.log(`  ${grade.name}: ${used.toFixed(1)}秒 / ${grade.seconds}秒`);
    await ok(`${grade.name}に時間内で合格する`, `!game.board.active&&game.board.wallet.rank===${i + 1}`);
    check(`${grade.name}は、3割以上の時間が余る`, used * 1.3 <= grade.seconds, `${used.toFixed(1)}秒`);
  }
  await reload();
  await ok("開き直しても、級が残る", "game.board.wallet.rank===5");
  await open();
  await ok("合格した級は、もう一度選べる", "[...document.querySelectorAll('#notice .ranks button')].every(b=>!b.disabled)");
  await shot("3ranks");
}
