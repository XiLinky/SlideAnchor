"""Package local image regions for the SlideAnchor offline review page."""
import argparse
import base64
from io import BytesIO
import json
from pathlib import Path
import re

from PIL import Image

TEMPLATE = Path(__file__).resolve().parents[2] / "review.html"
CASE_TAG = '<script id="case-data" type="application/json">'
MAX_BYTES = 48 * 1024 * 1024


def identifier(value):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", value):
        raise ValueError("Invalid caseId or region id")
    return value


def crop_url(image, box):
    # Composite transparency so RGB values behind transparent pixels stay private.
    crop = image.crop(box).convert("RGBA")
    rgb = Image.new("RGB", crop.size, "white")
    rgb.paste(crop, mask=crop.getchannel("A"))
    rgb.thumbnail((1280, 1280), Image.Resampling.LANCZOS)
    data = BytesIO()
    rgb.save(data, format="JPEG", quality=92, subsampling=0)
    return "data:image/jpeg;base64," + base64.b64encode(data.getvalue()).decode("ascii")


def serialize(case):
    text = json.dumps(case, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    if len(text.encode("utf-8")) > MAX_BYTES:
        raise ValueError("Case exceeds 48 MiB. Choose fewer or smaller regions.")
    return text


def build_case(image_path, spec):
    """Apply original-pixel boxes to an image. Never trust caller-supplied pixels."""
    if not isinstance(spec, dict) or not isinstance(spec.get("regions"), list):
        raise ValueError("Expected an object with regions")
    if not 1 <= len(spec["regions"]) <= 32:
        raise ValueError("Expected 1 to 32 regions")
    case_id = identifier(spec.get("caseId"))
    regions = []
    seen = set()
    with Image.open(image_path, formats=("PNG", "JPEG", "WEBP")) as image:
        width, height = image.size
        if any(type(spec.get(k)) is not int or spec[k] != n
               for k, n in (("width", width), ("height", height))):
            raise ValueError("Source image dimensions do not match the ROI specification")
        if getattr(image, "n_frames", 1) != 1 or image.getexif().get(274, 1) != 1:
            raise ValueError("Expected one image with normal orientation")
        for item in spec["regions"]:
            if not isinstance(item, dict):
                raise ValueError("Invalid region")
            key = identifier(item.get("id"))
            if key in seen:
                raise ValueError(f"Duplicate region id: {key}")
            seen.add(key)
            label, note = item.get("label"), item.get("note", "")
            if not isinstance(label, str) or not label.strip() or len(label) > 60:
                raise ValueError(f"{key}: expected a nonempty label of up to 60 characters")
            if not isinstance(note, str) or len(note) > 500:
                raise ValueError(f"{key}: expected a note of up to 500 characters")
            x, y, w, h = (item.get(field) for field in ("x", "y", "w", "h"))
            if not all(type(v) is int for v in (x, y, w, h)):
                raise ValueError(f"{key}: x, y, w, h must be integers")
            if not (0 <= x < x+w <= width and 0 <= y < y+h <= height):
                raise ValueError(f"{key}: empty or out-of-bounds region")
            if (w, h) == image.size:
                raise ValueError(f"{key}: full-image export is disabled")
            regions.append(dict(id=key, x=x, y=y, w=w, h=h, label=label, note=note,
                                data=crop_url(image, (x, y, x+w, y+h))))
    case = {"schema": "slideanchor.case/v1", "caseId": case_id,
            "width": width, "height": height, "regions": regions}
    serialize(case)
    return case


def render_html(case, template=TEMPLATE):
    """Replace only the JSON block of a trusted SlideAnchor review template."""
    source = Path(template).read_text(encoding="utf-8")
    if source.count(CASE_TAG) != 1:
        raise ValueError("Missing or duplicate case-data block")
    before, _, tail = source.partition(CASE_TAG)
    data, end, after = tail.partition("</script>")
    if not end or not isinstance(json.loads(data), dict):
        raise ValueError("Invalid case-data block")
    # Literal '<' could terminate this script element even in an inert JSON block.
    payload = serialize(case).replace("<", r"\u003c")
    return before + CASE_TAG + payload + end + after


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", type=Path)
    parser.add_argument("spec", type=Path, help="Region JSON from an agent or annotation tool")
    parser.add_argument("-o", "--output", type=Path, required=True)
    parser.add_argument("--html", type=Path, help="Additionally export a standalone review page")
    parser.add_argument("--template", type=Path, default=TEMPLATE)
    args = parser.parse_args()
    try:
        targets = [args.output] + ([args.html] if args.html else [])
        paths = {p.resolve() for p in targets}
        if len(paths) != len(targets) or paths.intersection(
                p.resolve() for p in [args.image, args.spec, args.template]):
            raise ValueError("Use separate output and input paths")
        spec = json.loads(args.spec.read_text(encoding="utf-8"))
        case = build_case(args.image, spec)
        page = render_html(case, args.template) if args.html else None
        args.output.write_text(serialize(case), encoding="utf-8")
        if page is not None:
            args.html.write_text(page, encoding="utf-8")
    except (OSError, ValueError, Image.DecompressionBombError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
