"""Haluskan butiran render dan ekspor WebP transparan. Pakai: tide_web.py <png> <webp>"""
import sys

from PIL import Image, ImageFilter

source, target = sys.argv[1:]
image = Image.open(source).convert('RGBA')
alpha = image.getchannel('A')
image = image.convert('RGB').filter(ImageFilter.MedianFilter(3))
image.putalpha(alpha)
image.save(target, quality=80, method=6, alpha_quality=88)
print(image.size)
