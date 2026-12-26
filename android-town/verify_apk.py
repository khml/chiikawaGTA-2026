"""試作APKと、そのビルドで作った prototype/dist/android-town/site を照合する。"""
import os
import re
import subprocess
import sys
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent
SITE = ROOT.parent / "prototype/dist/android-town/site"
PACKAGE = "net.chiikawagta.town.preview"
LAUNCHER = "net.chiikawagta.town.TownActivity"
MODEL_COUNT = 17
# Androidの実行時プロファイルはゲームの配布物とは独立して生成される。
PROFILES = {"assets/dexopt/baseline.prof", "assets/dexopt/baseline.profm"}


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def site_files(site):
    index = (site / "index.html").read_text(encoding="utf-8")
    referenced = set(re.findall(r'"(assets/[^"/]+\.(?:js|wasm|glb))"', index))
    files = {p.relative_to(site).as_posix() for p in site.rglob("*") if p.is_file()}
    expected = {"index.html"} | referenced
    require(files == expected, f"HTMLと配布元の不一致 {files ^ expected}")
    require(sum(p.endswith(".glb") for p in files) == MODEL_COUNT, f"町のGLBが{MODEL_COUNT}個必要です")
    for stem, ext in (("town", "js"), ("physics", "wasm")):
        paths = [p for p in files if p.endswith("." + ext)]
        require(len(paths) == 1 and paths[0].startswith(f"assets/{stem}-"), f"{stem}の構成が違います")
    return files


def verify_assets(apk, site):
    files = site_files(site)
    with ZipFile(apk) as archive:
        names = archive.namelist()
        require(len(names) == len(set(names)), "APKに重複ファイルがあります")
        assets = {p for p in names if p.startswith("assets/")} - PROFILES
        expected = {"assets/town/" + p for p in files}
        require(assets == expected, f"APKと配布元の不一致 {assets ^ expected}")
        for path in sorted(files):
            content = (site / path).read_bytes()
            require(content and archive.read("assets/town/" + path) == content, f"内容が違います {path}")
            if path != "index.html":
                digest = sha256(content).hexdigest()[:10]
                require(re.fullmatch(rf"assets/\w+-{digest}\.(js|wasm|glb)", path, re.ASCII),
                        f"ハッシュとファイル名が一致しません {path}")
    return len(files)


def verify_manifest(manifest):
    require(f"package: name='{PACKAGE}' " in manifest, "試作版のIDと違います")
    require(f"launchable-activity: name='{LAUNCHER}'" in manifest, "起動画面がありません")
    permissions = re.findall(r"uses-permission[^:\n]*: name='([^']+)'", manifest)
    require(set(permissions) <= {PACKAGE + ".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"},
            f"想定外の権限 {permissions}")
    return permissions


def verify(apk):
    tools = Path(os.environ["ANDROID_HOME"]) / "build-tools/36.0.0"
    subprocess.run([tools / "apksigner", "verify", apk], check=True)
    manifest = subprocess.check_output([tools / "aapt", "dump", "badging", apk], text=True)
    permissions = verify_manifest(manifest)
    count = verify_assets(apk, SITE)
    print(manifest.splitlines()[0], "署名検証合格", "権限", permissions)
    print(f"町の全{count}ファイルが一致。HTML 1、JS 1、GLB {MODEL_COUNT}、WASM 1")
    print("SHA-256", sha256(apk.read_bytes()).hexdigest())


if __name__ == "__main__":
    verify(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "app/build/outputs/apk/debug/app-debug.apk")
