import json
import tempfile
import unittest
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

from verify_apk import MODEL_COUNT, verify_assets, verify_manifest


class TownPackageTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.apk = Path(temp.name) / "test.apk"
        self.site = Path(temp.name) / "site"
        (self.site / "assets").mkdir(parents=True)
        self.files = {}
        for name in ["town.js", "physics.wasm", *(f"model_{i}.glb" for i in range(MODEL_COUNT))]:
            data = name.encode()
            stem, ext = name.split(".")
            path = f"assets/{stem}-{sha256(data).hexdigest()[:10]}.{ext}"
            self.files[path] = data
        self.files["index.html"] = json.dumps(list(self.files)).encode()
        for name, data in self.files.items():
            (self.site / name).write_bytes(data)

    def package(self, extra=None):
        with ZipFile(self.apk, "w") as archive:
            for name, data in self.files.items():
                archive.writestr("assets/town/" + name, data)
            if extra:
                archive.writestr(extra, b"extra")

    def test_runtime_profile_can_coexist_with_all_town_files(self):
        self.package("assets/dexopt/baseline.prof")
        self.assertEqual(MODEL_COUNT + 3, verify_assets(self.apk, self.site))

    def test_an_old_script_or_race_file_fails_the_package(self):
        for path in ("assets/town/assets/town-0000000000.js", "assets/race/index.html"):
            with self.subTest(path=path):
                self.package(path)
                with self.assertRaisesRegex(ValueError, "APKと配布元"):
                    verify_assets(self.apk, self.site)

    def test_missing_model_fails_even_if_it_is_also_missing_from_disk(self):
        model = next(name for name in self.files if name.endswith(".glb"))
        del self.files[model]
        self.package()
        with self.assertRaisesRegex(ValueError, "APKと配布元"):
            verify_assets(self.apk, self.site)
        (self.site / model).unlink()
        with self.assertRaisesRegex(ValueError, "HTMLと配布元"):
            verify_assets(self.apk, self.site)

    def test_duplicate_entry_is_rejected_even_for_the_same_bytes(self):
        self.package()
        with self.assertWarns(UserWarning), ZipFile(self.apk, "a") as archive:
            archive.writestr("assets/town/index.html", self.files["index.html"])
        with self.assertRaisesRegex(ValueError, "重複"):
            verify_assets(self.apk, self.site)

    def test_wrong_bytes_fail_even_if_the_site_and_apk_share_the_same_stale_name(self):
        script = next(name for name in self.files if name.endswith(".js"))
        self.files[script] = b"changed"
        self.package()
        with self.assertRaisesRegex(ValueError, "内容"):
            verify_assets(self.apk, self.site)
        (self.site / script).write_bytes(self.files[script])
        with self.assertRaisesRegex(ValueError, "ハッシュ"):
            verify_assets(self.apk, self.site)


class PreviewManifestTest(unittest.TestCase):
    manifest = ("package: name='net.chiikawagta.town.preview' versionCode='1'\n"
                "launchable-activity: name='net.chiikawagta.town.TownActivity' label=''\n")

    def test_only_the_expected_preview_launcher_is_accepted(self):
        self.assertEqual([], verify_manifest(self.manifest))
        for field in (".preview", "TownActivity"):
            with self.subTest(field=field), self.assertRaises(ValueError):
                verify_manifest(self.manifest.replace(field, ""))

    def test_network_permission_is_rejected_even_if_sdk_specific(self):
        for key in ("uses-permission", "uses-permission-sdk-23"):
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, "INTERNET"):
                verify_manifest(self.manifest + f"{key}: name='android.permission.INTERNET'\n")
