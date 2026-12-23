// サーバーなしで開けるよう、Three.jsとモデルをすべて1つのHTMLに埋め込む。
// file:// で開いたページからは、別ファイルのモデルを読み込めないため。
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, relative } from "node:path";
import { gzipSync } from "node:zlib";
import { Logger, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, resample, simplify, textureCompress, weld } from "@gltf-transform/functions";
import { build } from "esbuild";
import { MeshoptEncoder } from "meshoptimizer/encoder";
import { MeshoptSimplifier } from "meshoptimizer/simplifier";
import sharp from "sharp";
import { breakdown, pack, unpack } from "./pack.mjs";

// npm run build -- _template のように渡すと、登録していないエリアも入れた dist/_template.html を作る
const [extra] = process.argv.slice(2);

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

/** 共有先の1MiBに収めるため、埋め込む直前にモデルを軽くする。assets/ の元モデルは変えない。 */
const compacted = new Map();
const compactModels = {
  name: "compact-models",
  setup({ onLoad }) {
    onLoad({ filter: /\.glb$/ }, async ({ path }) => {
      const model = await io.read(path);
      await model.transform(
        dedup(), weld(), ...(ROUGH.test(path) ? [roughen] : []), resample(), prune(),
        textureCompress({ encoder: sharp, targetFormat: "webp", quality: 88 }),
        meshopt({ encoder: MeshoptEncoder, level: "high" }));
      const name = relative(at("..").pathname, path);
      compacted.set(name, await io.writeBinary(model));
      // プログラムには埋め込まず、起動の前に MODELS へ置く。圧縮の仕方を、プログラムと分けるため
      return { contents: `export default globalThis.MODELS[${JSON.stringify(name)}];` };
    });
  },
};

/** 従来の描画の部品まで入ると、three.js が二重になる。alias では three/addons まで置き換わるので使えない。 */
const onlyWebGPU = {
  name: "only-webgpu",
  setup(build) {
    build.onResolve({ filter: /^three$/ }, ({ resolveDir, kind }) => build.resolve("three/webgpu", { resolveDir, kind }));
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
  plugins: [onlyWebGPU, compactModels, ...(extra ? [withExtraArea] : [])],
});

const template = await readFile(at("src/index.html"), "utf8");
const [before, after] = template.split("<!-- BUNDLE -->");
const script = result.outputFiles[0].text;
await mkdir(at("dist/"), { recursive: true });

async function emit(name, tag) {
  const html = `${before}${tag}${after}`;
  await writeFile(at(`dist/${name}`), html);
  console.log(`dist/${name} ${Math.ceil(Buffer.byteLength(html) / 1024)} KiB`);
}

// 読み込みの終わる順はビルドのたびに変わるので、並びを決めておく
const models = new Map([...compacted].sort(([a], [b]) => (a < b ? -1 : 1)));

const base64 = (bytes) => Buffer.from(bytes).toString("base64");
const decode = `const decode = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));`;

await emit(`${extra ?? "index"}.html`, `<script>
{
  ${decode}
  globalThis.MODELS = {${[...models].map(([name, glb]) => `${JSON.stringify(name)}: decode("${base64(glb)}")`).join(",\n")}};
}
</script>
<script>${script}</script>`);

// 1ファイル1MiBまでの共有先に置くための版。中身は同じで、開いたときに展開する。
await emit(`${extra ?? "index"}.packed.html`, `<script>
(async () => {
  ${decode}
  const stream = new Blob([decode("${base64(gzipSync(pack(script, models), { level: 9 }))}")]).stream().pipeThrough(new DecompressionStream("gzip"));
  const { code, models } = (${unpack})(new Uint8Array(await new Response(stream).arrayBuffer()));
  globalThis.MODELS = models;
  const script = document.createElement("script");
  script.textContent = code;
  document.body.append(script);
})().catch((error) => {
  document.getElementById("message").textContent = "起動できませんでした: " + error.message;
});
</script>`);

console.log("\n共有用のファイルの内訳");
for (const [kind, kib] of Object.entries(breakdown(script, models))) console.log(`  ${kind}: ${kib.toFixed(0)} KiB`);
