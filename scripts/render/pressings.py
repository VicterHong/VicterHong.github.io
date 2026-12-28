"""Artwork for the client room. Run from the root with Pillow, numpy and fonttools[woff]."""
from io import BytesIO
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont

out = Path('assets/img')
rng = np.random.default_rng(7)
font = TTFont('assets/fonts/instrument-serif-latin-400-normal.woff2')
font.flavor = None
face = BytesIO()
font.save(face)
face.seek(0)
typeface = ImageFont.truetype(face, 330)
size = 1200
y, x = np.indices((size, size), dtype=np.float32)
r = np.hypot(x - 600, y - 600)
angle = np.arctan2(y - 600, x - 600)


def sleeve(name, paper, moon, fur, whisker, nose):
    sheet = Image.new('RGB', (size, size), paper)
    pen = ImageDraw.Draw(sheet)
    pen.ellipse((138, 318, 1062, 1242), moon)
    # Fine offset stripes cut through the horizon.
    for j in range(10):
        v = 597 + j * 28
        pen.rectangle((0, v, 1200, v + 2 + j), paper)
    box = typeface.getbbox('Vivastic')
    letters = Image.new('L', (box[2] - box[0], box[3] - box[1]))
    ImageDraw.Draw(letters).text((-box[0], -box[1]), 'Vivastic', font=typeface, fill=255)
    sheet.paste(fur, (58, 40, 1142, 370), letters.resize((1084, 330), Image.Resampling.LANCZOS))
    # MINA's eyes are separate CSS layers so the printed face can blink.
    pen.polygon(((137, 848), (143, 417), (451, 624), (749, 624), (1057, 417), (1063, 848)), fur)
    pen.ellipse((80, 566, 1120, 1536), fur)
    pen.polygon(((566, 960), (634, 960), (600, 991)), nose)
    for i in range(3):
        a, b = 939 + i * 103, 980 + i * 50
        pen.line((0, a, 317, b), whisker, 7)
        pen.line((1200, a, 883, b), whisker, 7)
    # Paper fibres, worn edges and the faint impression of a record inside.
    stock = np.array(sheet, dtype=float)
    fleck = rng.normal(0, 6, (size, size))
    fleck += rng.normal(0, 3, (300, 300)).repeat(4, 0).repeat(4, 1)
    fleck += np.sin(x * 1.15 + y * .33) * np.cos(y * 1.21 - x * .33) * 5
    fleck += 8*np.exp(-((r-579)/6)**2) - 5*np.exp(-((r-587)/6)**2)
    fleck += 11*np.exp(-((x-18)/4)**2) - 13*np.exp(-((x-12)/4)**2)
    edge = np.minimum.reduce([x, y, size-x, size-y])
    stock[edge < rng.exponential(1.8, (size, size))] = (234, 217, 180)
    art = Image.fromarray(np.clip(stock+fleck[:, :, None], 0, 255).astype('uint8'))
    export(art, name)


def export(image, name):
    for width, suffix in [(960, ''), (360, '-small')]:
        image.resize((width, width), Image.Resampling.LANCZOS).save(out / (name+suffix+'.webp'), quality=80)


sleeve('mina-dusk', '#f75b25', '#ffdfa6', '#171713', '#e3eaee', '#ff6444')
sleeve('mina-dawn', '#25479d', '#ffb64c', '#eef2f4', '#20234a', '#cc4828')

# Stylus grooves, radial light, track breaks and runout. The label is typeset in the page.
a = angle + .92
light = (np.cos(a)**20 * 74 + np.sin(a-.19)**12 * 27 + np.cos(a-.42)**148 * 24)
light += np.sin(a*6 + .2) * 7 + np.cos(a*26) * 2
base = (16 + light) * (1 - .36*(r/600)**3)
grooves = np.sin(r*1.91 + np.sin(r*.53)*.5) * 9 + rng.normal(0, 4, 602)[r.astype(int).clip(0, 601)]
for lo, hi in [(0, 228), (298, 305), (407, 414), (506, 511), (574, 584), (591, 596)]:
    base[(r >= lo) & (r < hi)] *= .57
    grooves[(r >= lo) & (r < hi)] = 0
    base[(r >= hi) & (r < hi+2)] += 21
base += grooves + rng.normal(0, 1.5, r.shape)
base[r > 598] = 19
record = np.stack([base, base, base*.96], axis=-1)
export(Image.fromarray(record.clip(0, 255).astype('uint8')), 'pressing')
