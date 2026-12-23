import { mountain as area } from "./area.js";
import { lifeMarkers } from "./life-view.js";
import { withLife } from "./life.js";
import { build, markers } from "./view.js";

export const mountain = {
  ...withLife(area),
  build,
  markers: { ...markers, ...lifeMarkers },
};
