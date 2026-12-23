import { beach as area } from "./area.js";
import { bubbleMarker, build, digMarker, shellMarker, treasureMarker } from "./view.js";

export const beach = { ...area, build, markers: { shell: shellMarker, treasure: treasureMarker, bubbles: bubbleMarker, digspot: digMarker } };
