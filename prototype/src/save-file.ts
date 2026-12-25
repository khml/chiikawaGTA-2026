// 進み具合の記録を、1つのファイルにまとめる、点検する、置き換える。描画に依存しないので、容量切れも計算のテストで確かめられる。

export const FORMAT = "chiikawa-town-save";
export const VERSION = 1;
// localStorageの上限（約500万字）を、日本語と引用符の書き換えで膨らませても収まる大きさ
export const MAX_BYTES = 16 * 1024 * 1024;

const MAIN_KEY = "chiikawa-town";
const PHOTO_KEY = "chiikawa-town-photos";
const SOUND_KEY = "chiikawa-town-sound";
// drawer.ts の記録。あとから遊びが増えても落とさないよう、名前を並べずに頭の文字で見分ける
const PREFIX = "chiikawa-town:";
// 機器の速さで決まるので、ほかの機器へ持っていかない
const QUALITY_KEY = `${PREFIX}quality`;

type Records = Record<string, string>;

export const isSaveKey = (key: string) => [MAIN_KEY, PHOTO_KEY, SOUND_KEY].includes(key) || (key.startsWith(PREFIX) && key !== QUALITY_KEY);

const isObject = (value: unknown): value is Record<string, any> => typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

function parsed(text: string): any {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** ゲームが読める形の記録か。 */
function isReadable(key: string, value: unknown) {
  if (typeof value !== "string") return false;
  if (key === SOUND_KEY) return value === "on" || value === "off";
  const data = parsed(value);
  if (key === MAIN_KEY) return isObject(data) && (data.money === undefined || isCount(data.money));
  if (key === PHOTO_KEY) return isObject(data) && (data.photos === undefined || Array.isArray(data.photos));
  return data !== undefined;
}

// 関係のない鍵は、名前を見るだけで中身を読まない
const saveKeys = (storage: Storage) => Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(isSaveKey);

export const readRecords = (storage: Storage): Records => Object.fromEntries(saveKeys(storage).map((key) => [key, storage.getItem(key)]));

/** ファイルに書く文字。壊れていてゲームが読めない記録は、入れると読み込みで丸ごと断られるので除く。 */
export function packSave(records: Records, now = new Date()) {
  const readable = Object.entries(records).filter(([key, value]) => isReadable(key, value));
  return JSON.stringify({ format: FORMAT, version: VERSION, savedAt: now.toISOString(), records: Object.fromEntries(readable) });
}

export const REFUSALS = {
  large: "ファイルが大きすぎるので、読み込めないよ",
  broken: "ファイルがこわれているので、読み込めないよ",
  other: "ちいかわタウンのセーブではないみたい",
  newer: "新しい版のセーブなので、この版では読み込めないよ",
};

/** 読み込んでよければ { savedAt, records }、だめなら { refusal }。 */
export function openSave(text: string): { refusal: string } | { savedAt: string; records: Records; refusal?: undefined } {
  if (text.length > MAX_BYTES) return { refusal: REFUSALS.large };
  const file = parsed(text);
  if (file === undefined) return { refusal: REFUSALS.broken };
  if (!isObject(file) || file.format !== FORMAT) return { refusal: REFUSALS.other };
  if (Number.isInteger(file.version) && file.version > VERSION) return { refusal: REFUSALS.newer };
  const { version, savedAt, records } = file;
  const entries = isObject(records) ? Object.entries(records) : [];
  // 空の記録を通すと、いまの記録が全部消える
  if (version !== VERSION || typeof savedAt !== "string" || Number.isNaN(Date.parse(savedAt)) || !entries.length
    || !entries.every(([key, value]) => isSaveKey(key) && isReadable(key, value))) return { refusal: REFUSALS.broken };
  return { savedAt, records };
}

/** 置き換える前に見せる中身。 */
export function summarize(records: Records) {
  const data = (key: string) => parsed(records[key] ?? "null");
  const money = data(MAIN_KEY)?.money;
  const found = data(`${PREFIX}field-guide`)?.found;
  const photos = data(PHOTO_KEY)?.photos;
  return {
    money: isCount(money) ? money : 0,
    creatures: isObject(found) ? Object.values(found).filter((n) => isCount(n) && n > 0).length : 0,
    photos: Array.isArray(photos) ? photos.length : 0,
  };
}

function overwrite(storage: Storage, records: Records) {
  // 先に全部消す。古い記録を残したまま書くと、容量が2倍要る
  for (const key of saveKeys(storage)) storage.removeItem(key);
  for (const [key, value] of Object.entries(records)) storage.setItem(key, value);
}

/**
 * 記録をすべて置き換える。途中で書けなくなったら元に戻す。
 * 返すのは { replaced, before }。replaced が false で before があるのは、元にも戻せなかったときだけ。
 */
export function replaceRecords(storage: Storage, records: Records): { replaced: boolean; before?: Records } {
  let before: Records;
  try {
    before = readRecords(storage);
  } catch {
    return { replaced: false };
  }
  try {
    overwrite(storage, records);
    return { replaced: true };
  } catch {
    try {
      overwrite(storage, before);
      return { replaced: false };
    } catch {
      return { replaced: false, before };
    }
  }
}

/**
 * このページからの書き込みを、開き直すまで止める。止めないと、開き直す前に動くゲームが、古い状態を書き戻す。
 * localStorage に代入すると記録が1件増えるだけなので、prototype（Storage.prototype）を書き換える。
 */
export function sealWrites(prototype: Storage) {
  prototype.setItem = prototype.removeItem = prototype.clear = () => {};
}
