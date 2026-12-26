export const scenarios = [
  {
    name: "走り",
    phone: [844, 390],
    async run({ ev, check, shot, touch, wait, until }) {
      await shot("m1-start");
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
