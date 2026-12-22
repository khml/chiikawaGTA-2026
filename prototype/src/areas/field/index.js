import { fieldArea } from "./area.js";
import { build, goldMarker, hayMarker, weedMarker } from "./view.js";

export const field = { ...fieldArea, build, markers: { grass: weedMarker, goldgrass: goldMarker, hay: hayMarker } };
