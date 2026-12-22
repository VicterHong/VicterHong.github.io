"""Pack the Cycles still and linear depth map for the interactive KA-01."""
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageFilter

source = Path(sys.argv[1])
output = Path(sys.argv[2])
output.mkdir(parents=True, exist_ok=True)
art = Image.open(source).convert('RGBA')
w, h = art.size
z = Image.open(source.with_name('depth0001.png')).convert('L')
alpha = np.asarray(art.getchannel('A'), dtype=float)
solid = alpha >= 254
y, x = np.ogrid[:h, :w]
x, y = x/w, y/h


def smooth(t):
    t = np.clip(t, 0, 1)
    return t*t*(3-2*t)


def blur(values, radius):
    layer = Image.fromarray(values.astype('uint8'))
    return np.asarray(layer.filter(ImageFilter.GaussianBlur(radius*w/1600)), dtype=float)


# Preserve fine keys and cables. Denoise only the shadow catcher,
# dividing by uncovered area so there is no dark halo around the object.
def shadow(radius):
    return blur(np.where(solid, 0, alpha), radius) * 255 / np.maximum(blur(~solid*255, radius), 1)


soft = shadow(11)
mask = smooth(x/.185) * smooth((1-x)/.15) * smooth((1-y)/.094) * smooth((y-.44)/.27)
shade = np.maximum(soft, shadow(2.1)*.94) * mask
alpha = np.where(solid, 255, np.maximum(shade, alpha * smooth((alpha-162)/90)))
art.putalpha(Image.fromarray(alpha.astype('uint8')))
# Warm studio contrast and a light grain are retained in the plastic.
art.save(output/'workstation.webp', quality=92, method=6)
# Blur depth discontinuities, then reduce to a single 8-bit channel.
depth = np.asarray(z, dtype=float)
depth = np.where(solid, depth, (depth-156) * smooth(alpha / 104) + 156)
depth = Image.fromarray(depth.astype('uint8')).filter(ImageFilter.GaussianBlur(w/245))
depth.resize((480, 432), Image.Resampling.LANCZOS).save(output/'workstation-depth.png', optimize=True)
