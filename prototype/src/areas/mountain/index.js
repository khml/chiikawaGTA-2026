import { mountain as area } from "./area.ts";
import { lifeMarkers } from "./life-view.js";
import { withLife } from "./life.ts";
import { build, markers } from "./view.js";

export const mountain = {
  ...withLife(area),
  build,
  markers: { ...markers, ...lifeMarkers },
};
