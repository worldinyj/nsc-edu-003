# Bake short Korean note text onto a generated scene (the image model can't write Hangul reliably).
import sys, json
from PIL import Image, ImageDraw, ImageFont, ImageFilter
FONT = "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"

def note(base, box, lines, fill, ink=(60, 50, 45), size=24, angle=0, keep_below=None, top=False, plain=False, circle_last=False):
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    layer = Image.new("RGBA", (w + 24, h + 24), (0, 0, 0, 0))
    shadow = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle((10, 12, w + 10, h + 12), 4, fill=(0, 0, 0, 70))
    shadow = shadow.filter(ImageFilter.GaussianBlur(4))
    d = ImageDraw.Draw(layer)
    if not plain: layer.alpha_composite(shadow); d.rounded_rectangle((6, 6, w + 6, h + 6), 4, fill=fill + (255,), outline=tuple(max(0, c - 40) for c in fill) + (255,), width=2)
    font = ImageFont.truetype(FONT, size)
    total = sum(font.getbbox(line)[3] - font.getbbox(line)[1] for line in lines) + (len(lines) - 1) * 6
    y = 6 + 12 if top else 6 + (h - total) / 2
    for line in lines:
        bb = font.getbbox(line or " ")
        if not line.strip(): d.line((24, y + 8, w - 12, y + 8), fill=(170, 170, 170, 255), width=3); y += 22; continue
        d.text((6 + (w - (bb[2] - bb[0])) / 2 - bb[0], y - bb[1]), line, font=font, fill=ink + (255,))
        if circle_last and line is lines[-1]:
            lx = 6 + (w - (bb[2] - bb[0])) / 2 - bb[0] + font.getlength(line[:-1]); cw = font.getlength(line[-1])
            d.ellipse((lx - 3, y - 5, lx + cw + 5, y + (bb[3] - bb[1]) + 5), outline=ink + (255,), width=3)
        y += bb[3] - bb[1] + 6
    if angle: layer = layer.rotate(angle, resample=Image.BICUBIC, expand=True)
    original = base.copy()
    base.alpha_composite(layer, (x0 - 6 - (layer.width - w - 24) // 2, y0 - 6 - (layer.height - h - 24) // 2))
    if keep_below:  # restore pixels below a boundary line (an object in front of the note)
        (ax, ay), (bx, by), (cx, cy) = keep_below
        px_new, px_old = base.load(), original.load()
        for x in range(x0 - 20, x1 + 20):
            if x < ax or x > cx: continue
            bound = ay + (x - ax) * (by - ay) / (bx - ax) if x <= bx else by + (x - bx) * (cy - by) / (cx - bx)
            for yy in range(int(bound), y1 + 30):
                px_new[x, yy] = px_old[x, yy]
    return base

if __name__ == "__main__":
    src, spec, out = sys.argv[1:4]
    base = Image.open(src).convert("RGBA")
    for n in json.load(open(spec)):
        n["box"] = tuple(n["box"]); n["fill"] = tuple(n["fill"])
        if "ink" in n: n["ink"] = tuple(n["ink"])
        if "keep_below" in n: n["keep_below"] = [tuple(p) for p in n["keep_below"]]
        base = note(base, **n)
    full = base.convert("RGB")
    full.save(out.replace(".webp", "-noted.png"))
    full.resize((1500, 1000), Image.LANCZOS).save(out, "WEBP", quality=82, method=6)
    full.resize((900, 600), Image.LANCZOS).save(out.replace(".webp", "-check.jpg"), quality=82)
