export const scenarios = [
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
