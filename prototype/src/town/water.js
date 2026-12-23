// うきわと、水に入ったときの波紋やしぶき。
import { createSwimRing } from "../props/water.js";
import { SwimRing } from "../sea.ts";
import { flowWater } from "../water-surface.js";

/**
 * @param {{
 *   crew: import("./crew.js").Crew, sea: import("./build.js").BuiltTown["sea"], marks: import("../props/water.js").WaterMarks,
 *   clock: import("../daytime.ts").DayClock, listener: import("../sounds.ts").Listener, say: (text: string) => void,
 * }} parts
 */
export function createWaterside({ crew, sea, marks, clock, listener, say }) {
  const { characters } = crew;
  const ring = new SwimRing(sea);
  const look = createSwimRing();
  function wear() {
    characters.forEach((c, i) => (c.floating = i === ring.wearer));
    look.removeFromParent();
    if (ring.wearer !== null) characters[ring.wearer].object.add(look);
  }

  return {
    get ringLent() { return ring.wearer !== null; },
    toggleRing() {
      say(ring.toggle(crew.active) ? "うきわを借りたよ！" : "うきわを返したよ");
      wear();
    },
    step(dt) {
      flowWater(dt);
      if (ring.update({ who: crew.active, position: crew.leader.position, driving: Boolean(crew.driving) })) {
        wear();
        say("うきわは、海の家にもどしたよ");
      }
      for (const { position } of marks.update(dt, characters.filter((c) => c.object.visible), clock.night)) listener.emit("splash", { at: position });
    },
  };
}
