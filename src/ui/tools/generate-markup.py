# Generates src/ui/*/markup.tsx from legacy/index.html static markup (verbatim text and whitespace).
# Run: python3 src/ui/tools/generate-markup.py
import re, json
from html.parser import HTMLParser
import pathlib
ROOT=pathlib.Path(__file__).resolve().parents[3]
h=open(ROOT/'legacy/index.html').read()
b=h[h.index('<body>')+6:h.index('<script id="exdata"')]
b=re.sub(r'<style>.*?</style>\n?','',b,flags=re.S)
lines=b.split('\n')
def seg(start_pat, end_pat):
    s=next(i for i,l in enumerate(lines) if start_pat in l)
    e=next(i for i,l in enumerate(lines) if i>=s and end_pat in l)
    return '\n'.join(lines[s:e+1])
VOID={'input','br','img','meta','link','hr'}
ATTR={'class':'className','for':'htmlFor','tabindex':'tabIndex','inputmode':'inputMode','autocomplete':'autoComplete','viewbox':'viewBox','readonly':'readOnly','maxlength':'maxLength'}
STYLE_LITERALS=[('#9a9ca3','var(--header-label)'),('#0008','var(--scrim-confirm)')]
TABLE={'table','thead','tbody','tr'}
class P(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True); s.out=[]; s.stack=[]; s.unit=False; s.ids=[]
    def attrs(s,tag,attrs):
        parts=[]; ident=dict(attrs).get('id'); key=ident
        cls=dict(attrs).get('class') or ''
        hit=[c for c in cls.split() if c in ('sub','body','lg')]
        if not ident and s.ids and hit:
            key=s.ids[-1]+' .'+hit[0]
        for k,v in attrs:
            if k=='style' and ident:
                for a,bb in STYLE_LITERALS: v=v.replace(a,bb)
                parts.append(f'style={{sxm(p, {json.dumps(ident)}, {json.dumps(v)})}}'); continue
            if k=='style':
                for a,bb in STYLE_LITERALS: v=v.replace(a,bb)
                parts.append(f'style={{sx({json.dumps(v)})}}'); continue
            name=ATTR.get(k,k)
            if v is None: parts.append(f'{name}'); continue
            if k=='value' and tag in('input','textarea'): name='defaultValue'
            parts.append(f'{name}={json.dumps(v)}')
        if key: parts.append(f'{{...attrs(p, {json.dumps(key)})}}')
        return (' '+' '.join(parts)) if parts else '', key
    def handle_starttag(s,tag,attrs):
        a,ident=s.attrs(tag,attrs)
        if tag=='span' and dict(attrs).get('class')=='u': s.unit=True
        if tag in VOID:
            s.out.append(f'<{tag}{a} />'); return
        if ident=='daylog':
            s.out.append("{daylogAt(p, 'end')}"); s.stack.append((tag,'__skip')); s.skip=True; return
        s.out.append(f'<{tag}{a}>')
        if ident: s.out.append(f'{{kids(p, {json.dumps(ident)}, <>')
        s.stack.append((tag,ident))
        if ident and ' ' not in ident: s.ids.append(ident)
    def handle_endtag(s,tag):
        if tag in VOID: return
        t,ident=s.stack.pop(); assert t==tag,(t,tag)
        if ident=='__skip': s.skip=False; return
        if ident and ' ' not in ident and s.ids and s.ids[-1]==ident: s.ids.pop()
        if ident: s.out.append('</>)}')
        if ident=='tab-more': s.out.append('{kids(p, "tab-more:end", null)}')
        s.out.append(f'</{tag}>')
        if ident=='pastbar': s.out.append("{daylogAt(p, 'pastbar')}")
    def handle_data(s,data):
        if not data or getattr(s,'skip',False): return
        if s.unit:
            s.out.append('{unitLabel()}'); s.unit=False; return
        if s.stack and s.stack[-1][0] in TABLE and not data.strip(): return
        s.out.append('{'+json.dumps(data, ensure_ascii=False)+'}')
def conv(html):
    p=P(); p.feed(html); p.close(); assert not p.stack
    return ''.join(p.out).replace('<>{','<>{').replace('<></>','<></>')
SEGS={
 'log':[('HeaderMarkup',seg('<header id="hdr"','</div></header>')),('LogMarkup',seg('<section id="tab-log"','</section>'))],
 'progress':[('ProgressMarkup',seg('<section id="tab-prog"','</section>'))],
 'body':[('BodyMarkup',seg('<section id="tab-body"','</section>'))],
 'rank':[('RankMarkup',seg('<section id="tab-rank"','</section>'))],
 'settings':[('SettingsMarkup',seg('<section id="tab-more"','</section>'))],
 'app':[('RestBarMarkup',seg('<div id="restbar"','<div id="restbar"')),('SheetMarkup',seg('<div id="sheet"','<div id="sheet"')),('TabBarMarkup',seg('<nav class="tabs"','<nav class="tabs"')),('ToastMarkup',seg('<div class="toast"','<div class="toast"')),('ConfirmMarkup',seg('<div id="confirm"','<div id="confirm"'))],
}
for folder,items in SEGS.items():
    src=['// Generated from legacy/index.html static markup (verbatim text and whitespace). Do not edit by hand:',
         '// dynamic parts are injected through `p(id)` (props, hidden, handlers, children).',
         "import { attrs, daylogAt, kids, sx, sxm, unitLabel, type SlotProps } from '../app/markup';",'']
    for name,html in items:
        src.append(f'export function {name}({{ p }}: {{ p: SlotProps }}) {{\n  return {conv(html)};\n}}\n')
    open(ROOT/f'src/ui/{folder}/{"markup" if folder!="app" else "frameMarkup"}.tsx','w').write('\n'.join(src))
print('done')
