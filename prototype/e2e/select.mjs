// どの確認を走らせるかを決める。ブラウザもゲームも要らないので、計算のテストで確かめられる。

export const LEVELS = [
  { id: "none", name: "しない", use: "文書だけの変更" },
  { id: "unit", name: "計算だけ", use: "計算や数値の変更" },
  { id: "quick", name: "さっと", use: "小さな変更、作業の途中" },
  { id: "related", name: "関係分", use: "ふだんのmainへの取り込み" },
  { id: "all", name: "全件", use: "1.0の完成前などの節目" },
];

const QUICK = ["car", "mission", "touch-390x844"];

// 通しの遊びとエリア固有の遊びは時間の大半を占めるので、そのエリアを変えたときと全件だけにする
const LONG = ["play", "area", "errand"];
// 多くの部品がつながる所を変えたときの印。種類の名前を並べると、あとで足した種類が漏れる
const WIDE = "長い遊びを除くすべて";

/** 変えたファイルと、確かめる種類。当てはまる行をすべて合わせる。kinds が空なら、ブラウザで確かめる物がない。
 * まだ main にないファイルの行もある。並行する作業が入ったときに、結び付け忘れで計算のテストを落とさないため。 */
const RULES = [
  [/^(?!prototype\/|assets\/)/, []],
  [/\.(md|txt)$/, []],
  [/^prototype\/test\/|\.test\.js$/, []],
  [/^prototype\/(package(-lock)?\.json|build\.mjs|breakdown\.mjs)$/, WIDE],
  [/^prototype\/deploy\//, ["site"]],
  [/^prototype\/e2e\/(browser|run|select|spots)\.mjs$/, WIDE],
  [/^prototype\/e2e\/pilot\.mjs$/, ["play", "errand", "area", "hunt", "sea-play"]],
  [/^prototype\/src\/(main|ticks|style|materials|drawing|water-surface|layout|movement|scenery|world|area-view|character|camera|cast)\.js$/, WIDE],
  [/^prototype\/src\/(index\.html|hud\.js|controls\.js)$/, ["car", "mission", "shop", "party", "room", "touch", "night", "menu", "camera", "compact", "guide", "sound",
    "repair", "quests", "borrow", "damage", "decor", "photo", "ramen", "notice"]],
  [/^prototype\/src\/areas\/index\.js$/, WIDE],
  [/^prototype\/src\/(features|drawer|sheet)\.js$|^prototype\/src\/features\/index\.js$/, WIDE],
  [/^prototype\/src\/(car|vehicle)\.js$/, ["car", "traffic", "villagers", "touch", "break", "damage"]],
  [/^prototype\/src\/(car|vehicle|car-types|features\/garage|props\/car-parts|props\/night)\.js$/, ["garage", "budget"]],
  [/^prototype\/src\/haul\.js$/, ["garage", "mission", "notice"]],
  [/^prototype\/src\/traffic\.js$/, ["car", "traffic", "villagers", "boss", "boss-again"]],
  [/^prototype\/src\/missions\.js$/, ["mission", "errand", "night", "play", "area", "guide", "quests", "concert", "notice"]],
  [/^prototype\/src\/(shop|shop-panel|hats|clothes|decor)\.js$/, ["shop", "touch", "decor", "clothes"]],
  [/^prototype\/src\/(villagers|villager-view|voices)\.js$/, ["villagers", "traffic", "concert"]],
  [/^prototype\/src\/(party|follow)\.js$/, ["party", "room", "swim", "friends"]],
  [/^prototype\/src\/(features\/(friends|match)|gestures|playtime|clearing|bonds|pose)\.js$/, ["friends"]],
  [/^prototype\/src\/(indoors|room|rooms|room-decor|decor-panel|props\/(room|furniture))\.js$/, ["room", "rooms", "decor"]],
  [/^prototype\/src\/(town-works|features\/town-works|props\/town-works)\.js$/, ["works"]],
  [/^prototype\/src\/(features\/stories|stories|story-text|friendship|props\/story-things)\.js$/, ["stories"]],
  [/^prototype\/src\/(decor|notice-panel|minimap|features\/bgm)\.js$/, ["stories"]],
  // ゲームには入らない、値段と報酬の目安
  [/^prototype\/src\/economy\.js$/, []],
  [/^prototype\/src\/(books|features\/bookshop|props\/(room-things|entrance))\.js$/, ["rooms"]],
  [/^prototype\/src\/(indoors|decor-panel)\.js$/, ["photo"]],
  [/^prototype\/src\/(photos|photo-mode|photo-panel|pose|props\/photo-frames)\.js$/, ["photo", "decor"]],
  [/^prototype\/src\/(homes|props\/homes)\.js$/, ["room", "world", "budget"]],
  [/^prototype\/src\/touch(-menu)?\.js$/, ["touch", "room", "party", "menu", "compact", "sound"]],
  [/^prototype\/src\/faces\.js$/, ["touch", "menu", "site"]],
  [/^prototype\/src\/(breaking|debris|destruction|shove|props\/(debris|plant-break|breakable|prop-break))\.js$/,
    ["car", "traffic", "break", "broken-play", "props", "budget"]],
  [/^prototype\/src\/(damage|props\/car-damage)\.js$/, ["car", "damage", "budget"]],
  [/^prototype\/src\/borrow(-view)?\.js$/, ["borrow", "borrow-phone", "borrow-mission", "traffic"]],
  [/^prototype\/src\/tuning\.js$/, ["car", "damage", "traffic", "break", "broken-play", "props", "wreck", "repair", "impact-sound", "shake", "budget"]],
  [/^prototype\/src\/shake\.js$/, ["car", "damage", "shake"]],
  [/^prototype\/src\/exit\.js$/, ["car", "party", "damage", "borrow"]],
  [/^prototype\/src\/sight\.js$/, ["traffic", "wreck"]],
  [/^prototype\/src\/(audio|sounds)\.js$/, ["sound", "site", "concert"]],
  [/^prototype\/src\/impact-sounds\.js$/, ["impact-sound"]],
  [/^prototype\/src\/(features\/bgm|loop-music|town-choice|town-tunes)\.js$/, ["bgm", "sound", "concert"]],
  [/^prototype\/src\/(weather|features\/weather|props\/weather)\.js$/, ["weather", "car", "villagers", "budget"]],
  [/^prototype\/src\/(physics|car-body|wreckage|loose|features\/loose|props\/loose)\.js$/, ["loose", "tumble", "props", "car", "mission", "budget"]],
  [/^prototype\/src\/action\.js$/, ["hunt", "car", "quests", "borrow", "repair", "swim", "sea-play", "concert"]],
  [/^prototype\/src\/hunt-view\.js$/, ["hunt", "boss", "boss-again", "budget"]],
  [/^prototype\/src\/meal(-view)?\.js$/, ["meal", "shop", "mission", "ramen"]],
  [/^prototype\/src\/ramen-panel\.js$/, ["ramen", "quests", "budget"]],
  [/^prototype\/src\/(scare-view\.js|areas\/forest\/scare\.js)$/, ["scare", "budget"]],
  [/^prototype\/src\/(bug-catching|creature-art|creatures|field-guide|fishing)\.js$|^prototype\/src\/features\/(bugs|creature-model|field-guide|fishing)\.js$/,
    ["field-guide", "budget"]],
  [/^prototype\/e2e\/hunter\.mjs$/, ["hunt"]],
  [/^prototype\/src\/areas\/field\/boss\.js$/, ["boss", "boss-again"]],
  [/^prototype\/src\/areas\/field\/hunting\.js$/, ["hunt", "quests"]],
  [/^prototype\/src\/(concert-view|music)\.js$/, ["concert"]],
  [/^prototype\/src\/areas\/festival\/concert\.js$/, ["concert"]],
  [/^prototype\/src\/notice-(board|panel)\.js$/, ["notice", "shop", "area", "menu"]],
  [/^prototype\/src\/guide\.js$/, ["mission", "guide"]],
  [/^prototype\/src\/(flying|props\/propeller)\.js$/, ["fly", "party", "car", "mission"]],
  [/^prototype\/src\/talents\.js$/, ["talents", "mission", "party", "car", "fly", "menu"]],
  [/^prototype\/src\/repair\.js$/, ["repair", "shop", "damage"]],
  [/^prototype\/src\/props\/residents\.js$/, ["world", "residents", "budget"]],
  [/^prototype\/src\/(daytime|props\/night)\.js$/, ["night", "scare", "budget"]],
  [/^prototype\/src\/(minimap|markers)\.js$/, ["mission", "world", "car", "route"]],
  [/^prototype\/src\/(route|route-guide|features\/route)\.js$/, ["route"]],
  [/^prototype\/src\/props\/water\.js$/, ["swim", "sea-play", "budget", "night"]],
  [/^prototype\/src\/sea\.js$/, ["swim", "sea-play", "area", "party", "car"]],
  [/^prototype\/src\/(quality|meter)\.js$/, ["budget", "touch"]],
  [/^prototype\/src\/props\/(backdrop|ground|plants|shapes|things)\.js$/, ["world", "budget", "night"]],
  [/^prototype\/src\/(save-file|features\/save)\.js$/, ["save"]],
  [/^assets\/models\//, ["party", "villagers", "shop", "clothes", "night", "budget", "site"]],
];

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
      kinds.includes(tagsOf(suite).kind) || (wide && !LONG.includes(tagsOf(suite).kind)) || (area && areaOf(suite) === area) || (own && fileOf(suite) === own));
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

const VALUES = ["level", "kind", "screen", "base"];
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
  return options;
}

/**
 * 走らせる物を決める。名前か札だけを指定したら、すべての確認から絞る。
 * 段階も指定したら、その段階の中で絞る。何も指定しなければ関係分。
 */
export function choose(suites, { level, words, kind, screen }, changed) {
  const narrowed = words.length || kind || screen;
  const base = narrowed && !level ? { unit: false, suites, unknown: [] } : atLevel(suites, level ?? "related", changed);
  const picked = base.suites.filter((suite) => {
    const tags = tagsOf(suite);
    return (!words.length || words.some((word) => suite.name.includes(word)))
      && (!kind || kind.split(",").includes(tags.kind)) && (!screen || screen.split(",").includes(tags.screen));
  });
  if (narrowed && !picked.length) throw new Error("該当する確認がありません");
  return { ...base, suites: picked, skipped: suites.filter((suite) => !picked.includes(suite)) };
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
