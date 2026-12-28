"""Two ink jacket for the release archive. Run at repository root, like sleeves.py."""
from io import BytesIO
from pathlib import Path

from fontTools.ttLib import TTFont
import numpy as np
from PIL import Image, ImageDraw, ImageFont

size = 1200
out = Path('assets/img/journal.webp')
ink, paper, orange = '#171815', '#eef2f4', '#fa5626'
cover = Image.new('RGB', (size, size), orange)
pen = ImageDraw.Draw(cover)


def label(text, x, y, width, font, color):
    ft = TTFont(f'assets/fonts/instrument-{font}-normal.woff2')
    ft.flavor = None
    buf = BytesIO()
    ft.save(buf)
    buf.seek(0)
    face = ImageFont.truetype(buf, 400)
    l, t, r, b = face.getbbox(text)
    mask = Image.new('L', (r - l, b - t))
    ImageDraw.Draw(mask).text((-l, -t), text, fill=255, font=face)
    mask = mask.resize((width, round(width * mask.height / mask.width)), Image.Resampling.LANCZOS)
    cover.paste(color, (x, y, x + width, y + mask.height), mask)


# Relief of pages folding back into the arc of a record.
for i in range(35):
    u = i / 34
    cx = 845 - u * 545
    cy = 1030 - 48 * np.sin(u * np.pi)
    a = 540 - u * 418
    b = 594 - u * 394
    pen.ellipse((cx-a, cy-b, cx+a, cy+b), fill=orange, outline=ink, width=21)
pen.ellipse((248, 923, 352, 1137), fill=ink)
pen.ellipse((291, 1011, 309, 1049), fill=paper)
label('Vivastic', 37, 32, 1126, 'serif-latin-400', ink)
pen.line((44, 392, 1154, 392), ink, 4)
label('Catatan rilis', 50, 430, 310, 'sans-latin-wght', ink)

# Slight edge wear and spine pressure, built into the artwork, not a runtime filter.
rng = np.random.default_rng(25)
y, x = np.indices((size, size), dtype=np.float32)
s = np.asarray(cover, dtype=float)
grain = rng.normal(0, 9, x.shape) + rng.normal(0, 4, (300, 300)).repeat(4, 0).repeat(4, 1)
grain += np.sin(x * 1.07 + y * .36) * np.cos(y * 1.25 - x * .35) * 7
grain += 22*np.exp(-((x-19)/5)**2) - 40*np.exp(-((x-10)/6)**2)
edge = np.minimum.reduce([x, y, size-x, size-y])
s[edge < rng.exponential(2.8, x.shape)] = (248, 230, 199)
art = Image.fromarray(np.clip(s + grain[..., None], 0, 255).astype('uint8'))
art.resize((800, 800), Image.Resampling.LANCZOS).save(out, quality=86)
