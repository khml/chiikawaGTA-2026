// 季節と天気と時刻で変わる川。決まりは river-season.ts、形は props/river-season.js。
// 天気と舟のいまの様子を読むので、features/index.js では、その2つより後に並べる。
import { arrange, createFloaters, createLanterns } from "../props/river-season.js";
import {
  alongNear, boatLamp, countOf, floaterAt, glint, JETTY_LAMPS, KINDS, loudness, MOST, SEE_WITHIN, showing,
} from "../river-season.ts";

// 舟の灯りは、桟橋につないだ分と乗っている分で、桟橋の数より多くならない
const MOST_LAMPS = JETTY_LAMPS.length * 2 + 1;

export function create(town) {
  if (!town.world.river) return { id: "river-season" };
  const floaters = KINDS.map((kind) => ({ kind, mesh: createFloaters(town.scene, kind, MOST[kind]) }));
  const lanterns = createLanterns(town.scene, MOST_LAMPS);
  let time = 0;

  function hide() {
    for (const { mesh } of floaters) mesh.visible = false;
    lanterns.bulbs.visible = lanterns.glints.visible = false;
  }

  function light(night, here) {
    if (night <= 0.02) return lanterns.show(0, [], []);
    const boats = (town.features.get("boat")?.lanterns ?? []).map(boatLamp);
    const lamps = [...JETTY_LAMPS, ...boats].filter((lamp) => Math.hypot(lamp.x - here.x, lamp.z - here.z) < SEE_WITHIN * 2);
    const reflections = lamps.map((lamp) => {
      const { turn, length } = glint(lamp, town.camera.position);
      return length ? { x: lamp.x, y: 0.056, z: lamp.z, turn, stretch: length } : null;
    });
    lanterns.show(night, lamps, reflections);
  }

  return {
    id: "river-season",
    // ゆっくり流れる物だけなので、1秒に20回でもなめらかに見える
    every: 1 / 20,
    step(dt, { indoors, paused }) {
      const here = town.leader.position;
      town.audio.river(indoors || town.concert ? 0 : loudness(here));
      if (indoors) return;
      if (!paused) time += dt;
      const center = alongNear(here);
      if (center === null) return hide();
      const weather = town.features.get("weather");
      const night = town.night;
      const shown = showing({ season: weather.season, weather: weather.weather, night });
      for (const { kind, mesh } of floaters) {
        if (!shown[kind]) mesh.visible = false;
        else arrange(mesh, Array.from({ length: countOf(kind, town.quality.level) }, (_, i) => floaterAt(kind, i, time, center)));
      }
      light(night, here);
    },
  };
}
