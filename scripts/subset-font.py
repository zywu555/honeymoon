#!/usr/bin/env python3
"""Makes assets/fonts/Huninn-subset.woff2, the only font file the site ships.

The full Huninn font is about 4.7 MB. The subset keeps the characters the site is likely to show:
- Big5 symbols and level-1 (common) Traditional Chinese characters,
- Latin letters with accents (Czech, German, Hungarian place names), punctuation and full-width forms,
- every character written in src/ (so all fixed site text is always covered).
Itinerary text from Google Drive that uses a rarer character falls back to the phone's own font for that character.

Needs fonttools and brotli:  pip install fonttools brotli
Run from the repo root:        python3 scripts/subset-font.py
"""
import pathlib
import subprocess
import tempfile

root = pathlib.Path(__file__).resolve().parent.parent
source = root / 'assets/fonts/Huninn-Regular.ttf'
output = root / 'assets/fonts/Huninn-subset.woff2'

chars = set()
for high in range(0xA1, 0xC7):
    for low in list(range(0x40, 0x7F)) + list(range(0xA1, 0xFF)):
        try:
            chars.add(bytes([high, low]).decode('big5'))
        except UnicodeDecodeError:
            pass
for path in (root / 'src').iterdir():
    if path.suffix in {'.js', '.html', '.css', '.svg'}:
        chars.update(path.read_text(encoding='utf-8'))

with tempfile.NamedTemporaryFile('w', suffix='.txt', encoding='utf-8', delete=False) as handle:
    handle.write(''.join(sorted(c for c in chars if c.isprintable())))
    text_file = handle.name

subprocess.run([
    'pyftsubset', str(source),
    '--text-file=' + text_file,
    '--unicodes=U+0020-024F,U+02B0-02FF,U+2000-206F,U+20A0-20CF,U+2100-22FF,U+2460-27BF,U+3000-303F,U+30FB,U+FE30-FE4F,U+FF00-FFEF',
    '--layout-features=*',
    '--flavor=woff2',
    '--output-file=' + str(output),
], check=True)
print('Wrote', output.relative_to(root), output.stat().st_size, 'bytes')
