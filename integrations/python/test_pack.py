import base64
from io import BytesIO
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image

import pack


class PackagingTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.image = self.root / "private-example.png"
        im = Image.new("RGBA", (60, 40), "red")
        im.paste((0, 255, 0, 0), (10, 10, 30, 30))
        exif = Image.Exif()
        exif[270] = "PRIVATE"
        im.save(self.image, exif=exif)
        self.box = dict(id="r1", label="线索", x=10, y=10, w=20, h=20)
        self.spec = dict(caseId="demo", width=60, height=40, regions=[self.box])

    def test_only_selected_pixels_and_fields(self):
        self.box.update(filename="PRIVATE", data="PRIVATE", comment="PRIVATE")
        case = pack.build_case(self.image, self.spec)
        self.assertNotIn("PRIVATE", pack.serialize(case))
        uri = case["regions"][0]["data"]
        self.assertTrue(uri.startswith("data:image/jpeg;base64,"))
        with Image.open(BytesIO(base64.b64decode(uri.split(",")[1]))) as image:
            self.assertEqual(image.size, (20, 20))
            self.assertFalse(image.getexif())
            self.assertEqual(image.getpixel((0, 0)), (255, 255, 255))

    def test_reject_mismatched_spec(self):
        for change in [dict(caseId="a/b"), dict(width=40), dict(height=40.0),
                       dict(regions=[]), dict(regions=[self.box]*33),
                       dict(regions=[self.box, self.box])]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                pack.build_case(self.image, self.spec | change)

    def test_reject_invalid_region(self):
        for change in [dict(id="!"), dict(x=-1), dict(y=True), dict(w=0),
                       dict(h=31), dict(w=51), dict(h=1.2), dict(label=" "),
                       dict(label="a"*61), dict(note="a"*501),
                       dict(x=0, y=0, w=60, h=40)]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                pack.build_case(self.image, self.spec | {"regions": [self.box | change]})

    def test_size_limits_and_rotation(self):
        with patch.object(pack, "MAX_BYTES", 128), self.assertRaises(ValueError):
            pack.build_case(self.image, self.spec)
        im = Image.new("RGB", (2600, 500), "orange")
        small = dict(self.box, x=0, y=0, w=2560, h=500)
        spec = dict(self.spec, width=2600, height=500, regions=[small])
        im.save(self.image)
        region = pack.build_case(self.image, spec)["regions"][0]
        with Image.open(BytesIO(base64.b64decode(region["data"].split(",")[1]))) as image:
            self.assertEqual(image.size, (1280, 250))
        self.assertEqual(region["w"], 2560)
        exif = Image.Exif()
        exif[274] = 6
        im.save(self.image, exif=exif)
        with self.assertRaises(ValueError):
            pack.build_case(self.image, spec)

    def test_cli_preserves_note_replaces_old_payload(self):
        self.box["note"] = '</ScRiPt><script>alert("注入")</script>'
        spec = self.root / "spec.json"
        spec.write_text(json.dumps(self.spec), encoding="utf-8")
        template = self.root / "template.html"
        source = pack.CASE_TAG + '{"data":"OLD_PIXELS"}</script>'
        template.write_text(source, encoding="utf-8")
        page = self.root / "review.html"
        out = self.root / "case.json"
        subprocess.run([sys.executable, "-B", pack.__file__, self.image, spec, "-o", out,
                        "--html", page, "--template", template], check=True)
        result = page.read_text(encoding="utf-8")
        self.assertEqual(result.lower().count("</script>"), 1)
        self.assertNotIn("OLD_PIXELS", result)
        embedded = json.loads(result.removeprefix(pack.CASE_TAG).removesuffix("</script>"))
        self.assertEqual(embedded, json.loads(out.read_text(encoding="utf-8")))
        self.assertEqual(embedded["regions"][0]["note"], self.box["note"])
        template.write_text(source * 2, encoding="utf-8")
        with self.assertRaises(ValueError):
            pack.render_html(embedded, template)


if __name__ == "__main__":
    unittest.main()
