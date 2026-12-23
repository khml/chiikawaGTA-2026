import { mountain as area } from "./area.js";
import { buildPonds, lifeMarkers } from "./life-view.js";
import { withLife } from "./life.js";
import { build, markers } from "./view.js";

export const mountain = {
  ...withLife(area),
  build(local, scene) {
    buildPonds(local, scene);
    return build(local, scene);
  },
  markers: { ...markers, ...lifeMarkers },
};
