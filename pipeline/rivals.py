#!/usr/bin/env python3
"""Rivals tab (Google Sheet) -> pipeline/rivals.json.   python3 pipeline/rivals.py rivals.csv

Lincoln edits the Rivals tab: one row per account, up to five rivals, picked by name from a dropdown.
This turns names into handles. A name it can't match is skipped and reported, never guessed.
If the download isn't the Rivals tab (Google returns the first tab when a name is wrong), the last good file is kept."""
import csv, json, os, re, sys

here = os.path.dirname(os.path.abspath(__file__))
rows = list(csv.reader(open(sys.argv[1], encoding='utf-8')))
if not rows or [c.strip() for c in rows[0][:4]] != ['Account', 'Handle', 'Group', 'Rival 1'] or len(rows) < 20:
    print('::warning::Rivals tab unreadable or its headers changed. Keeping the last rivals.'); sys.exit(0)

listing = re.findall(r'\[\s*("(?:[^"\\]|\\.)*")\s*,\s*("(?:[^"\\]|\\.)*")', open(os.path.join(here, 'directory.js'), encoding='utf-8').read())
pairs = [(json.loads(h).lower(), json.loads(n)) for h, n in listing]
norm = lambda s: re.sub(r'\s+', ' ', s.replace('’', "'")).strip().lower()
handles, names = {h for h, _ in pairs}, {}
for h, n in pairs: names.setdefault(norm(n), []).append(h)

def find(cell):
    c = norm(cell).lstrip('@')
    if c in handles: return c
    hit = names.get(norm(cell), [])
    return hit[0] if len(hit) == 1 else None

out, bad = {}, []
for r in rows[1:]:
    me = norm(r[1]).lstrip('@') if len(r) > 1 else ''
    if not me: continue
    if me not in handles: bad.append(f'{r[0]} (@{me} is not in Master)'); continue
    picks = []
    for cell in r[3:8]:
        if not cell.strip(): continue
        h = find(cell)
        if not h: bad.append(f'{r[0]}: "{cell.strip()}"')
        elif h != me and h not in picks: picks.append(h)
    if picks: out[me] = picks
json.dump(out, open(os.path.join(here, 'rivals.json'), 'w', encoding='utf-8'), indent=0, sort_keys=True)
print(f'rivals: {len(out)} accounts')
if bad: print('::warning::Rivals tab, not matched to one account in Master: ' + '; '.join(bad[:20]))
