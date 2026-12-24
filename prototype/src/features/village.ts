// 水車の里の季節の飾りを、天気の遊びが決める季節に合わせる。

export function create(town) {
  const view = town.views.find(({ area }) => area.id === "village");
  let dress: ((season: string) => void) | null = null;
  let dressed: string | undefined;
  // 里の見た目は、町が動き出したあとで作られる
  view?.whenBuilt(() => (dress = view.detail.userData.season));
  return {
    id: "village",
    step() {
      const season = town.features.get("weather")?.season;
      if (!dress || !season || season === dressed) return;
      dressed = season;
      dress(season);
    },
  };
}
