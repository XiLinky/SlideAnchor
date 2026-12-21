"""Edit the stills and time-coded actions captured by film.cjs into README media."""
from functools import lru_cache
import json
import os
from pathlib import Path
import subprocess
import sys

from PIL import Image, ImageColor, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "samples" / "films"
W, H, BAR = 1120, 760, 104
INK = "#10272d"
COLORS = {"mint": "#54f7ce", "coral": "#ff806c", "gold": "#ffcc61"}


@lru_cache
def font(size):
    file = os.environ.get("SLIDEANCHOR_FONT") or subprocess.check_output(
        ["fc-match", "-f", "%{file}", "Noto Sans CJK SC:style=Bold"], text=True)
    return ImageFont.truetype(file, size)


def handoff(frame, folder, screen, label):
    """Pair the last desktop close-up with the actual narrow-viewport capture."""
    d = ImageDraw.Draw(frame)
    d.rectangle((0, BAR, W, BAR+H), fill="#17363c")
    d.text((60, 182), "发起人   /   桌面视窗", fill="white", font=font(25), anchor="lm")
    d.text((60, 242), label, fill=COLORS["mint"], font=font(42), anchor="lm")
    with Image.open(folder / "01-handoff-3.png") as source:
        detail = source.crop((90, 223, 670, 603))
        frame.paste(detail, (60, 307))
    d.text((60, 746), "粉色斑块     X 392    Y 421", fill="white", font=font(27), anchor="lm")
    d.text((60, 796), "CAM16-DEMO     /     原图像素", fill="#b1cbd1", font=font(18), anchor="lm")
    height = H-40
    ratio = height/screen.height
    x, y = 717, BAR+20
    frame.paste(screen.resize((round(screen.width*ratio), height), Image.Resampling.LANCZOS), (x, y))
    return ratio, x, y


def compose(folder, reel, scene):
    color = COLORS[scene.get("tone", "mint")]
    frame = Image.new("RGB", (W, H+BAR), INK)
    d = ImageDraw.Draw(frame)
    d.text((27, 47), reel["id"][:2], fill=color, font=font(49), anchor="lm")
    d.text((105, 47), reel["title"], fill="white", font=font(23), anchor="lm")
    d.line((225, 26, 225, 72), fill="#507279", width=2)
    caption = scene["caption"]
    face = font(37)
    assert d.textlength(caption, font=face) < W-277, caption
    d.text((255, 46), caption, fill=color, font=face, anchor="lm")
    box = scene.get("box")
    scale, x, y = scene.get("zoom", 1), 0, BAR
    with Image.open(folder / scene["png"]) as img:
        if scene.get("side"):
            scale, x, y = handoff(frame, folder, img, scene["side"])
        elif scale > 1:
            # Punch in without clipping the target near an edge.
            cx, cy = box["x"]+box["width"]/2, box["y"]+box["height"]/2
            x = round(max(W-W*scale, min(0, W/2-cx*scale)))
            y = BAR+round(max(H-H*scale, min(0, H/2-cy*scale)))
            view = (-x/scale, (BAR-y)/scale, (W-x)/scale, (H+BAR-y)/scale)
            frame.paste(img.resize((W, H), Image.Resampling.LANCZOS, box=view), (0, BAR))
        else:
            frame.paste(img, (0, BAR))
    if box:
        left, top = x+box["x"]*scale, y+box["y"]*scale
        right, bottom = left+box["width"]*scale, top+box["height"]*scale
        for offset, width, stroke in [(6, 7, INK), (5, 4, color)]:
            d.rounded_rectangle((left-offset, top-offset, right+offset, bottom+offset),
                                radius=10, width=width, outline=stroke)
    at = scene.get("at")
    center = (x+scale*at["x"], y+scale*at["y"]) if at else None
    return frame, center, color


def edit(folder, reel):
    total = sum(s["ms"] for s in reel["frames"])
    elapsed = 0
    for scene in reel["frames"]:
        base, center, color = compose(folder, reel, scene)
        ms = scene["ms"]
        assert ms % 100 == 0 and ms > 0
        for radius in ([11, 21, 31] if center and ms >= 400 else []) + [0]:
            frame = base.copy()
            d = ImageDraw.Draw(frame)
            hold = 100 if radius else ms
            if radius:
                px, py = center
                ring = (px-radius, py-radius, px+radius, py+radius)
                d.ellipse(ring, outline=INK, width=6)
                d.ellipse((ring[0]+1,ring[1]+1,ring[2]-1,ring[3]-1), outline=color, width=4)
            ms -= hold
            elapsed += hold
            d.rectangle((0,BAR-5,round(W*elapsed/total),BAR-1), fill=color)
            yield frame, hold, scene.get("videoOnly", False)


def render(folder, reel):
    name = OUT / reel["id"]
    args = ["ffmpeg","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24",
            "-s",f"{W}x{H+BAR}","-r","10","-i","pipe:0","-c:v","libx264","-threads","2",
            "-pix_fmt","yuv420p","-crf","16","-movflags","+faststart",str(name.with_suffix(".mp4"))]
    gif, durations = [], []
    with subprocess.Popen(args, stdin=subprocess.PIPE) as encoder:
        for frame, ms, video_only in edit(folder, reel):
            raw = frame.tobytes()
            for _ in range(ms//100):
                encoder.stdin.write(raw)
            if video_only:
                durations[-1] += ms
            else:
                gif.append(frame.resize((840,648), Image.Resampling.LANCZOS))
                durations.append(ms)
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("ffmpeg encoding failed")
    # A fixed palette keeps tissue colours stable and allows small GIF frame deltas.
    sheet = Image.new("RGB", (210, 162*len(gif)))
    for i, frame in enumerate(gif):
        sheet.paste(frame.resize((210,162)), (0,162*i))
    # Preserve editorial colours, otherwise accents get mapped to the tissue stain.
    reserved = [ImageColor.getrgb(c) for c in [*COLORS.values(), INK, "#ffffff"]]
    palette = sheet.quantize(256-len(reserved))
    palette.putpalette(palette.getpalette()[:3*(256-len(reserved))] +
                       [v for rgb in reserved for v in rgb])
    indexed = [f.quantize(palette=palette,dither=Image.Dither.NONE) for f in gif]
    target = name.with_suffix(".gif")
    indexed[0].save(target, save_all=True, append_images=indexed[1:], duration=durations,
                    loop=0, disposal=1, optimize=False)
    print(target.name, sum(durations)/1000, "seconds,", target.stat().st_size, "bytes", flush=True)


if __name__ == "__main__":
    source = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    for movie in json.loads((source/"reels.json").read_text(encoding="utf-8")):
        render(source, movie)
