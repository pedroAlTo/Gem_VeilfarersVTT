"""The 147 Power cards for the Character Creator and the table, read from the Corebook's Chapter 19.

  python3 scripts/build-powers.py            (writes src/creator/data/powers.json)
  python3 scripts/build-powers.py --check    (only compares)

Canon 12.7: the cards are regenerated from the book instead of being kept by hand, so a new edition
of the Corebook brings every changed Power with it.
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORE = os.path.join(ROOT, 'System', 'VeilFarers_Corebook_12_7_FULL_SOURCE.md')
OUT = os.path.join(ROOT, 'src', 'creator', 'data', 'powers.json')
DOMAINS = {'TECH': 'Tech', 'SYNTHESIS': 'Synthesis', 'SOCIAL': 'Social', 'NEURAL': 'Neural', 'KINETIC': 'Kinetic', 'VOID': 'Void', 'LUX': 'Lux'}
HEAD = re.compile(r'^\*\*(?P<n>[^*]+)\*\* \*(?P<meta>[^*]+)\*\s*$')

def plain(text):
    text = re.sub(r'\*\*([^*]+)\*\*', r'\1', text)
    text = re.sub(r'(?<![\w*])\*([^*\n]+)\*(?![\w*])', r'\1', text)
    return text.strip()

def parse(path):
    lines = open(path, encoding='utf-8').read().replace('\r', '').split('\n')
    start = next(i for i, l in enumerate(lines) if l.strip() == '## TECH DOMAIN')
    powers, domain, level, tier, card = [], None, None, None, None
    def close():
        if card:
            card['txt'] = plain('\n'.join(card.pop('body')).strip())
            card['txt'] = re.sub(r'\n{3,}', '\n\n', card['txt'])
            # A paragraph cut in two by a page break in the source: joined again.
            card['txt'] = re.sub(r'(?<=[^.!?:)\n])\n\n(?=[a-z])', ' ', card['txt'])
            powers.append(card)
    for line in lines[start:]:
        m = re.match(r'^## ([A-Z]+) DOMAIN\s*$', line)
        if m:
            close(); card = None; domain = DOMAINS[m.group(1)]; continue
        if line.startswith('## ') or line.startswith('# '):
            close(); card = None
            if len(powers) >= 147: break
            domain = None; continue
        m = re.match(r'^### LEVEL (\d+): (TIER \d|MYTHIC)', line)
        if m:
            close(); card = None; level = int(m.group(1)); tier = m.group(2).title(); continue
        if line.startswith('#'):
            close(); card = None; continue
        m = HEAD.match(line)
        if m and domain:
            close()
            meta = [x.strip() for x in m.group('meta').split('·')]
            t, cost, dc, rc = (meta + ['', '', '', ''])[:4]
            card = {'d': domain, 'l': level, 'n': m.group('n').strip(), 't': t, 'tier': tier, 'cost': '—' if cost in ('-', '') else cost,
                    'dc': '—' if dc in ('-', '') else dc, 'rc': rc.replace('RC', '').strip(), 'body': []}
            continue
        if card is not None: card['body'].append(line)
    close()
    return powers

if __name__ == '__main__':
    path = sys.argv[sys.argv.index('--book') + 1] if '--book' in sys.argv else CORE
    powers = parse(path)
    assert len(powers) == 147, f'{len(powers)} Powers read (expected 147)'
    order = ['d', 'l', 'n', 't', 'txt', 'tier', 'cost', 'dc', 'rc']
    powers = [{k: p[k] for k in order} for p in powers]
    old = {p['n']: p for p in json.load(open(OUT, encoding='utf-8'))}
    changed = [p['n'] for p in powers if old.get(p['n']) != p]
    print(f'{len(powers)} Powers; {len(changed)} differ from {os.path.relpath(OUT, ROOT)}')
    for name in changed: print('  ·', name, '' if name in old else '(new)')
    for name in sorted(set(old) - {p['n'] for p in powers}): print('  ✕ removed:', name)
    if '--check' not in sys.argv:
        with open(OUT, 'w', encoding='utf-8') as f: json.dump(powers, f, ensure_ascii=False, separators=(',', ':'))
