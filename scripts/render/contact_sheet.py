"""Six close-ups for service rows. Run at repository root with Pillow."""
from pathlib import Path
from PIL import Image, ImageOps

art = Path('assets/img')
plates = [
    ('projects/spareparts2', '#92b3ea', 1.5, -.11, .15),
    ('sleeve-whatsapp-bot', '#d3ed78', 1.9, .04, -.045),
    ('workstation', '#ece8dd', 1.47, -.08, .10),
    ('projects/mina0', '#ff7c40', 1.54, .06, -.18),
    ('aura-x1', '#ccc2af', 1.25, .05, -.08),
    ('projects/whatsapp-bot2', '#22473f', 1.78, -.06, .22),
]
size = 400
sheet = Image.new('RGB', (size * 3, size * 2))
for index, (source, paper, scale, dx, dy) in enumerate(plates):
    tile = Image.new('RGB', (size, size), paper)
    original = Image.open(art / (source + '.webp')).convert('RGBA')
    detail = ImageOps.contain(original, (round(size * scale),) * 2, Image.Resampling.LANCZOS)
    x = round(size * (.5 + dx) - detail.width / 2)
    y = round(size * (.5 + dy) - detail.height / 2)
    tile.paste(detail, (x, y), detail)
    sheet.paste(tile, (index % 3 * size, index // 3 * size))
sheet.save(art / 'contact-sheet.webp', quality=85, method=6)
