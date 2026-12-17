"""staburu-logo.png から、余白を切り落とした透過ロゴとファビコンを作る（形・色・縦横比は変えない）。"""
from PIL import Image
import numpy as np
src = Image.open('staburu-logo.png').convert('RGB')
a = np.asarray(src).astype(float)
NAVY, VER = np.array([6, 35, 71.]), np.array([254, 71, 22.])
# 白背景との混ざり具合から不透明度を逆算し、縁の白いにじみを消す
def alpha(c):
    d = 255 - c
    return np.clip(((255 - a) * d).sum(2) / (d * d).sum(), 0, 1)
is_ver = a[:, :, 0] - a[:, :, 2] > 40
al = np.where(is_ver, alpha(VER), alpha(NAVY))
al[al < 0.06] = 0
al[al > 0.9] = 1  # 生成時のわずかな色むらを均す
rgb = np.where(is_ver[..., None], VER, NAVY)
out = Image.fromarray(np.dstack([rgb, al * 255]).astype('uint8'), 'RGBA')
box = out.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
trim = out.crop(box)
w = 720
trim = trim.resize((w, round(trim.height * w / trim.width)), Image.LANCZOS)
trim.save('public/brand/staburu-logo-trim.png', optimize=True)
print('logo', trim.size, box)
icon = Image.new('RGB', (256, 256), 'white')
m = out.crop(box); m.thumbnail((216, 216), Image.LANCZOS)
icon.paste(m, ((256 - m.width) // 2, (256 - m.height) // 2), m)
icon.resize((64, 64), Image.LANCZOS).save('public/favicon.png')
