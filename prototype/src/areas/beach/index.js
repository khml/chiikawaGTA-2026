import { beach as area } from "./area.js";
import { build, shellMarker } from "./view.js";

export const beach = { ...area, build, markers: { shell: shellMarker } };
