"""Tambahkan bayangan ke hasil tonearm.py lalu simpan untuk web.

    python3 scripts/render/tonearm_web.py <render.png>
"""
import sys

from PIL import Image, ImageChops, ImageFilter

arm = Image.open(sys.argv[1]).convert('RGBA').resize((1200, 360), Image.Resampling.LANCZOS)
shade = ImageChops.offset(arm.getchannel('A'), 5, 17).filter(ImageFilter.GaussianBlur(10)).point(lambda a: int(a * .44))
sheet = Image.new('RGBA', arm.size, (20, 12, 0, 0))
sheet.putalpha(shade)
sheet.alpha_composite(arm)
sheet.save('assets/img/lengan.webp', quality=88, method=6)
