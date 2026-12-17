"""共有ページ用の書体を作る。画面で使う文字だけを抜き出し、太さごとに1ファイルへまとめる。"""
import pathlib, re, subprocess, sys, tempfile
from fontTools import merge, subset
from fontTools.ttLib import TTFont
root = pathlib.Path(__file__).resolve().parent.parent
out = root / 'src/share/fonts'
out.mkdir(parents=True, exist_ok=True)
# ソースに現れる文字すべて＋半角英数記号（数字や日付は実行時に組み立てるため）
text = ''.join(p.read_text('utf8') for p in (root / 'src').rglob('*') if p.suffix in ('.ts', '.tsx') and 'art' not in p.parts)
need = {ord(c) for c in text if ord(c) >= 0x20} | set(range(0x20, 0x7F)) | {ord(c) for c in '日月火水木金土年月〜・、。「」（）＋−'}
css = []
for weight in (400, 700, 800):
    files = sorted((root / 'node_modules/@fontsource/line-seed-jp/files').glob(f'line-seed-jp-*-{weight}-normal.woff2'))
    parts, seen = [], set()
    tmp = pathlib.Path(tempfile.mkdtemp())
    for f in files:
        font = TTFont(f)
        take = (set(font.getBestCmap()) & need) - seen
        if not take:
            continue
        seen |= take
        opt = subset.Options(layout_features=[], name_IDs=['*'], notdef_outline=True, hinting=False)
        opt.drop_tables += ['BASE', 'GPOS', 'GSUB', 'vhea', 'vmtx', 'gasp']
        s = subset.Subsetter(opt); s.populate(unicodes=take); s.subset(font)
        font.flavor = None
        p = tmp / f'{len(parts)}.ttf'; font.save(p); parts.append(str(p))
    m = merge.Merger(); font = m.merge(parts)
    font.flavor = 'woff2'
    dest = out / f'line-seed-jp-{weight}.woff2'; font.save(dest)
    missing = sorted(chr(c) for c in need - seen)
    print(weight, len(parts), 'parts', len(seen), 'chars', dest.stat().st_size // 1024, 'KB', '収録なし:', ''.join(missing)[:40])
    css.append(f"@font-face {{ font-family: 'LINE Seed JP'; font-weight: {weight}; font-style: normal; font-display: swap; src: url('./line-seed-jp-{weight}.woff2') format('woff2'); }}")
(out / 'fonts.css').write_text('\n'.join(css) + '\n', 'utf8')
