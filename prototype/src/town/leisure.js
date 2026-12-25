// 写真と食事。どちらも、ほかの遊びの途中では始められない。
import { MealView } from "../meal-view.js";
import { createPhotoMode } from "../photo-mode.js";

/**
 * @param {{
 *   town: Pick<import("./build.js").BuiltTown, "renderer" | "scene">, drawing: ReturnType<typeof import("../drawing.js").createDrawing>,
 *   crew: import("./crew.js").Crew, around: import("./surroundings.ts").Surroundings, screens: import("./screens.ts").Screens,
 *   features: import("../features.ts").Features, flight: import("../flying.ts").Flight, view: import("./build.js").View,
 *   album: import("../photos.ts").Album, shop: import("../shop.ts").Shop, menuOpen: () => boolean, redecorate: () => void, say: (text: string) => void,
 * }} parts
 */
export function createLeisure({ town, drawing, crew, around, screens, features, flight, view, album, shop, menuOpen, redecorate, say }) {
  screens.photo = createPhotoMode({
    album, view, characters: crew.characters,
    together: () => crew.together,
    // 空の文字は、何も言わずに構えない
    refusal: () => (crew.driving ? "運転中は、写真を撮れないよ" : screens.concert.active ? "演奏が終わってから撮ろう" : flight.flyer ? "下りてから撮ろう" : screens.shop.open || screens.decor.open || screens.ramen.open || screens.notice.open || features.open || features.busy || screens.meal.active || menuOpen() ? "" : null),
    say: (text) => text && say(text),
    render() {
      drawing.draw(screens.indoors.active ? screens.indoors.scene : town.scene);
      return town.renderer.domElement;
    },
    onAlbumChange: redecorate,
  });

  screens.meal = new MealView({
    shop, view, bounds: crew.bounds,
    walls: (character) => [...around.wallsFor(character), ...crew.carCircles, ...around.movers()],
    resident: (who) => around.views.flatMap(({ villagers }) => villagers.list).find((v) => v.who === who),
    state: () => ({
      driving: Boolean(crew.driving), mission: around.board.active, concert: screens.concert.active, photo: screens.photo.open,
      panel: screens.shop.open || screens.ramen.open || screens.decor.open || features.open || Boolean(features.busy), indoors: screens.indoors.active,
      inWater: crew.leader.depth > 0, tumbling: crew.leader.tumbling > 0,
    }),
    say,
  });
}
