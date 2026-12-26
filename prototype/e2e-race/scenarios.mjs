const press = (ev, selector) => ev(`document.querySelector('${selector}').click()`);

const center = (ev, selector) => ev(`(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);

async function tap(ev, touch, selector) {
  await touch([{ id: 1, ...await center(ev, selector) }]);
  await touch([]);
}

const key = async (cmd, code, type = "press") => {
  const name = { Enter: "Enter", Space: " ", Escape: "Escape", KeyE: "e", KeyM: "m" }[code] ?? code;
  const virtual = { Enter: 13, Space: 32, Escape: 27, ArrowLeft: 37, ArrowRight: 39, KeyE: 69, KeyM: 77 }[code];
  const base = { code, key: name, windowsVirtualKeyCode: virtual };
  if (type !== "up") await cmd("Input.dispatchKeyEvent", { type: "keyDown", ...base, ...(code === "Enter" ? { text: "\r" } : code === "Space" ? { text: " " } : {}) });
  if (type !== "down") await cmd("Input.dispatchKeyEvent", { type: "keyUp", ...base });
};

export const scenarios = [
  {
    name: "キーだけ",
    hash: "",
    async run({ ev, check, shot, until, cmd }) {
      await until("race.screen === 'title'", 30);
      await shot("fb-title");
      check("パソコンでは指用の操作を出さず、キーの説明が出る", await ev("document.body.className === 'keyed' && document.querySelector('#howto').innerText.includes('Space') && document.querySelector('#howto .touch-only').offsetParent === null"));
      await key(cmd, "Enter");
      await until("race.lesson === 'steer'", 20);
      // 撮影を待つ間にも自動でカーブへ進むため、視点は練習開始直後の直線で比べる
      const [yaw, heading, start] = await ev("[race.yaw, race.kart.heading, race.state.time]");
      await key(cmd, "ArrowLeft", "down");
      await until(`race.state.time >= ${start + 0.65}`, 20);
      check("左に切っても視点は車と一緒に振られない", await ev(
        `race.kart.heading - ${heading} > 0.25 && Math.abs(race.yaw - ${yaw}) < 0.1`));
      await key(cmd, "ArrowLeft", "up");
      await key(cmd, "ArrowRight", "down");
      await until("race.lesson === 'drift'", 20);
      check("左右に曲がるとドリフトの説明が出る", await ev("document.querySelector('#lesson').textContent.includes('Space')"));
      await key(cmd, "Space", "down");
      await until("race.lesson === 'dash'", 20);
      check("Space を押し続けて火花が出るとダッシュの課題になる", await ev("race.kart.level >= 1"));
      await key(cmd, "Space", "up");
      await key(cmd, "ArrowRight", "up");
      await until("race.lesson === 'parcel'", 20);
      check("Space を離してダッシュすると包みの課題になる", await ev("race.sound.log.includes('dash')"));
      // 操作を止めたまま時間だけ進めて、道の包みを実際に拾う
      await ev("for (let i = 0; i < 90 && race.lesson === 'parcel'; i++) race.advance(1)");
      check("包みを拾うと E の説明が出る", await ev("race.lesson === 'item' && race.state.held !== null && document.querySelector('#lesson').textContent.includes('E')"));
      await key(cmd, "KeyE");
      await until("race.lesson === 'done'", 20);
      check("E でアイテムを使うと練習が終わり、次のボタンを選べる", await ev("race.state.held === null && document.activeElement.id === 'leave'"));
      await shot("fb-done");
      await key(cmd, "Enter");
      await until("race.screen === 'select'", 10);
      await key(cmd, "ArrowRight");
      await key(cmd, "Enter");
      await until("race.screen === 'race'", 10);
      check("矢印とEnterでコースを選んで走り出せる", await ev("race.course.id === 'beach' && race.lesson === null"));
      await key(cmd, "Space", "down");
      await key(cmd, "Space", "up");
      await key(cmd, "KeyM");
      check("走っている間は M で音を消せて、Space で画面が変わらない", await ev("!race.sound.on && race.screen === 'race'"));
      await ev("race.advance(180)");
      await until("!document.querySelector('#result').hidden", 20);
      await key(cmd, "Enter");
      await until("race.state.finished === null && race.screen === 'race'", 20);
      check("ゴール後は Enter でもう一度同じコースを走れる", await ev("race.course.id === 'beach'"));
      await key(cmd, "Escape");
      await until("race.screen === 'select'", 10);
      check("Esc でレースをやめてコース選びへ戻れる", await ev("document.activeElement === document.querySelector('#courses button')"));
      await key(cmd, "Escape");
      await until("race.screen === 'title'", 10);
      check("レースから表題へ戻るとスタート前の4台に戻る", await ev("race.karts.length === 4 && race.state.time === 0 && race.course.id === 'meadow'"));
      await key(cmd, "Enter");
      check("2回目からは、練習を挟まずにコース選びになる", await ev("race.screen === 'select'"));
    },
  },
  {
    name: "練習の説明を読んでから走る",
    hash: "",
    phone: [844, 390],
    async run({ ev, check, shot, until, touch }) {
      await press(ev, "#begin");
      // 修正前は手を離しているだけで約6秒後に包みを拾い、4番目の説明が飛んだ
      await ev("race.advance(8)");
      check("待っている間に道具を拾わず、最初の課題から始められる", await ev(
        "race.lesson === 'steer' && race.state.held === null && document.querySelector('#item').textContent === '―'"));
      await ev("race.advance(0.65, { steer: 1 }); race.advance(0.6, { steer: -1 })");
      check("左右に曲がるとドリフトの課題になる", await ev("race.lesson === 'drift'"));
      const [dash, parcel, step, hint] = await ev(`(() => {
        race.advance(0.95, { steer: -1, drift: true });
        const charged = race.lesson;
        race.advance(1.5);
        return [charged, race.lesson, document.querySelector('#step').innerText, document.querySelector('#lesson').innerText];
      })()`);
      check("火花が出るとダッシュの課題になる", dash === "dash");
      check("ダッシュして1.5秒後も4番目の包みの説明が見える", parcel === "parcel" && step.includes("4/5") && hint.includes("包み"));
      await shot("fb-parcel");
      await ev("for (let i = 0; i < 90 && race.lesson === 'parcel'; i++) race.advance(1)");
      check("包みを拾ったら5番目の説明と道具の名前が出る", await ev(
        "race.lesson === 'item' && document.querySelector('#step').innerText.includes('5/5') && ['かさ', 'どんぐり'].includes(document.querySelector('#item').innerText)"));
      await tap(ev, touch, "#item");
      await until("race.lesson === 'done'", 10);
      check("道具を使い終えるとコース選びに進める", await ev(
        "race.state.held === null && document.querySelector('#leave').innerText === 'コースを選ぶ'"));
    },
  },
  {
    name: "練習をとばす",
    hash: "",
    async run({ cmd, until, check, ev, shot }) {
      await key(cmd, "Enter");
      await until("race.lesson === 'steer'");
      await shot("fb-practice");
      await key(cmd, "Escape");
      await until("race.screen === 'select'");
      await key(cmd, "Escape");
      check("練習をとばして表題へ戻ると練習用の1台から4台に戻る", await ev(
        "race.screen === 'title' && race.lesson === null && race.karts.length === 4 && race.state.time === 0"));
      await key(cmd, "Enter");
      await until("race.screen === 'select'");
      await cmd("Page.reload");
      await until("globalThis.race?.screen === 'title'");
      await key(cmd, "Enter");
      check("とばした後は開き直しても練習が自動で始まらない", await ev("race.screen === 'select'"));
      await key(cmd, "Escape");
      await key(cmd, "ArrowRight");
      await key(cmd, "Enter");
      check("表題からキーで練習をやり直せる", await ev("race.screen === 'race' && race.lesson === 'steer'"));
    },
  },
  {
    name: "表題とコース",
    hash: "",
    phone: [844, 390],
    async run({ ev, check, shot, until, cmd }) {
      await until("race.screen === 'title'", 30);
      await shot("m5-title");
      check("表題に名前が出て、レースは進まない", await ev("document.querySelector('#title h1').textContent === 'くさはらグランプリ' && race.advance !== undefined && race.state.time === 0"));
      await press(ev, "#begin");
      check("初めての人は練習から始まる", await ev("race.screen === 'race' && race.lesson === 'steer'"));
      check("指の練習ではキーの名前を出さずにとばせる", await ev("document.querySelector('#leave').innerText === 'とばす'"));
      await shot("fb-practice-touch");
      await press(ev, "#leave");
      check("4コースを選べる", await ev("[...document.querySelectorAll('#courses button')].map((b) => b.textContent).join() === 'くさはら,はまべ,もりのみち,ゆきやま'"));
      await shot("m4-select");
      for (const [index, id] of ["meadow", "beach", "forest", "snow"].entries()) {
        await press(ev, `#courses button:nth-child(${index + 1})`);
        await ev("race.advance(3.1); race.advance(4, { steer: 0 }, true)");
        check(`${id}を選ぶとそのコースで走り出す`, await ev(`race.course.id === '${id}' && race.screen === 'race' && race.kart.speed > 5`));
        await shot(`m4-${id}`);
        if (id !== "snow") await ev("document.querySelector('#choose').click()");
      }
      let jumped = false;
      for (let i = 0; i < 250 && !jumped; i++) jumped = await ev("race.advance(0.2, { steer: 0 }, true), race.kart.y > 0.5");
      check("ゆきやまの台で跳ぶ", jumped);
      await shot("m4-jump");
      check("跳んだあと着地して走り続ける", await ev("race.advance(2, { steer: 0 }, true), race.kart.y === 0 && race.kart.speed > 5"));
      await cmd("Input.dispatchKeyEvent", { type: "keyDown", code: "ArrowUp", key: "ArrowUp" });
      check("合図とダッシュなどの効果音を鳴らし、曲が流れる", await ev("race.advance(0.1), ['count', 'go'].every((c) => race.sound.log.includes(c))"));
      await until("race.sound.music.played > 0", 20);
      await press(ev, "#sound");
      check("音を消せる", await ev("!race.sound.on && document.querySelector('#sound').textContent === '音なし'"));
      await ev("location.reload()");
      await until("globalThis.race?.screen === 'title'", 60);
      check("開き直しても音は消えたまま", await ev("!race.sound.on"));
    },
  },
  {
    name: "1位",
    async run({ ev, check, shot }) {
      await ev("race.advance(3.1)");
      // 勝ち負けが道具の運で変わらないよう、相手より速い車で走らせる
      for (let i = 0; i < 200 && !(await ev("race.state.finished")); i++) await ev("race.give('umbrella'); race.advance(1, { steer: 0 }, 1.3)");
      await ev("race.advance(0.5); for (let i = 0; i < 40; i++) race.advance(1 / 60, { steer: 0 }, true)");
      await shot("m5-goal");
      check("1位の順位が出て紙吹雪が舞い、効果音が鳴る", await ev("race.state.won && document.querySelector('#place').textContent === '1位でゴール！' && race.sound.log.includes('goal')"));
    },
  },
  {
    name: "自動測定の入口",
    hash: "bench.html",
    phone: [640, 320],
    async run({ check, until, ev, touch }) {
      await until("!document.querySelector('#bench-progress').hidden", 30);
      check("アドレスを編集せずに開くだけで測定が始まる", await ev("race.screen === 'race' && document.querySelector('#bench-progress span').textContent.includes('測定中')"));
      await tap(ev, touch, "#bench-progress a");
      await until("globalThis.race?.screen === 'title' && !location.hash && location.search === '?play'");
      check("測定を途中でやめてレースの表題に進める", await ev("race.karts.length === 4 && !document.querySelector('#title').inert"));
    },
  },
  {
    name: "測定",
    hash: "bench.html#bench=1",
    phone: [320, 568],
    async run({ check, until, ev, cmd, shot, touch }) {
      await until("!document.querySelector('#bench-progress').hidden");
      check("自動走行中にコース名、進み具合と遊ぶ入口が出る", await ev(`
        /測定中 [1-4]\\/4　/.test(document.querySelector('#bench-progress span').textContent)
        && document.querySelector('#bench-progress span').textContent.includes(race.course.name)
        && !!document.querySelector('#bench-progress a').offsetWidth`));
      await shot("bench-progress");
      await until("!document.querySelector('#bench').hidden", 120);
      const title = await ev("document.querySelector('#report strong').textContent");
      const results = await ev("[...document.querySelectorAll('#report tbody tr')].map(row => [...row.cells].map(cell => cell.textContent))");
      await shot("bench-results");
      check("小さい画面でも結果とコピー、遊ぶボタンが収まる", await ev(`
        document.querySelector('#bench').scrollWidth <= innerWidth &&
        [...document.querySelectorAll('#report, #report button, #report a')].every(node => {
          const r = node.getBoundingClientRect();
          return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
        })`));
      check("測定ページに表題までの秒数が出る", /^表題まで \d+\.\d{3}秒$/.test(title));
      check("4コースそれぞれの平均と遅い所のfpsが出る", results.length === 4 &&
        ["くさはら", "はまべ", "もりのみち", "ゆきやま"].every((name, i) =>
          results[i][0] === name && results[i].length === 3 && results[i].slice(1).every(value => /^\d+\.\d$/.test(value))));
      const expected = ["くさはらグランプリ", title, ...results.map(([name, mean, slow]) => `${name}　平均 ${mean}fps　遅い所 ${slow}fps`)].join("\n");
      await cmd("Browser.grantPermissions", { origin: await ev("location.origin"), permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
      await press(ev, "#report button");
      await until("document.querySelector('#report [role=status]').textContent.includes('コピーしました')");
      check("結果を1回でコピーすると、表の数値をそのまま貼り付けられる", await ev("navigator.clipboard.readText()") === expected);
      // 直前の成功が残っていると、HTTPでコピーが失敗しても結果の比較が通る
      await ev("navigator.clipboard.writeText('')");
      await ev(`Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
        document.addEventListener("copy", () => { window.copiedSelection = true; }, { once: true });`);
      await tap(ev, touch, "#report button");
      await until("window.copiedSelection", 10);
      await ev("delete navigator.clipboard");
      check("HTTPでClipboard APIがなくても、タップで全コースの結果をコピーできる", await ev("navigator.clipboard.readText()") === expected);
      await ev(`Object.defineProperty(navigator, 'clipboard', {value: {writeText: async () => { throw Error('コピー拒否'); }}});
        document.execCommand = () => false;`);
      await press(ev, "#report button");
      await until("document.querySelector('#report [role=status]').textContent.includes('長押し')");
      check("コピーが拒否されても結果の全文が選択され、手動でコピーできる", await ev(`(() => {
        const box = document.querySelector('#report textarea');
        return !box.hidden && box === document.activeElement && box.value.slice(box.selectionStart, box.selectionEnd);
      })()`) === expected);
      await shot("bench-manual");
      await press(ev, "#report a");
      await until("globalThis.race?.screen === 'title' && !location.hash && location.search === '?play'");
      check("結果からレースへ進むと自動測定に戻らない", await ev("!document.querySelector('#title').hidden && !document.querySelector('#title').inert"));
    },
  },
  {
    name: "演出",
    phone: [844, 390],
    async run({ ev, check, shot }) {
      await ev("race.advance(3.1); race.advance(2, { steer: 0 }, true)");
      // 画面の繰り返しが間に入るとドリフトが離れるので、進めるのと読むのを1回で行う
      check("ドリフトをためると青い火花が出る", await ev("race.advance(1, { steer: 1, drift: true }), race.state.spark === '#4fb4ff'"));
      check("抜けると「ダッシュ！」と速さの線が出る", await ev("race.advance(0.1), !document.querySelector('#lines').hidden && document.querySelector('#notice').textContent === 'ダッシュ！'"));
      await shot("m2-dash");
      check("ダッシュが終わると線と文字が消え、ダッシュの音が鳴っている", await ev("race.advance(2, { steer: 0 }, true), document.querySelector('#lines').hidden && document.querySelector('#notice').textContent !== 'ダッシュ！' && race.sound.log.includes('dash')"));
    },
  },
  {
    name: "道具",
    phone: [844, 390],
    async run({ ev, check, shot, touch, cmd, wait, until }) {
      await ev("race.advance(3.1)");
      await ev("race.give('umbrella')");
      await until("document.querySelector('#item').textContent === 'かさ'", 20);
      const spot = await center(ev, "#item");
      await touch([{ id: 1, ...spot }]);
      await wait(100);
      await touch([]);
      await until("race.state.shield > 0", 20);
      check("枠のボタンでかさを開ける", await ev("race.state.held === null"));
      await shot("m3-umbrella");
      await ev("race.give('acorn')");
      await cmd("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyE", key: "e" });
      await cmd("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyE", key: "e" });
      await until("race.state.held === null", 20);
      check("キーでどんぐりを使える", await ev("race.state.held === null"));
      check("アイテムの音が鳴る", await ev("race.sound.log.includes('item')"));
      await shot("m3-acorn");
    },
  },
  {
    name: "レース",
    async run({ ev, check, shot }) {
      await ev("race.advance(5, { steer: 0 }, true)");
      await shot("m2-race");
      check("順位と周回が出る", await ev("/^[1-4]位$/.test(document.querySelector('#rank').textContent) && document.querySelector('#lap').textContent === '1/3しゅう'"));
      await ev("race.advance(150, { steer: 0 }, true)");
      await shot("m2-goal");
      check("3周するとゴールして、順位の一覧が出る", await ev("race.state.finished > 0 && race.state.lap === 3 && !document.querySelector('#result').hidden && document.querySelectorAll('#order li').length === 4"));
    },
  },
  {
    name: "走り",
    phone: [844, 390],
    async run({ ev, check, shot, touch, wait, until }) {
      check("合図の前は3から数える", await ev("race.state.countdown > 0 && document.querySelector('#notice').textContent !== ''"));
      await shot("m2-countdown");
      await ev("race.advance(3.1)");
      const before = await ev("race.kart");
      await until("race.kart.speed > 5");
      check("何も押さなくても前へ進む", await ev("race.kart.speed > 5"));
      await ev("race.advance(2)");
      check("走った距離が増える", await ev(`Math.hypot(race.kart.x - ${before.x}, race.kart.z - ${before.z}) > 10`));
      const spot = (selector, dx = 0) => ev(`(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); return { x: r.x + r.width / 2 + ${dx}, y: r.y + r.height / 2 }; })()`);
      const steer = { id: 1, ...(await spot("#steer", 60)) };
      const drift = { id: 2, ...(await spot("#drift")) };
      const heading = await ev("race.kart.heading");
      await touch([steer, drift]);
      await until("race.kart.drift === -1 && race.kart.level >= 1", 40);
      await shot("m1-drift");
      check("指2本で、右へ曲がりながらドリフトできる", await ev(`race.kart.drift === -1 && race.kart.heading < ${heading}`));
      await touch([]);
      await wait(100);
      await until("race.kart.drift === 0", 20);
      check("指を離すとドリフトが終わる", true);
    },
  },
];
