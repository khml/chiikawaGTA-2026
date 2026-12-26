// 町の住人の続きのある話を、キー（PC）かタッチ（スマートフォン）の操作で、始めから終わりまで進める。
// 長い道のりは近くまで移し、拾う、話す、調べる、読む操作はそのまま行う。
// 1本が長くならないよう、#story=<人> で話ごとに分ける。screens は小さい画面の収まりだけを見る。
import { createPilot } from "./pilot.mjs";
import { COUNTER_SPOT, LOG_SPOT, STEPS, TALK_SPOTS } from "../src/stories.ts";
import { paths } from "./paths.mjs";
import { PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.cast, paths.drawer, paths.sheet, paths.actions, paths.crew, paths.errands, paths.leisure, paths.screens,
    paths.stories, paths.storyViews, paths.touchControls],
  suites: [
    // 1本が長くならないよう、話す相手ごとに分ける。小さい画面は収まりだけを見る
    ...["cook", "gourmet", "bookseller", "explorer", "picnic", "cook2", "gourmet2", "bookseller2", "explorer2", "maruta"].flatMap((story) => [undefined, PHONES[0]].map((phone) => ({
      name: ["stories", story, phone?.join("x")].filter(Boolean).join("-"), file: "stories", phone, hash: `#story=${story}`,
    }))),
    ...PHONES.slice(1).map((phone) => ({ name: `stories-screens-${phone.join("x")}`, file: "stories", phone, hash: "#story=screens" })),
  ],
};

const RECORD = "chiikawa-town:stories";

export default async function (tools) {
  const { adv, check, ev, ok, phone, pressing, reload, shot, tap } = tools;
  const pilot = createPilot(tools);
  const me = "game.characters[game.active]";
  const stories = "game.features.get('stories').stories";
  const who = (await ev("new URLSearchParams(location.hash.slice(1)).get('story')"));

  const press = pressing({ scroll: "nearest", advance: 0.1 });
  const useAction = async () => {
    if (phone) await press("#prompt");
    else await tap("KeyE", "e");
    await adv(0.2);
  };
  const menu = async (label) => {
    await press("#menu-button");
    await ev(`[...document.querySelectorAll('#menu button')].find(b=>b.textContent.includes('${label}')).dataset.e2e='${label}'`);
    await press(`#menu [data-e2e='${label}']`);
  };
  const nightfall = async () => {
    if (await ev("game.night>=0.5")) return;
    if (phone) await menu("よる");
    else await tap("KeyN", "n");
    await adv(3);
  };
  const call = async () => {
    if (await ev("game.together")) return;
    if (phone) await menu("みんな");
    else await tap("KeyF", "f");
    await adv(0.5);
  };

  const sheetOpen = "(()=>{const s=document.getElementById('stories');return Boolean(s)&&!s.hidden})()";
  const prompt = () => ev("document.getElementById('prompt').hidden?'':document.getElementById('prompt').textContent");
  const chip = () => ev("document.getElementById('story-chip').hidden?'':document.getElementById('story-chip').textContent");
  const fits = async (name) => {
    const bad = await ev(`(()=>{const s=document.getElementById('stories'),r=s.getBoundingClientRect(),bad=[];
      if(s.hidden)bad.push('画面が出ていない');
      if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)bad.push('はみ出し');
      if(s.scrollWidth>s.clientWidth+1)bad.push('横に送れる');
      for(const b of s.querySelectorAll('button')){const q=b.getBoundingClientRect();
        if(q.height<40)bad.push(b.textContent+' が40px未満');if(b.scrollWidth>b.clientWidth+1)bad.push(b.textContent+' の字がはみ出し')}
      return bad.join('、')})()`);
    check(`${name}の画面が収まり、押す所は40px以上`, !bad, bad);
  };
  /** 会話を最後まで読む。読んだ行を返す。 */
  const read = async (photo) => {
    const lines = [];
    for (let i = 0; i < 12 && await ev(`Boolean(${sheetOpen}&&document.querySelector('#stories [data-story=next]'))`); i++) {
      lines.push(await ev("document.querySelector('#stories p.line').textContent"));
      if (photo && i === 0) {
        await fits(photo);
        await shot(photo);
      }
      await press("#stories [data-story=next]");
    }
    return lines;
  };

  const worldOf = ({ area, x, z }) => ev(`(()=>{const c=game.areas.find(a=>a.id==='${area}').center;return{x:c.x+${x},z:c.z+${z}}})()`);
  /** 場所の近くへ移してから、until が真になるまで、キーかスティックで歩く。 */
  const approach = async (spot, until, { from = [0, 2.2], swim = false } = {}) => {
    const to = await worldOf(spot);
    await ev(`${me}.position.set(${to.x + from[0]},0,${to.z + from[1]});game.view.target=null`);
    await adv(0.6);
    await pilot.go(to, { until, swim, seconds: 30, reach: 0.4 });
    await adv(0.2);
  };
  /** 住人が出かけていれば、いまの「おはなし」の場所。眠っていれば呼び鈴で起こす。 */
  const talkAt = async (name, label, scene) => {
    if (await ev(`Boolean(game.features.get('routine').stateOf('${name}').asleep)`)) {
      const bell = await ev(`(()=>{const s=game.features.get('routine').stateOf('${name}');return{x:s.x,z:s.z}})()`);
      await ev(`${me}.position.set(${bell.x},0,${bell.z + 1.2});game.view.target=null`);
      await adv(0.5);
      await useAction();
    }
    const at = await ev(`game.features.get('routine').signOf('${name}')`);
    const until = `(document.getElementById('prompt').textContent.includes('${label}とおはなし'))`;
    if (at) {
      // 出かけ先は世界の座標で返るので、そのまま近くへ移す
      await ev(`${me}.position.set(${at.x},0,${at.z + 1.5});game.view.target=null`);
      await adv(0.6);
      await pilot.go(at, { until, seconds: 30, reach: 0.4 });
      await adv(0.2);
    } else await approach(TALK_SPOTS[name], until);
    check(`${label}の立て札で「おはなし」が出る`, (await prompt()).includes(`${label}とおはなし`), await prompt());
    if (scene) await shot(`${scene}-sign`);
    await useAction();
  };
  const collect = async (spot, owner, scene) => {
    const got = `(!${stories}.progress('${owner}')||${stories}.step('${owner}').type!=='collect'||${stories}.progress('${owner}').got.includes('${spot.key}'))`;
    const to = await worldOf(spot);
    await ev(`${me}.position.set(${to.x},0,${to.z + 2.4});game.view.target=null`);
    await adv(0.6);
    if (scene) await shot(scene);
    await pilot.go(to, { until: got, seconds: 30 });
    await adv(0.3);
    await ok(`歩いて近づくと、${spot.key}が手に入る`, got);
  };
  const examine = async (spot, label, options, scene) => {
    await approach(spot, `document.getElementById('prompt').textContent.includes('${label}')`, options);
    check(`調べる場所で「${label}」が出る`, (await prompt()).includes(label), await prompt());
    if (scene) await shot(scene);
    await useAction();
  };
  const told = (name) => ev(`${stories}.told('${name}')`);

  /** 次の話に足りない仲良し度を、好きな物を渡して補う。立て札の画面を開いた状態で呼ぶ。 */
  const befriend = async (name, label) => {
    for (let i = 0; i < 4 && !(await ev("Boolean(document.querySelector('#stories [data-story=begin]'))")); i++) {
      await press("#stories header button");
      await adv(61);
      // 待つ間に住人が次の場所へ歩き出すので、朝に戻してから訪ね直す
      await ev("game.clock.set(0)");
      await adv(0.5);
      await talkAt(name, label);
      await press("#stories [data-story=gift]");
    }
  };
  const begin = async (name, label, scene) => {
    await talkAt(name, label, scene);
    if (scene) {
      await fits(`${label}の立て札`);
      await shot(`${scene}-resident`);
    }
    await befriend(name, label);
    await press("#stories [data-story=begin]");
    const lines = await read(scene && `${scene}-talk`);
    check(`${label}の話が始まる`, lines.length >= 2 && await ev(`Boolean(${stories}.progress('${name}'))`), lines);
  };
  const report = async (name, scene) => {
    await press("#stories [data-story=report]");
    return read(scene);
  };

  /** おうちに入って、机のそばで手紙を読む。 */
  const readLetter = async (name) => {
    const door = await ev(`(()=>{const l=game.areas.find(a=>a.shop).local.landmarks.find(l=>l.room==='home');return{x:l.x+Math.sin(l.face)*(l.r+.6),z:l.z+Math.cos(l.face)*(l.r+.6)}})()`);
    await ev(`${me}.position.set(${door.x},0,${door.z});game.view.target=null`);
    await adv(0.5);
    await useAction();
    await adv(0.5);
    await ok("おうちに入れる", "game.indoors&&game.room==='home'");
    for (let i = 0; i < 20 && !(await prompt()).includes("手紙を読む"); i++) await pilot.go({ x: 0, z: 0.4 }, { seconds: 0.5 });
    check("机のそばで「手紙を読む」が出る", (await prompt()).includes("手紙を読む"), await prompt());
    await useAction();
    await press(`#stories [data-letter=${name}]`);
    await fits("手紙");
    await shot(`9letter-${name}`);
    await ok("手紙が読める", "document.querySelectorAll('#stories p.line').length>=3");
    await press("#stories header button");
  };

  const seed = async (record) => {
    await ev(`localStorage.setItem('${RECORD}',${JSON.stringify(JSON.stringify(record))})`);
    await reload();
  };
  const setup = async () => {
    await ev("game.views.forEach(v=>v.traffic.cars.length=0);game.clock.set(0);game.board.money=1000");
    if (phone) await ev("dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch'}))");
    await adv(0.5);
  };

  /* ---- その後の話とまるた屋 ---- */
  const heard = (count) => ({ done: { cook: count, gourmet: count, bookseller: count, explorer: count, picnic: 1 } });
  const clockTo = async (time) => {
    await ev(`game.clock.set(${time})`);
    await adv(0.5);
  };
  const next = (name) => ev(`(()=>{const p=${stories}.progress('${name}');return p?p.step:null})()`);
  const startNext = async (name, label, scene) => {
    await talkAt(name, label);
    await press("#stories [data-story=begin]");
    const lines = await read(scene);
    check(`${label}の続きの話が始まる`, lines.length >= 2 && (await next(name)) === 0, lines);
  };
  const tell = async (name, label, scene) => {
    await talkAt(name, label);
    return report(name, scene);
  };
  const ask = async (name, label) => {
    await talkAt(name, label);
    await press("#stories [data-story=invite]");
    await read();
  };
  /** 途中で閉じて開き直しても、同じ段階から続く。 */
  const resumes = async (name) => {
    const before = await ev(`JSON.stringify(${stories}.progress('${name}'))`);
    await reload();
    await setup();
    await ok("開き直しても、同じ段階から続く", `JSON.stringify(${stories}.progress('${name}'))===${JSON.stringify(before)}`);
  };
  const lettersKept = async (names) => ok("前の手紙とお礼が残っている", `${JSON.stringify(names)}.every(n=>${stories}.lettered(n))&&game.shop.owned.has('soupPot')&&game.shop.owned.has('picnicRug')`);
  const takePhoto = async () => {
    const before = await ev("game.album.list.length");
    if (phone) await menu("写真を撮る");
    else await tap("KeyP", "p");
    await adv(1);
    await press("#photo-shoot");
    await tools.draw();
    await ok("写真が撮れる", `game.album.list.length===${before + 1}`);
    await press("#photo-close");
    await adv(0.3);
  };
  /** 朝か昼に出かけている住人を、持ち場の呼び鈴で呼び戻し、いつもの依頼を受けられることを見る。 */
  const callBack = async (name, label, time) => {
    // 移る前と後の場所がどちらも映らない、遠いエリアで待つ
    await approach({ area: "beach", x: 0, z: 0 }, "true");
    await clockTo(time);
    await ok(`${label}はまんなか町に出かけている`, `game.features.get('routine').stateOf('${name}').area==='まんなか町'`);
    await approach(TALK_SPOTS[name], `document.getElementById('prompt').textContent.includes('${label}を呼ぶ')`);
    check(`持ち場で「${label}を呼ぶ」が出る`, (await prompt()).includes(`${label}を呼ぶ`), await prompt());
    await useAction();
    await adv(1);
    await ok("呼ぶと持ち場に戻り、依頼を受ける相手になる",
      `(()=>{const s=game.features.get('routine').stateOf('${name}');return !s.walking&&s.area!=='まんなか町'&&game.villagers.list.some(v=>v.who==='${name}')&&Boolean(game.board.questOf('${name}'))})()`);
    await shot(`called-${name}`);
  };

  await setup();

  if (who === "cook2") {
    await seed(heard(3));
    await setup();
    await startNext("cook", "料理番", "1cook4");
    await clockTo(150);
    await talkAt("gourmet", "食いしん坊");
    check("朝でないと、味は聞けず、いつ聞けるかを案内する", await ev("!document.querySelector('#stories [data-story=invite]')&&document.getElementById('stories').textContent.includes('朝になったら')"));
    await press("#stories header button");
    await clockTo(0);
    await ask("gourmet", "食いしん坊");
    await resumes("cook");
    await ask("bookseller", "本屋");
    await ask("explorer", "探検家");
    await tell("cook", "料理番");
    check("4話が終わる", (await told("cook")) === 4);
    await startNext("cook", "料理番");
    await clockTo(0);
    await examine(STEPS.cook[4][0].spots[0], "湯気を見る", { from: [2, -1] }, "2steam");
    await read("3steam");
    await resumes("cook");
    await tell("cook", "料理番");
    check("5話まで終えられる", (await told("cook")) === 5);
    await callBack("cook", "料理番", 0);
    await lettersKept(["cook", "picnic"]);
    return;
  }

  if (who === "gourmet2") {
    await seed(heard(3));
    await setup();
    await startNext("gourmet", "食いしん坊");
    await examine(STEPS.gourmet[3][0].spots[0], "店番をする", { from: [0, 1.6] }, "1stall");
    await read();
    for (const [i, spot] of STEPS.gourmet[3][1].spots.entries()) await examine(spot, "品物を渡す", { from: [0, 1.6] }, i ? null : "2customers");
    await resumes("gourmet");
    await tell("gourmet", "食いしん坊");
    check("4話が終わる", (await told("gourmet")) === 4);
    await startNext("gourmet", "食いしん坊");
    await nightfall();
    await examine(STEPS.gourmet[4][0].spots[0], "おやつを届ける", { from: [-2, 1] }, "3farm");
    await read();
    await tell("gourmet", "食いしん坊");
    check("5話まで終えられる", (await told("gourmet")) === 5);
    await approach({ area: "beach", x: 0, z: 0 }, "true");
    await clockTo(281);
    await ok("夕方は、畑のそばでおやつを配っている", "game.features.get('routine').stateOf('gourmet').doing==='畑のそばでおやつを配っている'");
    await lettersKept(["gourmet", "picnic"]);
    return;
  }

  if (who === "bookseller2") {
    await seed(heard(3));
    await setup();
    await startNext("bookseller", "本屋");
    for (const [i, spot] of STEPS.bookseller[3][0].spots.entries()) {
      await examine(spot, "メモを読む", { from: [1.6, 1] }, `1note${i}`);
      if (!i) await resumes("bookseller");
    }
    await tell("bookseller", "本屋");
    check("4話が終わる", (await told("bookseller")) === 4);
    await startNext("bookseller", "本屋");
    await tell("bookseller", "本屋");
    await nightfall();
    await call();
    await examine(STEPS.bookseller[4][1].spots[0], "読み聞かせを聞く", { from: [1.6, 1.6] }, "2night");
    await read("3reading");
    check("5話まで終えられる", (await told("bookseller")) === 5);
    await approach({ area: "beach", x: 0, z: 0 }, "true");
    await clockTo(400);
    await ok("夜は、あずまやで本を読んでいて、眠っていない", "(()=>{const s=game.features.get('routine').stateOf('bookseller');return s.doing==='あずまやで本を読んでいる'&&!s.asleep})()");
    await lettersKept(["bookseller", "picnic"]);
    return;
  }

  if (who === "explorer2") {
    await seed(heard(3));
    await setup();
    await startNext("explorer", "探検家");
    for (const [i, spot] of STEPS.explorer[3][0].spots.entries()) {
      await approach(spot, "true", { from: [1, 1.5] });
      await takePhoto();
      check(`${i + 1}地区目の写真が数えられる`, i === 3 ? (await next("explorer")) === 1 : (await ev(`${stories}.progress('explorer').got.length`)) === i + 1);
      if (i === 1) await resumes("explorer");
    }
    await tell("explorer", "探検家");
    check("4話が終わる", (await told("explorer")) === 4);
    await startNext("explorer", "探検家");
    await tell("explorer", "探検家");
    await examine(STEPS.explorer[4][1].spots[0], "旗を立てる", { from: [0, 1.6] }, "1flag");
    await read();
    await shot("2flag-raised");
    await tell("explorer", "探検家");
    check("5話まで終えられる", (await told("explorer")) === 5);
    await callBack("explorer", "探検家", 150);
    await lettersKept(["explorer", "picnic"]);
    return;
  }

  if (who === "maruta") {
    await seed(heard(5));
    await setup();
    const intro = await read("1intro");
    check("8話がそろうと、お店の話が始まる", intro.length === 2 && (await next("maruta")) === 0, intro);
    await examine(LOG_SPOT, "話し合う", { from: [1.5, 1.5] }, "2log");
    await read("3talk");
    for (const [i, spot] of STEPS.maruta[0][1].spots.entries()) await collect(spot, "maruta", i ? null : "4parts");
    await examine(COUNTER_SPOT, "お店を組み立てる", { from: [0, 1.6] });
    await read();
    await fits("看板の色");
    await shot("5colors");
    await press("#stories [data-story=sign-blue]");
    await resumes("maruta");
    await ok("選んだ看板の色が残る", `${stories}.sign==='blue'`);
    await nightfall();
    await examine(COUNTER_SPOT, "お店を開ける", { from: [0, 1.8] }, "6open");
    await read("7customers");
    for (const [i, spot] of STEPS.maruta[0][4].spots.entries()) await examine(spot, "スープを運ぶ", { from: [0, 1.4] }, i ? null : "8serve");
    await resumes("maruta");
    await nightfall();
    await examine(COUNTER_SPOT, "お店にもどる", { from: [0, 1.6] });
    await read("9last");
    await ok("お店の話を終えて、小さな看板をもらえる", `${stories}.told('maruta')===1&&game.shop.owned.has('marutaSign')`);
    await clockTo(0);
    await clockTo(281);
    // 店番は歩いて来るので、道をふさがない所で待つ
    await approach({ area: "meadow", x: 0, z: 14 }, "true");
    await adv(60);
    await ok("夕方は、4人のうち1人が店番をする", "(()=>{const r=game.features.get('routine');return Boolean(r.keeper())&&r.stateOf(r.keeper()).doing==='まるた屋で店番をしている'})()");
    await examine(COUNTER_SPOT, "スープを飲む", { from: [0, 1.6] }, "10shop");
    check("スープを無料で飲める", (await ev("document.getElementById('toast').textContent")).includes("スープ"));
    await readLetter("maruta");
    await lettersKept(["cook", "picnic", "maruta"]);
    return;
  }

  if (who === "cook") {
    const [papers] = STEPS.cook[0];
    await ok("地図に、続きのある住人の印が4つ出る", "game.features.get('stories').stories.status('cook')==='ready'");
    await begin("cook", "料理番", "1");
    check("依頼の下に、話の次の目当てが出る", (await chip()).includes("紙切れ"), await chip());
    await collect(papers.spots[0], "cook", "2forest");
    await reload();
    await setup();
    await ok("開き直しても、拾った紙切れから続く", `${stories}.progress('cook').got.length===1`);
    await collect(papers.spots[1], "cook");
    await collect(papers.spots[2], "cook");
    await talkAt("cook", "料理番");
    await report("cook");
    check("1話が終わる", (await told("cook")) === 1);

    await begin("cook", "料理番");
    await collect(STEPS.cook[1][0].spots[0], "cook", "3beach");
    await talkAt("cook", "料理番");
    await report("cook");
    check("2話が終わる", (await told("cook")) === 2);

    // いまの依頼は、話の途中でも、同じ住人からこれまでどおり受けられる
    await begin("cook", "料理番");
    await ev(`(()=>{const v=game.areas.find(a=>a.id==='forest').center;${me}.position.set(v.x+9,0,v.z-2.6);game.view.target=null})()`);
    await adv(1);
    check("料理番の前では、いまの依頼がこれまでどおり受けられる", (await prompt()).includes("依頼をきく"), await prompt());
    await useAction();
    await ok("出前とラーメンの選び方が、これまでどおり出る", "document.getElementById('ramen').getClientRects().length>0");
    await press("#ramen-close");
    await ok("選び方を閉じて、話にもどれる", "!document.getElementById('ramen').getClientRects().length");
    await setup();

    await talkAt("cook", "料理番");
    await report("cook");
    check("スープを受け取ると、残りの秒が出る", /あと\d+秒/.test(await chip()), await chip());
    await talkAt("gourmet", "食いしん坊", "4soup");
    await report("cook", "4soup-talk");
    await talkAt("cook", "料理番");
    await report("cook");
    check("3話まで終えられる", (await told("cook")) === 3);
    await ok("お礼の置き物をもらえる", "game.shop.owned.has('soupPot')");
    await readLetter("cook");
    await ev("document.getElementById('toast').hidden=true");
    return;
  }

  if (who === "gourmet") {
    await begin("gourmet", "食いしん坊", "1");
    const spots = STEPS.gourmet[0][0].spots;
    for (const key of ["meadow", "festival", "beach"]) {
      await examine(spots.find((s) => s.key === key), "地図に書く", {}, key === "festival" ? "2stall" : null);
    }
    await talkAt("gourmet", "食いしん坊");
    await report("gourmet");
    check("1話が終わる", (await told("gourmet")) === 1);

    await begin("gourmet", "食いしん坊");
    check("夜が要る話は、夜になったらと案内する", (await chip()).includes("夜になったら"), await chip());
    await shot("3hint");
    await nightfall();
    for (const [i, spot] of STEPS.gourmet[1][0].spots.entries()) await collect(spot, "gourmet", i ? null : "4fruit");
    await talkAt("gourmet", "食いしん坊");
    await report("gourmet");
    check("2話が終わる", (await told("gourmet")) === 2);

    await begin("gourmet", "食いしん坊");
    await call();
    await examine(LOG_SPOT, "実を分ける", {}, "5log");
    await read("5log-talk");
    await talkAt("gourmet", "食いしん坊");
    await report("gourmet");
    check("3話まで終えられる", (await told("gourmet")) === 3);
    await ok("お礼の地図をもらえる", "game.shop.owned.has('foodMap')");
    await readLetter("gourmet");
    return;
  }

  if (who === "bookseller") {
    await begin("bookseller", "本屋", "1");
    for (const [i, spot] of STEPS.bookseller[0][0].spots.entries()) await collect(spot, "bookseller", i ? null : "2bookmark");
    await talkAt("bookseller", "本屋");
    await report("bookseller");
    check("1話が終わる", (await told("bookseller")) === 1);

    await begin("bookseller", "本屋");
    await approach({ area: "festival", x: 1.5, z: -8.2 }, "document.getElementById('prompt').textContent.includes('演奏する')", { from: [0, 2.5] });
    check("舞台の前で、これまでどおり「演奏する」が出る", (await prompt()).includes("演奏する"), await prompt());
    await ev("window.__t=0;game.concert.now=()=>window.__t;window.__to=(t)=>{let left;while((left=t-(game.concert.play?.time()??t))>1e-9){const d=Math.min(0.1,left);window.__t+=d;game.advance(d)}}");
    await useAction();
    await ok("演奏会が始まる", "game.board.active&&game.board.mission.title==='演奏会'");
    for (const at of await ev("game.board.play.score.chart")) {
      await ev(`window.__to(${at})`);
      await pilot.tapJump();
    }
    await ev("window.__to(game.concert.play.score.seconds+0.1)");
    await adv(8);
    const found = await read("3concert-talk");
    check("演奏のあと、箱が出てきたと分かる", found.join().includes("箱"), found);
    await examine(STEPS.bookseller[1][1].spots[0], "箱を開ける", { from: [1.5, 1] }, "4box");
    await read();
    check("2話が終わる", (await told("bookseller")) === 2);

    await begin("bookseller", "本屋");
    await press("#stories header button").catch(() => {});
    await talkAt("bookseller", "本屋");
    await press("#stories [data-story=report]");
    check("写真がないうちは、撮ってきてと言われる", (await ev("document.getElementById('toast').textContent")).includes("写真"));
    if (phone) await menu("写真を撮る");
    else await tap("KeyP", "p");
    await adv(1);
    await press("#photo-shoot");
    await tools.draw();
    await ok("写真が1枚撮れる", "game.album.list.length===1");
    await press("#photo-close");
    await talkAt("bookseller", "本屋");
    await report("bookseller", "5page");
    check("3話まで終えられる", (await told("bookseller")) === 3);
    await ok("お礼の名前入りの本をもらえる", "game.shop.owned.has('nameBook')");
    await readLetter("bookseller");
    return;
  }

  if (who === "explorer") {
    await begin("explorer", "探検家", "1");
    check("針の向きと距離で案内する", /針は.+（\d+m）/.test(await chip()), await chip());
    await shot("2compass");
    await examine(STEPS.explorer[0][0].spots[0], "掘ってみる", {}, "2dig");
    await read();
    await talkAt("explorer", "探検家");
    await report("explorer");
    check("1話が終わる", (await told("explorer")) === 1);

    await begin("explorer", "探検家");
    const rental = await ev("(()=>{const a=game.areas.find(a=>a.id==='beach');const s=a.sea.rental;return{x:a.center.x+s.x,z:a.center.z+s.z}})()");
    await ev(`${me}.position.set(${rental.x},0,${rental.z});game.view.target=null`);
    await adv(0.5);
    await useAction();
    const stone = STEPS.explorer[1][0].spots[0];
    await examine(stone, "石を調べる", { from: [-6.5, -1], swim: true }, "3islet");
    await read("3islet-talk");
    check("2話が終わる", (await told("explorer")) === 2);

    await begin("explorer", "探検家");
    await nightfall();
    await examine(STEPS.explorer[2][0].spots[0], "星を見る", { from: [2, 1.5] }, "4hill");
    await read();
    await talkAt("explorer", "探検家");
    await report("explorer");
    check("3話まで終えられる", (await told("explorer")) === 3);
    await ok("お礼のコンパスをもらえる", "game.shop.owned.has('oldCompass')");
    await readLetter("explorer");
    return;
  }

  const all = { cook: 3, gourmet: 3, bookseller: 3, explorer: 3 };

  if (who === "picnic") {
    await seed({ done: all });
    await setup();
    const intro = await read("1intro");
    check("4人の話がそろうと、最後の話が始まる", intro.length === 4 && await ev(`Boolean(${stories}.progress('picnic'))`), intro);
    for (const [name, label] of [["cook", "料理番"], ["gourmet", "食いしん坊"], ["bookseller", "本屋"], ["explorer", "探検家"]]) {
      await talkAt(name, label);
      await press("#stories [data-story=invite]");
      await read();
    }
    await ok("4人をさそうと、灯りの段階へ進む", `${stories}.progress('picnic').step===1`);
    await nightfall();
    for (const [i, spot] of STEPS.picnic[0][1].spots.entries()) await examine(spot, "灯りをともす", { from: [0, 1.6] }, i ? null : "2lantern");
    await ok("灯りを4つともすと、ピクニックの段階へ進む", `${stories}.progress('picnic').step===2`);
    await call();
    await examine(LOG_SPOT, "ピクニックを開く", {}, "3log");
    await ok("ピクニックが始まる", "game.features.get('stories').celebrating");
    check("ピクニックは、途中でおひらきにできる", (await prompt()).includes("おひらき"), await prompt());
    await adv(5);
    await shot("4picnic");
    await adv(5);
    await shot("5picnic");
    await adv(10);
    const words = await read("6words");
    check("4人がひと言ずつ話して終わる", words.length === 4, words);
    await ok("最後の話まで終えて、敷物をもらえる", `${stories}.told('picnic')===1&&game.shop.owned.has('picnicRug')`);
    await examine(LOG_SPOT, "ピクニックを開く", {}, "7again");
    await ok("終わったあとも、夜の丸太でピクニックを開ける", "game.features.get('stories').celebrating");
    await useAction();
    await ok("おひらきにすると、町の操作にもどる", "!game.features.get('stories').celebrating");
    await readLetter("picnic");
    return;
  }

  // screens。小さい画面で、掲示板、一覧、会話、読み返し、手紙が収まる
  await seed({ done: { cook: 3, gourmet: 1 }, open: { bookseller: { step: 0, got: [] } }, focus: "bookseller" });
  await setup();
  await shot("1chip");
  await menu("依頼の掲示板");
  await ev("document.querySelector('#notice li.story-row').scrollIntoView({block:'center'})");
  await ok("掲示板に、続きのある住人が並ぶ", "document.querySelectorAll('#notice li.story-row').length===3");
  await shot("2notice");
  await press("#notice-close");
  await menu("おはなし");
  await fits("一覧");
  await shot("3list");
  await press("#stories [data-history=cook]");
  await press("#stories [data-story=read-2]");
  await fits("読み返し");
  await shot("4history");
  await press("#stories header button");
  await menu("おはなし");
  await press("#stories [data-story=letters]");
  await press("#stories [data-letter=cook]");
  await fits("手紙");
  await shot("5letter");
  await press("#stories header button");
  await talkAt("gourmet", "食いしん坊");
  await fits("立て札");
  await shot("6resident");
  await befriend("gourmet", "食いしん坊");
  await press("#stories [data-story=begin]");
  await fits("会話");
  await shot("7talk");
  await press("#stories [data-story=skip]");
  await ok("会話は飛ばせて、話は進む", `!${sheetOpen}&&Boolean(${stories}.progress('gourmet'))`);
  await adv(3);
  await shot("8town");
}
