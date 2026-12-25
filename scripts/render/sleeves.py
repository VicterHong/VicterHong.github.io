"""Print the four record sleeves. Run from the repo root with Pillow, fonttools[woff] and numpy."""
from io import BytesIO
from pathlib import Path
from math import sin, cos, pi
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

out = Path('assets/img')
ink = '#191914'
ivory = '#eef2f4'
rng = np.random.default_rng(24)


def typeface(name, weight=None):
    font = TTFont('assets/fonts/instrument-' + name + '-normal.woff2')
    if weight:
        font = instantiateVariableFont(font, {'wght': weight})
    font.flavor = None
    data = BytesIO()
    font.save(data)
    return data.getvalue()


sans = typeface('sans-latin-wght', 700)
serif = typeface('serif-latin-400')


def print_type(text, xy, width, color, face=sans):
    font = ImageFont.truetype(BytesIO(face), 300)
    x0, y0, x1, y1 = font.getbbox(text)
    mask = Image.new('L', (x1 - x0, y1 - y0))
    ImageDraw.Draw(mask).text((-x0, -y0), text, font=font, fill=255)
    mask = mask.resize((width, round(mask.height * width / mask.width)), Image.Resampling.LANCZOS)
    sheet.paste(color, (xy[0], xy[1], xy[0]+width, xy[1]+mask.height), mask)


def finish(slug):
    # Offset grain and pressure at the sleeve folds.
    grain = rng.normal(0, 4, (1000, 1000))
    grain[:, :16] += np.linspace(-21, 8, 16)
    grain[:, -5:] -= 16
    texture = np.asarray(sheet) + grain[..., None]
    cover = Image.fromarray(np.clip(texture, 0, 255).astype(np.uint8))
    cover.resize((800, 800), Image.Resampling.LANCZOS).save(out / ('sleeve-' + slug + '.webp'), quality=82)
    cover.resize((168, 168), Image.Resampling.LANCZOS).save(out / ('thumb-' + slug + '.webp'), quality=86)


def label(color):
    print_type('VIVASTIC', (44, 40), 136, color)
    draw.line((44, 86, 956, 86), color, 3)


# MINA: offset-print black cat, cut by the scan lines of the workstation.
red = '#f95822'
sheet = Image.new('RGB', (1000, 1000), red)
draw = ImageDraw.Draw(sheet)
label(ink)
print_type('MINA', (35, 112), 930, ink)
draw.ellipse((216, 286, 784, 854), ivory)
for y in range(338, 810, 17):
    draw.rectangle((0, y, 1000, y + round((y - 300) / 44)), red)
draw.polygon(((148, 660), (156, 339), (394, 563), (619, 563), (844, 339), (852, 660)), ink)
draw.ellipse((117, 519, 883, 1120), ink)
for x in [342, 658]:
    draw.ellipse((x-85, 687, x+85, 817), ivory)
    draw.ellipse((x-30, 685, x+30, 821), ink)
draw.polygon(((477, 820), (523, 820), (500, 846)), red)
for i in range(3):
    y = 782 + i * 58
    draw.line((14, y-64+i*45, 224, y), ivory, 8)
    draw.line((986, y-64+i*45, 776, y), ivory, 8)
print_type('REMOTE CONTROL', (383, 920), 234, ivory)
finish('mina')

# Stock: one empty slot in a stack of modular bins.
blue = '#1f36bc'
sheet = Image.new('RGB', (1000, 1000), '#a9caff')
draw = ImageDraw.Draw(sheet)
label(blue)
print_type('Spareparts', (34, 112), 923, blue)
print_type('INVENTORY', (48, 324), 154, blue)
for j in range(-1, 5):
    for k in range(-1, 6):
        x, y = 500 + (k-j)*168, 404 + (j+k)*77
        if j+k < 0 or (j, k) == (1, 1):
            continue
        a, b = (red, ink) if (j, k) == (1, 2) else (blue, '#10175b')
        draw.polygon([(x-157,y),(x,y+72),(x,y+190),(x-157,y+118)], a)
        draw.polygon([(x+157,y),(x,y+72),(x,y+190),(x+157,y+118)], b)
        draw.polygon([(x-157,y),(x,y+72),(x+157,y),(x,y-72)], ivory)
        draw.ellipse((x-55, y-26, x+55, y+26), a)
finish('spareparts')

# Messages: analogue echo.
lime = '#d3ed78'
sheet = Image.new('RGB', (1000, 1000), lime)
draw = ImageDraw.Draw(sheet)
label(ink)
for k in range(60):
    x, y = 493 + 227*sin(k*.108), 239 + k*7
    dx = 228 + 24*cos(k*.25)
    draw.ellipse((x-dx, y-121, x+dx, y+121), fill=ink, outline=lime, width=3)
for x in (371, 499, 627):
    draw.ellipse((x-39, 408, x+39, 486), ivory)
print_type('WhatsApp', (35, 785), 701, ink)
print_type('Family', (781, 821), 141, ink, serif)
print_type('Assistant', (781, 884), 184, ink, serif)
finish('whatsapp-bot')

sheet = Image.new('RGB', (1000, 1000), ivory)
draw = ImageDraw.Draw(sheet)
label(ink)
print_type('AURA', (38, 120), 924, ink, serif)
print_type('X1', (48, 885), 91, ink)
headset = Image.open(out / 'aura-x1.webp').convert('RGBA').resize((977, 977))
sheet.paste(headset, (24, 111), headset)
finish('aura')

# Vivastic Sessions: optical prints cut from successive ellipses. Keep the
# same paper, grain and type as the project collection, with a separate palette.
rng = np.random.default_rng(47)
for slug, title, paper, paint, accent, count in [
    ('gratis', 'Sleeve', '#dde4e9', '#193528', '#ef5c2c', 17),
    ('standar', 'Tracklist', '#ed5427', '#171713', '#eef2f4', 34),
    ('profesional', 'Master', '#a5bdec', '#182136', '#eef2f4', 22),
    ('enterprise', 'Studio', '#1e241e', '#e3eaee', '#ed6839', 25),
]:
    sheet = Image.new('RGB', (1000, 1000), paper)
    draw = ImageDraw.Draw(sheet)
    print_type('VIVASTIC', (45, 43), 147, paint)
    print_type('SESSIONS', (809, 43), 146, paint)
    print_type('PLAN', (874, 129), 79, paint)
    draw.line((45, 86, 955, 86), fill=paint, width=3)
    print_type(title, (36, 114), 797 if len(title) > 6 else 734, paint, serif)
    art = Image.new('RGB', (1000, 608), paper)
    pen = ImageDraw.Draw(art)
    for i in range(count):
        t = i / (count - 1)
        if slug == 'standar':
            a, b, x, y, angle = 95 + t * 50, 290, 66 + 868*t, 304 + 77*sin(2*pi*t), .4 + .73*sin(2*pi*t)
        elif slug == 'gratis':
            a, b, x, y, angle = 244, 244, 100 + 800*t, 300 + 118*cos(2*pi*t), 0
        elif slug == 'profesional':
            a, b, x, y, angle = 135 + 120*t, 348, 140 + 720*t, 280, t*pi
        else:
            a, b, x, y, angle = 100 + 192*t, 318, 500 + 260*cos(2*pi*t), 284 + 60*sin(2*pi*t), t*pi
        points = []
        for j in range(161):
            u, v = a*cos(j*pi/80), b*sin(j*pi/80)
            points.append((x+u*cos(angle)-v*sin(angle), y+v*cos(angle)+u*sin(angle)))
        pen.polygon(points, fill=paint, outline=paper, width=5)
    pen.ellipse((x-79, y-79, x+79, y+79), accent)
    pen.ellipse((x-10, y-10, x+10, y+10), paint)
    sheet.paste(art, (0, 392))
    grain = rng.normal(0, 6.3, (1000, 1000))
    grain[:, :14] += np.linspace(-36, 9, 14)
    grain[:, -4:] -= 20
    grain[-6:] -= 12
    texture = np.asarray(sheet) + grain[..., None]
    cover = Image.fromarray(np.clip(texture, 0, 255).astype(np.uint8))
    cover.resize((760, 760), Image.Resampling.LANCZOS).save(out / ('edition-' + slug + '.webp'), quality=86)
    cover.resize((320, 320), Image.Resampling.LANCZOS).save(out / ('edition-' + slug + '-small.webp'), quality=82)
