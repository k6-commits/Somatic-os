"""Cuts the two typefaces of からだのあかり down to the letters that the app uses (app/akari/fonts/*.woff2).

Run it after adding words with new letters; tests/unit/akari-offline.test.mjs says when that is needed.
Afterwards run  node scripts/akari-offline.mjs  as well.

    npm pack @fontsource/shippori-mincho-b1@5.3.1 @fontsource/zen-kaku-gothic-new@5.3.2   # and unpack them
    pip install fonttools brotli
    python scripts/akari-fonts.py <folder that holds the *-japanese-*-normal.woff2 files>

Both typefaces are under the SIL Open Font License (app/akari/fonts/OFL.txt).
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from fontTools import subset

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / 'app' / 'akari'
LETTERS = ROOT / 'scripts' / 'akari-letters.txt'
FACES = {
    'mincho-700': 'shippori-mincho-b1-japanese-700-normal.woff2',
    'mincho-800': 'shippori-mincho-b1-japanese-800-normal.woff2',
    'gothic-500': 'zen-kaku-gothic-new-japanese-500-normal.woff2',
    'gothic-700': 'zen-kaku-gothic-new-japanese-700-normal.woff2',
}


def wanted():
    """Every letter in the app's own files, all kana, and the signs that people expect."""
    text = {chr(c) for c in range(0x20, 0x7F)}
    text |= {chr(c) for c in range(0x3041, 0x3095)} | {chr(c) for c in range(0x30A1, 0x30FB)}
    text |= set('、。・ー「」『』（）！？…：々〆＋−–')
    for path in sorted(APP.rglob('*')):
        if path.suffix in {'.js', '.html', '.webmanifest'} and 'vendor' not in path.parts:
            text |= set(path.read_text(encoding='utf-8'))
    # The wide space of Japanese text counts as a letter here, although Python calls it unprintable.
    return ''.join(sorted(c for c in text if c.isprintable() or c == '\u3000'))


def cut(job):
    name, source, text = job
    options = subset.Options()
    options.layout_features = ['kern', 'liga', 'locl', 'ccmp']
    options.notdef_outline = True
    options.name_IDs = ['*']
    options.hinting = False
    font = subset.load_font(str(source), options)
    subsetter = subset.Subsetter(options)
    subsetter.populate(text=text)
    subsetter.subset(font)
    font.flavor = 'woff2'
    out = APP / 'fonts' / f'{name}.woff2'
    font.save(out)
    return name, out.stat().st_size, {chr(c) for c in font.getBestCmap()}


if __name__ == '__main__':
    originals = Path(sys.argv[1])
    text = wanted()
    everywhere = set(text)
    with ProcessPoolExecutor(4) as pool:
        for name, size, have in pool.map(cut, [(name, originals / file, text) for name, file in FACES.items()]):
            print(f'{name}: {size // 1024} KB, {len(have)} letters')
            everywhere &= have
    LETTERS.write_text(''.join(sorted(everywhere)) + '\n', encoding='utf-8')
    print('not in all four:', ''.join(c for c in text if c not in everywhere) or 'none')
