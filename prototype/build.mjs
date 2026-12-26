// 2通りに作る。dist/site/ は配る版で、プログラムとモデルを分ける。
// dist/index.html は手元の確認用で、file:// では別ファイルを読めないため、すべてを埋め込む。
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, dirname, relative } from "node:path";
import { gzipSync } from "node:zlib";
import { Logger, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, resample, simplify, textureCompress, weld } from "@gltf-transform/functions";
import { build } from "esbuild";
import { MeshoptEncoder } from "meshoptimizer/encoder";
import { MeshoptSimplifier } from "meshoptimizer/simplifier";
import sharp from "sharp";
import { townTemplate } from "./feature-files.mjs";
import { breakdown } from "./breakdown.mjs";

// npm run build -- _template のように渡すと、登録していないエリアも入れた dist/_template.html を作る
const args = process.argv.slice(2);
const androidTown = args.includes("--android-town");
if (androidTown && args.length !== 1) throw new Error("--android-town は単独で指定してください");
const extra = androidTown ? undefined : args[0];

const at = (path) => new URL(path, import.meta.url);

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .setLogger(new Logger(Logger.Verbosity.WARN))
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder });

/**
 * 依頼の間だけ出る相手と道具は、住人より粗くする。同じ細かさのまま入れると、あとの遊びを入れる余地が無くなるため。
 * 町にいつもいる姿は近くで見られるので、対象にしない。
 */
const ROUGH = /\/(creature|item)_[^/]+\.glb$/;
const roughen = simplify({ simplifier: MeshoptSimplifier, ratio: 0.25, error: 0.03 });

/** 読み込みを短くするため、配る直前にモデルを軽くする。assets/ の元モデルは変えない。 */
const compacted = new Map();
/** モデルのほかに、起動の前に MODELS へ置く物。 */
const attached = new Map();
const compactModels = (into) => ({
  name: "compact-models",
  setup({ onLoad }) {
    onLoad({ filter: /\.glb$/ }, async ({ path }) => {
      const model = await io.read(path);
      await model.transform(
        dedup(), weld(), ...(ROUGH.test(path) ? [roughen] : []), resample(), prune(),
        textureCompress({ encoder: sharp, targetFormat: "webp", quality: 88 }),
        meshopt({ encoder: MeshoptEncoder, level: "high" }));
      const name = relative(at("..").pathname, path);
      into.set(name, await io.writeBinary(model));
      // プログラムには埋め込まず、起動の前に MODELS へ置く。圧縮の仕方を、プログラムと分けるため
      return { contents: `export default globalThis.MODELS[${JSON.stringify(name)}];` };
    });
  },
});

/** 従来の描画の部品まで入ると、three.js が二重になる。alias では three/addons まで置き換わるので使えない。 */
const onlyWebGPU = {
  name: "only-webgpu",
  setup(build) {
    build.onResolve({ filter: /^three$/ }, ({ resolveDir, kind }) => build.resolve("three/webgpu", { resolveDir, kind }));
  },
};

/**
 * 物理エンジンのパッケージは、WASM を文字にしてプログラムに埋め込んでいる。取り出してモデルと同じ所に置く。
 * 埋め込んだままだと4割大きくなり、プログラムを直すたびに、変わらない WASM まで届け直すことになる。
 */
const WASM = "physics.wasm";
const separateWasm = {
  name: "separate-wasm",
  setup({ onLoad }) {
    onLoad({ filter: /rapier3d-compat\/dist\/rapier\.mjs$/ }, async ({ path }) => {
      const code = await readFile(path, "utf8");
      const embedded = [...code.matchAll(/\w+\.toByteArray\("([A-Za-z0-9+/=]+)"\)/g)];
      if (embedded.length !== 1) throw new Error("物理エンジンの WASM が見つかりません。パッケージの版が変わっていないか確かめてください");
      const [[call, wasm]] = embedded;
      attached.set(WASM, Buffer.from(wasm, "base64"));
      // 初期化は yield で待てる形に書かれている。配る版では、まだ届いていないことがあるので待つ
      return { contents: code.replace(call, `(yield globalThis.MODELS[${JSON.stringify(WASM)}])`), loader: "js" };
    });
  },
};

const withExtraArea = {
  name: "extra-area",
  setup({ onLoad }) {
    onLoad({ filter: /src\/areas\/index\.js$/ }, async ({ path }) => ({
      contents: `${await readFile(path, "utf8")}\nexport * from "./${extra}/index.js";`, loader: "js", resolveDir: dirname(path),
    }));
  },
};

const result = await build({
  entryPoints: [at("src/main.js").pathname],
  bundle: true,
  minify: true,
  write: false,
  format: "iife",
  target: "es2022",
  charset: "utf8",
  plugins: [onlyWebGPU, compactModels(compacted), separateWasm, ...(extra ? [withExtraArea] : [])],
});

const template = townTemplate();
const [before, after] = template.split("<!-- BUNDLE -->");
const script = result.outputFiles[0].text;

async function emit(name, tag) {
  await mkdir(at("dist/"), { recursive: true });
  const html = `${before}${tag}${after}`;
  await writeFile(at(`dist/${name}`), html);
  console.log(`dist/${name} ${Math.ceil(Buffer.byteLength(html) / 1024)} KiB`);
}

// 読み込みの終わる順はビルドのたびに変わるので、並びを決めておく
const models = new Map([...compacted].sort(([a], [b]) => (a < b ? -1 : 1)));

const base64 = (bytes) => Buffer.from(bytes).toString("base64");
const decode = `const decode = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));`;

if (!androidTown) await emit(`${extra ?? "index"}.html`, `<script>
{
  ${decode}
  globalThis.MODELS = {${[...models, ...attached].map(([name, glb]) => `${JSON.stringify(name)}: decode("${base64(glb)}")`).join(",\n")}};
}
</script>
<script>${script}</script>`);

if (!extra) {
  // APKの生成中もブラウザの試遊とレースのビルドが既存の配布先を使えるようにする。
  const destination = androidTown ? "dist/android-town/site/" : "dist/site/";
  const site = at(destination);
  // 前のビルドの、名前の違うファイルが残って一緒に配られるのを防ぐ
  await rm(site, { recursive: true, force: true });
  await mkdir(new URL("assets/", site), { recursive: true });
  let total = 0;
  /** 名前に中身の印を付け、変わらないファイルを、ブラウザがずっと使い回せるようにする。 */
  const put = async (name, data) => {
    const [stem, type] = name.split(".");
    const path = `assets/${stem}-${createHash("sha256").update(data).digest("hex").slice(0, 10)}.${type}`;
    await writeFile(new URL(path, site), data);
    total += gzipSync(data).length;
    return path;
  };
  const program = await put("town.js", script);
  const places = {};
  for (const [name, data] of [...models, ...attached]) places[name] = await put(basename(name), data);

  const html = `${before}<script>
(async () => {
  const places = ${JSON.stringify(places)};
  // モデルを待つ間に、プログラムも取り寄せておく
  document.head.append(Object.assign(document.createElement("link"), { rel: "preload", as: "script", href: "${program}" }));
  const late = ${JSON.stringify(WASM)};
  const names = Object.keys(places).filter((name) => name !== late);
  let done = 0;
  const read = async (name) => {
    const response = await fetch(places[name]);
    if (!response.ok) throw new Error(places[name] + " を読めません（" + response.status + "）");
    return new Uint8Array(await response.arrayBuffer());
  };
  globalThis.MODELS = {};
  try {
    const models = Promise.all(names.map(async (name) => {
      MODELS[name] = await read(name);
      LOADING.show((++done / names.length) * 0.2, "町の材料を取り寄せています…");
    }));
    // 配る物の半分を占めるが、町を組み立てたあとまで使わない。待たずに組み立て始め、使う所で待つ
    MODELS[late] = read(late);
    MODELS[late].catch(() => {});
    await models;
    const script = Object.assign(document.createElement("script"), { src: "${program}" });
    script.onerror = () => LOADING.fail("プログラムを読めません");
    document.body.append(script);
  } catch (error) {
    LOADING.fail(error.message);
  }
})();
</script>${after}`;
  await writeFile(new URL("index.html", site), html);
  total += gzipSync(html).length;
  console.log(`${destination} 圧縮して ${Math.ceil(total / 1024)} KiB、${models.size + attached.size + 2}ファイル`);

  if (!androidTown) await buildRace();
}

/** レースは別のアプリにするので、町の dist/site/ とは別の場所へ、それだけで配れる形で作る。 */
async function buildRace() {
  const site = new URL("race-site/", at("dist/"));
  await rm(site, { recursive: true, force: true });
  await mkdir(new URL("assets/", site), { recursive: true });
  const put = async (name, data) => {
    const [stem, type] = name.split(".");
    const path = `assets/${stem}-${createHash("sha256").update(data).digest("hex").slice(0, 10)}.${type}`;
    await writeFile(new URL(path, site), data);
    return path;
  };
  const used = new Map();
  const output = await build({
    entryPoints: [at("src/race/main.js").pathname], bundle: true, minify: true, write: false, format: "iife",
    target: "es2022", charset: "utf8", plugins: [onlyWebGPU, compactModels(used)],
  });
  const code = output.outputFiles[0].text;
  const [head, tail] = (await readFile(at("src/race/index.html"), "utf8")).split("<!-- BUNDLE -->");
  // モデルの圧縮が終わる順は毎回違う。通常版と測定依頼版の同梱内容をバイト単位で照合できるようにする。
  const ordered = [...used].sort(([a], [b]) => a.localeCompare(b, "en"));
  const inline = ordered.map(([name, glb]) => `${JSON.stringify(name)}: Uint8Array.from(atob("${base64(glb)}"), (c) => c.charCodeAt(0))`);
  await writeFile(at("dist/race.html"), `${head}<script>globalThis.MODELS = {${inline.join(",\n")}};</script>\n<script>${code}</script>${tail}`);

  const program = await put("race.js", code);
  const places = {};
  for (const [name, data] of ordered) places[name] = await put(basename(name), data);
  const page = `${head}<script>
(async () => {
  globalThis.MODELS = {};
  try {
    await Promise.all(Object.entries(${JSON.stringify(places)}).map(async ([name, path]) => {
      const response = await fetch(path);
      if (!response.ok) throw new Error(path + " を読めません（" + response.status + "）");
      MODELS[name] = new Uint8Array(await response.arrayBuffer());
    }));
    document.body.append(Object.assign(document.createElement("script"), { src: "${program}" }));
  } catch (error) {
    document.getElementById("notice").textContent = error.message;
  }
})();
</script>${tail}`;
  await writeFile(new URL("index.html", site), page);
  // 測定版を入口にしたときも「レースで遊ぶ」から測定に戻らないようにする
  await writeFile(new URL("bench.html", site), page.replace("</title>", `</title><script>
if (!new URLSearchParams(location.search).has("play")) {
  if (!location.hash) history.replaceState(null, "", "#bench");
  if (new URLSearchParams(location.hash.slice(1)).has("bench")) document.title += " 速さの測定";
}
</script>`));
  console.log(`dist/race-site/ プログラムは圧縮して ${Math.ceil(gzipSync(code).length / 1024)} KiB`);
}

console.log("\n内訳（圧縮して）");
for (const [kind, kib] of Object.entries(breakdown(script, models))) console.log(`  ${kind}: ${kib.toFixed(0)} KiB`);
