import { fieldArea } from "./area.ts";
import { build, foeMarker, goldMarker, hayMarker, weedMarker } from "./view.js";

export const field = { ...fieldArea, build, markers: { foe: foeMarker, grass: weedMarker, goldgrass: goldMarker, hay: hayMarker } };
