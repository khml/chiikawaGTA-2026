// 水車の里の季節の飾りを、天気の遊びが決める季節に合わせる。

export function create(town) {
  const view = town.views.find(({ area }) => area.id === "village");
  let dressed;
  return {
    id: "village",
    step() {
      const season = view && town.features.get("weather")?.season;
      if (!season || season === dressed) return;
      dressed = season;
      view.detail.userData.season?.(season);
    },
  };
}
