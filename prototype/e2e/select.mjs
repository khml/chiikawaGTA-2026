// どの確認を走らせるかを決める。ブラウザもゲームも要らないので、計算のテストで確かめられる。

export const LEVELS = [
  { id: "none", name: "しない", use: "文書だけの変更" },
  { id: "unit", name: "計算だけ", use: "計算や数値の変更" },
  { id: "quick", name: "さっと", use: "小さな変更、作業の途中" },
  { id: "related", name: "関係分", use: "ふだんのmainへの取り込み" },
  { id: "core", name: "毎回分", use: "広い範囲に効く変更" },
  { id: "all", name: "全件", use: "リリースの前" },
];

const QUICK = ["car", "mission", "touch-390x844"];

// 通しの遊びとエリア固有の遊びは時間の大半を占めるので、そのエリアを変えたときと全件だけにする
const LONG = ["play", "area", "errand"];
// 多くの部品がつながる所を変えたときの印。種類の名前を並べると、あとで足した種類が漏れる
const WIDE = "長い遊びを除くすべて";

// 7つの町を1度ずつ見る。町の置き方や景色のもとになる計算は、どの町で崩れるか分からない
const TOWNS = ["area-beach", "area-festival", "area-field", "area-forest", "area-mountain", "area-village", "wide"].map((name) => ({ name }));
const TRAVEL = ["world", "wide", "route", "bus", "tour-bus", "ferry", "wide-river"];
const DRAWN = [...TOWNS, "onstage", "ahead", "budget", "fly", "loading", "site", "world", "night", "weather", "season-festival", "river-season", "tower", "photo", "bench"];
const MOVING = ["car", "traffic", "villagers", "party", "touch", "one-hand", "mission", "swim", "fly", "boat", "ferry", "sled", "slope", "loose", "tumble", "bus"];
const SAVED = ["save", "resume", "daily", "welcome", "route", "stories", "field-guide", "nooks", "works", "decor", "shop", "bgm", "weather", "friends", "bakery", "field-play",
  "boulevard", "routine", "river-play", "sled", "tour-bus", "one-hand", "garage"];
const PANELS = ["resume", "daily", "welcome", "route", "stories", "field-guide", "nooks", "works", "save", "rooms", "bakery", "field-play", "boulevard", "routine", "river-play", "sled",
  "season-festival", "sea-play", "friends", "garage", "weather", "tower", "bus", "tour-bus", "ferry", "village-life", "mountain-life"];

// 全件の時間のおよそ半分を占めるので、描く量と全エリアを調べる物と、小さい画面はリリースの前にまとめて確かめる
// fly-sky は飛ぶ操作の確認と同じファイルなので、種類ではなく名前で分ける
const BEFORE_RELEASE = /^(budget|break|fly-sky|props)-/;
const EVERYDAY_SCREENS = ["pc", "390x844"];
const beforeRelease = (suite) => {
  return BEFORE_RELEASE.test(suite.name) || !EVERYDAY_SCREENS.includes(tagsOf(suite).screen);
};

/** 変えたファイルと、確かめる種類。当てはまる行をすべて合わせる。kinds が空なら、ブラウザで確かめる物がない。
 * まだ main にないファイルの行もある。並行する作業が入ったときに、結び付け忘れで計算のテストを落とさないため。 */
const RULES = [
  [/^(?!prototype\/|assets\/)/, []],
  [/\.(md|txt|d\.ts)$/, []],
  [/^prototype\/test\/|\.test\.js$/, []],
  [/^prototype\/(package(-lock)?\.json|build\.mjs)$/, WIDE],
  [/^prototype\/breakdown\.mjs$/, ["site", "loading"]],
  [/^prototype\/deploy\//, ["site"]],
  // レースは町と別のページで、確認は e2e-race/check.mjs が持つ
  [/^prototype\/(src\/race|e2e-race)\//, []],
  // 遊ぶ画面を変えない、速さを測る道具
  [/^prototype\/(measure\/|needs\.mjs$)/, []],
  [/^prototype\/src\/(loading\.[jt]s|index\.html)$/, ["loading", "site"]],
  // 結果を比べる道具。遊ぶ画面も、確認の中身も変えない
  [/^prototype\/e2e\/record\.mjs$/, []],
  // 選び方は計算のテストで確かめる
  [/^prototype\/e2e\/select\.mjs$/, []],
  [/^prototype\/e2e\/(actions|browser|run)\.mjs$/, WIDE],
  [/^prototype\/e2e\/spots\.mjs$/, ["camera", "car", "compact", "damage", "garage", "guide", "menu", "mission", "night", "party", "repair", "shake", "shop", "sound", "touch",
    "traffic", "villagers", "welcome"]],
  [/^prototype\/e2e\/pilot\.mjs$/, ["play", "errand", "deliver", "area", "hunt", "sea-play"]],
  // 町の全部を組み立てる所と、すべての遊びが通る窓口。どの確認が関わるかを言い切れない
  [/^prototype\/src\/(main|features|features\/index|area-view|world|movement|town\/(steps|windows))\.[jt]s$/, WIDE],
  [/^prototype\/src\/areas\/index\.[jt]s$/, [...TOWNS, ...TRAVEL, "budget", "fly", "nooks", "break", "loading", "site", "save", "touch"]],
  [/^prototype\/src\/area-sizes\.[jt]s$/, [...TOWNS, ...TRAVEL, "budget", "fly", "nooks", "boat", "river-play", "river", "river-season", "swim", "cape", "field-play", "treehouse", "boulevard", "tower", "bench", "works"]],
  [/^prototype\/src\/(layout|scenery)\.[jt]s$/, [...TOWNS, ...TRAVEL, "car", "traffic", "villagers", "residents", "mission", "routine", "boulevard", "budget", "break", "props", "nooks",
    "treehouse", "field-play", "notice", "deliver"]],
  [/^prototype\/src\/(near-walls|town\/surroundings)\.[jt]s$/, [...TOWNS, ...MOVING, "world", "wide-river", "treehouse", "tower", "break", "wreck", "field-play", "hunt"]],
  [/^prototype\/src\/(style|materials|drawing|cluster|coarse|distant|herd|scattered|onstage|water-surface)\.[jt]s$/, DRAWN],
  [/^prototype\/src\/(piecemeal|settling)\.[jt]s$/, [...TOWNS, "loading", "site", "onstage", "ahead", "budget", "fly", "world", "wide", "tower", "bench", "tour-bus", "resume"]],
  [/^prototype\/src\/(ticks|town\/frames)\.[jt]s$/, [...MOVING, "onstage", "ahead", "loading", "site", "budget", "bench", "camera", "shake", "wreck", "river-play", "quests", "weather", "tour-bus"]],
  [/^prototype\/src\/camera\.[jt]s$/, ["camera", "car", "party", "room", "rooms", "touch", "one-hand", "night", "photo", "tower", "fly", "boat", "ferry", "bus", "sled", "slope", "swim", "break",
    "shake", "onstage", "ahead", "budget", "decor", "welcome"]],
  [/^prototype\/src\/cast\.[jt]s$/, ["party", "friends", "villagers", "residents", "room", "rooms", "clothes", "photo", "talents", "menu", "touch", "routine", "stories", "swim", "budget", "site"]],
  [/^prototype\/src\/character\.[jt]s$/, ["party", "friends", "villagers", "residents", "room", "clothes", "shop", "photo", "talents", "swim", "sea-play", "fly", "boat", "sled", "slope", "meal", "car",
    "mission", "touch", "menu", "concert", "budget", "site"]],
  [/^prototype\/src\/drawer\.[jt]s$/, SAVED],
  [/^prototype\/src\/sheet\.[jt]s$/, PANELS],
  // town/ は役目ごとに分かれているので、その役目を通る確認に結び付ける
  [/^prototype\/src\/town\/build\.[jt]s$/, [...TOWNS, "loading", "site", "world", "car", "traffic", "villagers", "party", "garage", "budget", "onstage", "ahead", "bench", "save"]],
  [/^prototype\/src\/town\/(actions|status)\.[jt]s$/, ["mission", "car", "borrow", "repair", "shop", "party", "talents", "fly", "swim", "sea-play", "meal", "ramen", "room", "rooms", "bus", "tour-bus",
    "boat", "ferry", "hunt", "concert", "scare", "quests", "notice", "photo", "routine", "stories", "touch", "one-hand", "menu", "compact", "night", "damage"]],
  [/^prototype\/src\/town\/(crew|switching)\.[jt]s$/, ["party", "car", "room", "swim", "fly", "talents", "friends", "photo", "bus", "tour-bus", "boat", "ferry", "tower", "menu", "touch", "compact", "stories", "borrow", "mission", "resume", "save"]],
  [/^prototype\/src\/town\/daylight\.[jt]s$/, ["night", "weather", "river-season", "scare", "routine", "treehouse", "ahead", "onstage", "menu", "touch", "season-festival", "budget", "field-guide", "decor"]],
  [/^prototype\/src\/town\/driving\.[jt]s$/, ["car", "traffic", "touch", "one-hand", "camera", "damage", "wreck", "shake", "borrow", "garage", "slope", "boulevard", "mission", "deliver", "tumble", "loose", "wide", "world"]],
  [/^prototype\/src\/town\/on-foot\.[jt]s$/, ["party", "swim", "sea-play", "fly", "talents", "sled", "slope", "tower", "treehouse", "friends", "loose", "break", "world", "wide", "residents"]],
  [/^prototype\/src\/town\/errands\.[jt]s$/, ["mission", "quests", "errand", "deliver", "notice", "resume", "talents", "daily", "stories", "hunt", "boss", "boss-again", "concert", "scare", "ramen", "borrow-mission",
    "bus", "village-life", "mountain-life", "route", "guide", "compact", "menu", "weather"]],
  [/^prototype\/src\/town\/home\.[jt]s$/, ["room", "rooms", "decor", "photo", "night", "save"]],
  [/^prototype\/src\/town\/kitchen\.[jt]s$/, ["ramen", "quests", "meal", "budget"]],
  [/^prototype\/src\/town\/leisure\.[jt]s$/, ["photo", "meal", "ramen", "daily", "stories", "swim"]],
  [/^prototype\/src\/town\/(screens|keys)\.[jt]s$/, [...PANELS, "photo", "decor", "shop", "notice", "clothes", "menu", "compact", "guide", "night", "sound", "tour-bus", "scare", "ramen", "sled"]],
  [/^prototype\/src\/town\/shopping\.[jt]s$/, ["shop", "clothes", "garage", "storefronts", "repair", "fly", "meal", "save", "budget", "decor"]],
  [/^prototype\/src\/town\/sound\.[jt]s$/, ["sound", "impact-sound", "bgm", "concert", "decor", "menu"]],
  [/^prototype\/src\/town\/streets\.[jt]s$/, ["car", "traffic", "villagers", "residents", "borrow", "damage", "repair", "wreck", "break", "props", "loose", "tumble", "shop", "ramen", "routine", "bus", "tour-bus", "boulevard", "boss"]],
  [/^prototype\/src\/town\/water\.[jt]s$/, ["swim", "sea-play", "boat", "river", "party", "cape", "budget"]],
  [/^prototype\/src\/(index\.html|hud\.js|controls\.js)$/, ["car", "mission", "shop", "party", "room", "touch", "night", "menu", "camera", "compact", "guide", "sound",
    "repair", "quests", "borrow", "damage", "decor", "photo", "ramen", "notice"]],
  [/^prototype\/src\/(car|car-far|vehicle)\.[jt]s$/, ["car", "traffic", "villagers", "touch", "break", "damage"]],
  [/^prototype\/src\/(car|car-far|vehicle|car-types|features\/garage|props\/car-parts|props\/night)\.[jt]s$/, ["garage", "budget"]],
  [/^prototype\/src\/haul\.[jt]s$/, ["garage", "mission", "notice"]],
  [/^prototype\/src\/traffic\.[jt]s$/, ["car", "traffic", "villagers", "boss", "boss-again"]],
  [/^prototype\/src\/missions\.[jt]s$/, ["mission", "errand", "deliver", "night", "play", "area", "guide", "quests", "concert", "notice"]],
  [/^prototype\/src\/(shop|shop-panel|hats|clothes|decor)\.[jt]s$/, ["shop", "touch", "decor", "clothes"]],
  [/^prototype\/src\/(villagers|villager-view|voices)\.[jt]s$/, ["villagers", "traffic", "concert"]],
  [/^prototype\/src\/(party|follow)\.[jt]s$/, ["party", "room", "swim", "friends"]],
  [/^prototype\/src\/(features\/(friends|match)|gestures|playtime|clearing|bonds|pose)\.[jt]s$/, ["friends"]],
  [/^prototype\/src\/(indoors|room|rooms|room-decor|decor-panel|props\/(room|furniture))\.[jt]s$/, ["room", "rooms", "decor"]],
  [/^prototype\/src\/(town-works|features\/town-works|props\/town-works)\.[jt]s$/, ["works", "cape"]],
  [/^prototype\/src\/(features\/stories|stories|story-text|friendship|props\/(story-things|maruta))\.[jt]s$/, ["stories"]],
  [/^prototype\/src\/(decor|notice-panel|minimap|features\/bgm)\.[jt]s$/, ["stories"]],
  // ゲームには入らない、値段と報酬の目安
  [/^prototype\/src\/economy\.[jt]s$/, []],
  [/^prototype\/src\/(books|features\/bookshop|props\/(room-things|entrance))\.[jt]s$/, ["rooms"]],
  [/^prototype\/src\/(indoors|decor-panel)\.[jt]s$/, ["photo"]],
  [/^prototype\/src\/(photos|photo-mode|photo-panel|pose|props\/photo-frames)\.[jt]s$/, ["photo", "decor"]],
  [/^prototype\/src\/(homes|props\/homes)\.[jt]s$/, ["room", "world", "budget"]],
  [/^prototype\/src\/(walk-feel\.ts|town\/on-foot\.js)$/, ["one-hand", "touch", "camera", "mission", "party", "room", "field-guide", "guide"]],
  [/^prototype\/src\/(drive-feel\.ts|town\/driving\.js)$/, ["one-hand", "touch", "car", "play"]],
  [/^prototype\/src\/touch(-menu)?\.[jt]s$/, ["one-hand", "touch", "room", "party", "menu", "compact", "sound"]],
  [/^prototype\/src\/faces\.[jt]s$/, ["touch", "menu", "site"]],
  [/^prototype\/src\/(breaking|debris|destruction|shove|props\/(debris|plant-break|breakable|prop-break))\.[jt]s$/,
    ["car", "traffic", "break", "broken-play", "props", "budget"]],
  [/^prototype\/src\/(damage|props\/car-damage)\.[jt]s$/, ["car", "damage", "budget"]],
  [/^prototype\/src\/borrow(-view)?\.[jt]s$/, ["borrow", "borrow-phone", "borrow-mission", "traffic"]],
  [/^prototype\/src\/tuning\.[jt]s$/, ["car", "damage", "traffic", "break", "broken-play", "props", "wreck", "repair", "impact-sound", "shake", "budget"]],
  [/^prototype\/src\/shake\.[jt]s$/, ["car", "damage", "shake"]],
  [/^prototype\/src\/exit\.[jt]s$/, ["car", "party", "damage", "borrow"]],
  [/^prototype\/src\/sight\.[jt]s$/, ["traffic", "wreck"]],
  [/^prototype\/src\/(audio|sounds)\.[jt]s$/, ["sound", "site", "concert"]],
  [/^prototype\/src\/impact-sounds\.[jt]s$/, ["impact-sound"]],
  [/^prototype\/src\/(features\/bgm|loop-music|town-choice|town-tunes)\.[jt]s$/, ["bgm", "sound", "concert"]],
  [/^prototype\/src\/(weather|snowy-ground|features\/weather|props\/weather)\.[jt]s$/, ["weather", "car", "villagers", "budget"]],
  [/^prototype\/src\/(physics|car-body|wreckage|loose|features\/loose|props\/loose)\.[jt]s$/, ["loose", "tumble", "props", "car", "mission", "budget"]],
  [/^prototype\/src\/(terrain\.ts|props\/terrain\.js|areas\/_slope\/.*)$/, ["slope", "car", "mission"]],
  [/^prototype\/src\/features\/mountain\.js$/, ["area", "weather"]],
  [/^prototype\/src\/features\/village\.ts$/, ["area", "weather"]],
  [/^prototype\/src\/(features\/mountain-life|areas\/mountain\/life(-view)?)\.[jt]s$/, ["mountain-life"]],
  [/^prototype\/src\/(features\/(village-life|resident-rows)|areas\/village\/errands)\.[jt]s$/, ["village-life", "mountain-life"]],
  [/^prototype\/src\/(boat|(features|props)\/boat)\.[jt]s$/, ["boat", "wide-river", "ferry", "river-play", "village-life"]],
  [/^prototype\/src\/(river-play|(features|props)\/river-play)\.[jt]s$/, ["river-play", "boat"]],
  [/^prototype\/src\/(ferry|(features|props)\/ferry)\.[jt]s$/, ["ferry"]],
  [/^prototype\/src\/line-ride\.js$/, ["bus", "tour-bus", "ferry"]],
  [/^prototype\/src\/(river|(features|props)\/river)\.[jt]s$/, ["river", "wide-river", "boat", "ferry", "slope", "budget"]],
  [/^prototype\/src\/(river-season|(features|props)\/river-season)\.[jt]s$/, ["river-season", "budget"]],
  [/^prototype\/src\/(features\/sled|areas\/mountain\/sled(-view)?)\.[jt]s$/, ["sled", "area"]],
  [/^prototype\/src\/action\.[jt]s$/, ["hunt", "car", "quests", "borrow", "repair", "swim", "sea-play", "concert"]],
  [/^prototype\/src\/hunt-view\.[jt]s$/, ["hunt", "boss", "boss-again", "budget"]],
  [/^prototype\/src\/meal(-view)?\.[jt]s$/, ["meal", "shop", "mission", "ramen"]],
  [/^prototype\/src\/ramen-panel\.[jt]s$/, ["ramen", "quests", "budget"]],
  [/^prototype\/src\/(scare-view|areas\/forest\/scare)\.[jt]s$/, ["scare", "budget"]],
  [/^prototype\/src\/(bug-catching|creature-art|creatures|field-guide|fishing)\.[jt]s$|^prototype\/src\/features\/(bugs|creature-model|field-guide|fishing)\.[jt]s$/,
    ["field-guide", "budget"]],
  [/^prototype\/e2e\/hunter\.mjs$/, ["hunt"]],
  // 見比べる写真を撮るだけで、合否を決める確認ではない
  [/^prototype\/e2e\/album\.mjs$/, []],
  [/^prototype\/src\/areas\/field\/boss\.[jt]s$/, ["boss", "boss-again"]],
  [/^prototype\/src\/areas\/field\/hunting\.[jt]s$/, ["hunt", "quests"]],
  [/^prototype\/src\/features\/field-play\.js$/, ["area", "field-play"]],
  [/^prototype\/src\/areas\/field\/(wide-plan|maze|ranch|wind|attractions-view)\.[jt]s$/, ["area", "field-play"]],
  [/^prototype\/src\/(concert-view|music)\.[jt]s$/, ["concert"]],
  [/^prototype\/src\/areas\/festival\/concert\.[jt]s$/, ["concert"]],
  [/^prototype\/src\/(features\/season-festival|areas\/festival\/season(s|-view))\.[jt]s$/, ["season-festival"]],
  [/^prototype\/src\/notice-(board|panel)\.[jt]s$/, ["notice", "shop", "area", "menu"]],
  [/^prototype\/src\/guide\.[jt]s$/, ["mission", "guide"]],
  [/^prototype\/src\/(flying|props\/propeller)\.[jt]s$/, ["fly", "party", "car", "mission"]],
  [/^prototype\/src\/talents\.[jt]s$/, ["talents", "mission", "party", "car", "fly", "menu"]],
  [/^prototype\/src\/repair\.[jt]s$/, ["repair", "shop", "damage"]],
  [/^prototype\/src\/props\/residents\.[jt]s$/, ["world", "residents", "budget"]],
  [/^prototype\/src\/(daytime|props\/night)\.[jt]s$/, ["night", "scare", "budget"]],
  [/^prototype\/src\/(minimap|markers)\.[jt]s$/, ["mission", "world", "car", "route"]],
  [/^prototype\/src\/(route|route-guide|features\/route)\.[jt]s$/, ["route"]],
  [/^prototype\/src\/(routine|walk-path|features\/routine)\.[jt]s$/, ["routine"]],
  [/^prototype\/src\/(features\/tower|areas\/meadow\/tower(-view)?)\.[jt]s$/, ["tower"]],
  [/^prototype\/src\/(features\/(carousel|ferris-ride)\.js|areas\/festival\/(carousel(-tune|-view)?|park(-view)?)\.[jt]s)$/, ["park", "season-festival"]],
  [/^prototype\/src\/features\/(tidepool|snack-bar)\.[jt]s$/, ["sea-play", "cape", "field-guide", "budget"]],
  [/^prototype\/src\/(lookout-deck\.ts|features\/(lookout|treehouse|forest-touch)\.js)$/, ["tower", "treehouse", "budget"]],
  [/^prototype\/src\/(harvest\.ts|features\/bakery\.js|areas\/village\/farm-)/, ["bakery", "village-life", "area"]],
  [/^prototype\/src\/areas\/forest\/(deep-|sign-|pads-|treehouse|valley|spring)/, ["treehouse", "budget", "night"]],
  [/^prototype\/src\/props\/water\.[jt]s$/, ["swim", "sea-play", "budget", "night"]],
  [/^prototype\/src\/sea\.[jt]s$/, ["swim", "sea-play", "area", "party", "car"]],
  [/^prototype\/src\/(quality|meter)\.[jt]s$/, ["budget", "touch"]],
  [/^prototype\/src\/(bench|bench-plan|meter|shop)\.[jt]s$/, ["bench"]],
  [/^prototype\/src\/props\/(backdrop|ground|plants|shapes|things)\.[jt]s$/, ["world", "budget", "night"]],
  [/^prototype\/src\/(save-file|features\/save)\.[jt]s$/, ["save"]],
  [/^prototype\/src\/(welcome|features\/welcome)\.[jt]s$/, ["welcome"]],
  [/^prototype\/src\/(bus|road-bus|features\/bus|areas\/meadow\/bus(-view)?)\.[jt]s$/, ["bus", "tour-bus"]],
  [/^prototype\/src\/(tour|features\/(tour-bus|bus-hint))\.[jt]s$/, ["tour-bus", "world"]],
  [/^prototype\/src\/(daily|features\/daily)\.[jt]s$/, ["daily"]],
  [/^prototype\/src\/(missions|resume|features\/resume)\.[jt]s$/, ["resume"]],
  [/^prototype\/src\/areas\/meadow\/outskirts(-view)?\.[jt]s$/, ["wide"]],
  [/^prototype\/src\/(nook-book\.ts|features\/nooks\.js|areas\/meadow\/nooks(-view)?\.[jt]s|follow\.js)$/, ["nooks", "wide"]],
  [/^prototype\/src\/(nook-(towns|types)\.ts|nook-views\.js|props\/nook-kit\.js|areas\/(beach|festival|field|forest|village)\/nooks(-view)?\.[jt]s)$/, ["nooks"]],
  [/^prototype\/src\/(features\/storefronts|areas\/meadow\/shopping(-view)?|shop|shop-panel|rooms|props\/room-things)\.[jt]s$/, ["storefronts"]],
  [/^prototype\/src\/(signals|crossing|features\/boulevard|areas\/meadow\/(boulevard-view|time-trial))\.[jt]s$/, ["boulevard", "traffic", "bus"]],
  [/^prototype\/src\/(traffic|bus|tuning|car|vehicle|town\/driving|areas\/meadow\/outskirts(-view)?)\.[jt]s$/, ["boulevard"]],
  // 直した所と、不合格になった確認が離れていた、過去の例
  [/^prototype\/src\/features\/welcome\.[jt]s$/, ["season-festival", "compact"]],
  [/^prototype\/src\/physics\.[jt]s$/, ["break", "broken-play", "wreck"]],
  [/^prototype\/src\/(shove|traffic)\.[jt]s$/, ["wreck"]],
  [/^prototype\/src\/missions\.[jt]s$/, ["hunt", "boss"]],
  [/^prototype\/src\/clothes\.[jt]s$/, ["budget", "repair"]],
  [/^prototype\/src\/touch\.[jt]s$/, ["stories"]],
  [/^prototype\/src\/index\.html$/, ["meal"]],
  [/^prototype\/src\/markers\.[jt]s$/, ["talents"]],
  [/^prototype\/src\/meter\.[jt]s$/, ["site"]],
  [/^prototype\/src\/(bug-catching|creatures|fishing)\.[jt]s$/, ["mountain-life"]],
  [/^assets\/models\//, ["party", "villagers", "shop", "clothes", "night", "budget", "site"]],
];

/** 一覧に書いた、確認の種類と名前。書き間違えても何も選ばれないだけなので、計算のテストで確かめる。 */
export const LISTED = [...new Set(RULES.flatMap(([, list]) => (list === WIDE ? [] : list.map((entry) => entry.name ?? entry))))];

const fileOf = ({ name, file = name }) => file;
const areaOf = ({ hash = "" }) => hash.match(/^#(?:to|area)=(.+)$/)?.[1];

/** 確認の札。kind は何を確かめるか、screen はどの画面か。一覧に行を足すだけで付くよう、行の中身から決める。 */
export const tagsOf = (suite) => ({
  kind: fileOf(suite).startsWith("../src/areas/") ? "area" : fileOf(suite),
  screen: suite.phone?.join("x") ?? "pc",
});

/** 変えたファイルに関わる確認と、どの確認にも結び付かなかったファイル。 */
export function related(suites, changed) {
  const picked = new Set();
  const unknown = [];
  for (const path of changed) {
    const rules = RULES.filter(([pattern]) => pattern.test(path));
    const wide = rules.some(([, list]) => list === WIDE);
    const kinds = rules.flatMap(([, list]) => list);
    const area = path.match(/^prototype\/src\/areas\/([^/]+)\/(?!.*\.test\.js$)/)?.[1];
    const own = path.match(/^prototype\/e2e\/(.+)\.mjs$/)?.[1];
    const found = suites.filter((suite) =>
      kinds.includes(tagsOf(suite).kind) || kinds.some(({ name }) => name === suite.name) || (wide && !LONG.includes(tagsOf(suite).kind) && !beforeRelease(suite)) || (area && areaOf(suite) === area) || (own && fileOf(suite) === own));
    found.forEach((suite) => picked.add(suite));
    if (!found.length && !rules.some(([, list]) => !list.length)) unknown.push(path);
  }
  return { suites: suites.filter((suite) => picked.has(suite)), unknown };
}

/** 段階ごとに走らせる物。unit は計算のテストを走らせるかどうか。 */
export function atLevel(suites, level, changed = []) {
  const quick = suites.filter(({ name }) => QUICK.includes(name));
  if (level === "none") return { unit: false, suites: [], unknown: [] };
  if (level === "unit") return { unit: true, suites: [], unknown: [] };
  if (level === "quick") return { unit: true, suites: quick, unknown: [] };
  if (level === "core") return { unit: true, suites: suites.filter((suite) => !beforeRelease(suite)), unknown: [] };
  if (level === "all") return { unit: true, suites, unknown: [] };
  const { suites: near, unknown } = related(suites, changed);
  return { unit: true, suites: suites.filter((s) => quick.includes(s) || near.includes(s)), unknown };
}

/** 変えたファイルから、おすすめの段階を決める。 */
export function recommend(changed) {
  const code = changed.filter((path) => /^(prototype|assets)\//.test(path) && !/\.(md|txt)$/.test(path));
  if (!code.length) return "none";
  return code.every((path) => /^prototype\/test\/|\.test\.js$/.test(path)) ? "unit" : "related";
}

const VALUES = ["level", "kind", "screen", "base", "part"];
const FLAGS = ["list", "shots"];

/** 打たれた言葉を読む。知らない指定を黙って捨てると、確かめたつもりの漏れになるので、止める。 */
export function parse(args) {
  const options = { words: [], base: "main" };
  const rest = [...args];
  while (rest.length) {
    const arg = rest.shift();
    if (!arg.startsWith("--")) {
      options.words.push(arg);
      continue;
    }
    const [key, inline] = arg.slice(2).split(/=(.*)/s);
    if (FLAGS.includes(key)) options[key] = true;
    else if (VALUES.includes(key)) {
      const value = inline ?? rest.shift();
      if (!value || value.startsWith("--")) throw new Error(`--${key} の値がありません`);
      options[key] = value;
    } else throw new Error(`知らない指定です: ${arg}`);
  }
  if (options.level) {
    const level = LEVELS.find(({ id, name }) => [id, name].includes(options.level));
    if (!level) throw new Error(`知らない段階です: ${options.level}（${LEVELS.map(({ name }) => name).join("、")}）`);
    options.level = level.id;
  }
  if (options.part) {
    const [part, parts] = /^([1-9]\d*)\/([1-9]\d*)$/.exec(options.part)?.slice(1).map(Number) ?? [];
    if (!(part <= parts)) throw new Error(`--part は 1/2 のように書きます: ${options.part}`);
    options.part = { part, parts };
  }
  return options;
}

/**
 * 走らせる物を決める。名前か札だけを指定したら、すべての確認から絞る。
 * 段階も指定したら、その段階の中で絞る。何も指定しなければ関係分。
 * part は、何台かに分けて流すときの受け持ち。前回の時間で釣り合わせると、機械ごとに分け方が変わり、どちらも流さない確認が出るので、並びの順だけで決める。
 */
export function choose(suites, { level, words, kind, screen, part }, changed) {
  const narrowed = words.length || kind || screen;
  const base = narrowed && !level ? { unit: false, suites, unknown: [] } : atLevel(suites, level ?? "related", changed);
  const picked = base.suites.filter((suite) => {
    const tags = tagsOf(suite);
    return (!words.length || words.some((word) => suite.name.includes(word)))
      && (!kind || kind.split(",").includes(tags.kind)) && (!screen || screen.split(",").includes(tags.screen));
  });
  if (narrowed && !picked.length) throw new Error("該当する確認がありません");
  const mine = part ? picked.filter((_, i) => i % part.parts === part.part - 1) : picked;
  return { ...base, suites: mine, skipped: suites.filter((suite) => !mine.includes(suite)) };
}

/** 前回の時間から出す目安。同時に走らせる数で割る。1本でも記録がなければ、その本数も添える。 */
export function estimate(suites, times, slots) {
  if (!suites.length) return "0分";
  const known = suites.filter(({ name }) => name in times);
  if (!known.length) return "不明";
  const minutes = known.reduce((sum, { name }) => sum + times[name], 0) / slots / 60;
  const left = suites.length - known.length;
  return `約${minutes < 1 ? "1分以内" : `${Math.round(minutes)}分`}${left ? `と、不明${left}本` : ""}`.replace("約1分以内", "1分以内");
}
