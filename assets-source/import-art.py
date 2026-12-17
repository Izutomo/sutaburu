"""イラスト原画（SVG）を、サイトで使う形に整えて src/art に置く。"""
import json, re, shutil, pathlib
src, out = pathlib.Path('assets-source/illustrations'), pathlib.Path('src/art')
(out / 'scenes').mkdir(parents=True, exist_ok=True)
for n in ('reserve', 'pickup', 'change', 'giveback'):
    shutil.copy(src / 'scenes' / f'{n}.svg', out / 'scenes' / f'{n}.svg')
g = json.loads((src / 'garments/garments.json').read_text('utf8'))
body = ',\n'.join(f"  {k}: {json.dumps(v, ensure_ascii=False)}" for k, v in g.items())
(out / 'garments.ts').write_text(
    "import type { ArtId } from '../config/catalog'\n\n/** 衣類の絵（viewBox 0 0 120 120）。色は --g-main / --g-sub / --g-light / --g-accent で反転できる */\n"
    f"export const GARMENTS: Record<ArtId, string> = {{\n{body},\n}}\n", 'utf8')
s = (src / 'heroC/hero.svg').read_text('utf8')
s = re.sub(r'<!--.*?-->\n?', '', s, flags=re.S)
def sub(a, b):
    global s
    assert a in s, a
    s = s.replace(a, b, 1)
# 左右の肩を画面の端で切らずに腕まで描き足し、濃紺の面は画面いっぱいに伸ばす
sub('viewBox="0 0 1000 900"', 'viewBox="-150 40 1310 860" overflow="visible" aria-hidden="true"')
sub('M-29.4 717.1L60.9 673', 'M-142 941.8L-126 826L-92 762L-29.4 717.1L60.9 673')
sub('M640.5 -3.2H1020.6V941.8H351.8Z', 'M1250.6 -2000H6000V941.8H351.8Z')
sub('M711.9 591.1L1020.6 677.2V725.5L772.8 639.4Z', 'M711.9 591.1L1030 680L1092 716L1130 776L1152 941.8H1122L1098 796L1066 752L1010 722L772.8 639.4Z')
(out / 'hero.svg').write_text(s, 'utf8')
