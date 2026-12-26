export const scenarios = [
  {
    name: "演出",
    phone: [844, 390],
    async run({ ev, check, shot }) {
      await ev("race.advance(3.1); race.advance(2, { steer: 0 }, true)");
      // 画面の繰り返しが間に入るとドリフトが離れるので、進めるのと読むのを1回で行う
      check("ドリフトをためると青い火花が出る", await ev("race.advance(1, { steer: 1, drift: true }), race.state.spark === '#4fb4ff'"));
      check("抜けると「ダッシュ！」と速さの線が出る", await ev("race.advance(0.1), !document.querySelector('#lines').hidden && document.querySelector('#notice').textContent === 'ダッシュ！'"));
      await shot("m2-dash");
    },
  },
  {
    name: "道具",
    phone: [844, 390],
    async run({ ev, check, shot, touch, cmd, wait, until }) {
      await ev("race.advance(3.1)");
      await ev("race.give('umbrella')");
      await until("document.querySelector('#item').textContent === 'かさ'", 20);
      const spot = await ev("(() => { const r = document.querySelector('#item').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()");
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
