"""Build the public reader, or a self-contained preview with --portable."""
import base64
from html import escape
import os
from pathlib import Path
import re
import shutil
import struct
import sys

repo = os.getenv('GITHUB_REPOSITORY', 'IDK2-HC/from-data-to-decisions')
root = 'https://github.com/' + repo
portable = '--portable' in sys.argv
dest = Path('site')
if not portable:
    (dest / 'images').mkdir(parents=True, exist_ok=True)


def image(name, alt, cover=False):
    path = Path('images') / name
    data = path.read_bytes()
    # The supplied WebP images use VP8. Reserve their space before lazy loading.
    if data[12:16] == b'VP8 ':
        width, height = struct.unpack_from('<HH', data, 26)
        size = f' width="{width & 16383}" height="{height & 16383}"'
    else:
        size = ''
    if portable:
        src = 'data:image/webp;base64,' + base64.b64encode(data).decode()
    else:
        shutil.copyfile(path, dest / path)
        src = str(path)
    control = '' if cover else ' loading="lazy" role="button" tabindex="0" aria-haspopup="dialog"'
    return f'<img{control}{size} alt="{escape(alt)}" src="{src}">'


sources = []
refs = {}
for f in sorted(Path('chapters').glob('*.md')):
    heading, *lines = f.read_text(encoding='utf-8').strip().splitlines()
    title = heading.removeprefix('# ')
    number = int(f.stem)
    assert heading.startswith('# ') and lines[1] == f'<!-- p{number} -->', f
    sources.append((number, title, lines))
    if m := re.match(r'^(\d+)부 · (\d+) ', title):
        refs[f'{m[1]}부 {int(m[2])}장'] = number


def paragraph(text):
    def link(m):
        label = m[0]
        return f'<a class="cross" href="#p{refs[label]}">{label}</a>' if label in refs else label

    return re.sub(r'\d+부 \d+장', link, escape(text))


pages = []
articles = []
menu = []
for i, (num, title, lines) in enumerate(sources):
    body = []
    code = False
    for s in lines:
        if s == "```":
            body.append('</code></pre>' if code else '<pre><code>')
            code = not code
        elif code:
            body.append(escape(s) + '\n')
        elif not s:
            continue
        elif m := re.fullmatch(r'<!-- p(\d+) -->', s):
            n = int(m[1])
            pages.append(n)
            body.append(f'<small id="p{n}"><a href="#p{n}" aria-label="{n}쪽 링크">{n}</a></small>')
        elif m := re.fullmatch(r'!\[(.*?)\]\(\.\./images/([\w.-]+\.webp)\)', s):
            body.append(image(m[2], m[1]))
        elif m := re.fullmatch(r'\[(.*?)\]\((https?://\S+)\)', s):
            body.append(f'<a class="ref" href="{escape(m[2])}" target="_blank" rel="noopener">{escape(m[1])} ↗</a>')
        elif s.startswith('### '):
            body.append('<h3>' + escape(s[4:]) + '</h3>')
        elif s.startswith('## '):
            body.append('<h2>' + escape(s[3:]) + '</h2>')
        elif s.startswith('> '):
            body.append('<aside>' + paragraph(s[2:]) + '</aside>')
        else:
            assert not s.startswith(('![', '<!--', '```')), (num, s)
            kind = ' class="caption"' if re.match(r'^(그림|표|코드) \d+-\d+\.', s) else ''
            body.append(f'<p{kind}>' + paragraph(s) + '</p>')
    assert not code, f'Unclosed code block in {num}'

    # A page boundary inside a code example must not add numbers to copied text.
    content = re.sub(
        r'</code></pre><small id="p(\d+)"><a [^>]+>\d+</a></small><pre><code>',
        r'</code><small id="p\1" data-page="\1" aria-label="\1쪽"></small><code>',
        ''.join(body),
    )
    title = escape(title)
    kind = 'part' if re.match(r'^\d부 [^·]', title) else ''
    menu.append(f'<a class="{kind}" href="#p{num}"><span>{title}</span><b>{num}</b></a>')
    prev, prev_title, _ = sources[i - 1] if i else (None, '표지', None)
    nxt, next_title, _ = sources[i + 1] if i + 1 < len(sources) else (None, '표지', None)
    back = f'p{prev}' if prev else 'home'
    ahead = f'p{nxt}' if nxt else 'home'
    articles.append(
        f'<article hidden data-start="{num}"><h1>{title}</h1>{content}'
        f'<footer><a href="#{back}">← {escape(prev_title)}</a>'
        f'<a href="#{ahead}">{escape(next_title)} →</a></footer></article>'
    )

assert pages == list(range(6, 371)), 'Missing or duplicate PDF page'
reader = Path('reader')
doc = (reader / 'index.html').read_text(encoding='utf-8')
if portable:
    doc = re.sub(r'<!-- online -->.*?<!-- /online -->', '', doc, flags=re.S)
doc = (doc.replace('@style', (reader / 'style.css').read_text(encoding='utf-8'))
       .replace('@script', (reader / 'reader.js').read_text(encoding='utf-8'))
       .replace('@cover', image('cover.webp', '데이터는 어떻게 판단이 되는가 표지', True))
       .replace('@menu', ''.join(menu)).replace('@body', ''.join(articles))
       .replace('@pdf', root + '/releases/download/v1.0/from-data-to-decisions-v1.0.pdf')
       .replace('@repo', root))
output = Path('webbook.html') if portable else dest / 'index.html'
output.write_text(doc, encoding='utf-8')
print(f'{output}: {len(articles)} sections, {len(pages)} pages')
