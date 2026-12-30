#!/usr/bin/env python3
"""Builds the Brand Heat site.  python3 build2.py leaderboard.json logo_line.txt v2.html app.js index.html
The score lives in model.js. This file only assembles the page and saves the monthly history snapshot."""
import json, sys

json_path, logo_path, tpl_path, app_path, out_path = sys.argv[1:6]
lb = json.load(open(json_path, encoding='utf-8'))
logo_line = open(logo_path, encoding='utf-8').read().strip()
tpl = open(tpl_path, encoding='utf-8').read()
app = open(app_path, encoding='utf-8').read()

KEEP = ['er','handle','name','type','category','followers','avgLikes','avgComments','avgReelViews','perMonth','own','posts','typLikes','typComments','hidden','fmt','top','tracked','reels','reelsPlays','scannedAt','seen','capped','cover']
# Posts a month. Scans before Jan 2027 divided by the days between the first and last post, so a short burst read as a huge rate
# (6 posts in 4 days = 46 a month). Work it out again from the posts we have. Accounts that hit the 200-post cap keep the old
# figure: with that many posts, first-to-last is the right number of days.
for b in lb['buckets']:
    for r in b['rows']:
        if r.get('posts') and not r.get('cover') and not r.get('tracked') and (r.get('seen') or 0) < 190:
            r['perMonth'] = round(r['posts'] / lb['days'] * 30, 1)
LB = {'generatedAt': lb['generatedAt'], 'days': lb['days'], 'scanned': lb['scanned'], 'ok': lb['ok'], **({'views': lb['views']} if lb.get('views') else {}),
      'buckets': [{'discipline': b['discipline'], 'type': b['benchmarkType'], 'rows': [{k: r.get(k) for k in KEEP if r.get(k) is not None} for r in b['rows']]} for b in lb['buckets']]}

# ── report-card extras: cached media + last month's snapshot ──────
import os
here = os.path.dirname(os.path.abspath(__file__))
deploy = os.environ.get('NW_DEPLOY', os.path.join(here, '..'))   # repo root
def listing(sub):
    d = os.path.join(deploy, sub)
    return {os.path.splitext(f)[0]: f for f in sorted(os.listdir(d)) if f.lower().endswith(('.png', '.jpg', '.jpeg', '.webp', '.svg'))} if os.path.isdir(d) else {}
MEDIA = {'logos': listing('brand-logos'), 'thumbs': listing('card-thumbs')}
hist = os.path.join(here, 'history'); os.makedirs(hist, exist_ok=True)
month = LB['generatedAt'][:7]
json.dump(LB, open(os.path.join(hist, month + '.json'), 'w', encoding='utf-8'), separators=(',', ':'))
older = sorted(f[:7] for f in os.listdir(hist) if f[:2] == '20' and f.endswith('.json') and f[:7] < month)
PREV = json.load(open(os.path.join(hist, older[-1] + '.json'), encoding='utf-8')) if older else None
if PREV:   # same fix for last month, so the two months are measured the same way
    for b in PREV['buckets']:
        for r in b['rows']:
            if r.get('posts') and not r.get('cover') and not r.get('tracked') and (r.get('seen') or 0) < 190 and not (r['posts'] >= 100 and r.get('perMonth', 0) * PREV['days'] / 30 > r['posts'] * 1.15):
                r['perMonth'] = round(r['posts'] / PREV['days'] * 30, 1)
try: SHARES = json.load(open(os.path.join(here, 'shares.json'), encoding='utf-8'))   # share counts for Reels, see shares.js
except FileNotFoundError: SHARES = {'accounts': {}}
# Snapshot of the share rates too, so next month has something to compare with.
if SHARES['accounts']: json.dump({h: a['r'] for h, a in SHARES['accounts'].items() if 'r' in a}, open(os.path.join(hist, 'shares-' + SHARES['generatedAt'][:7] + '.json'), 'w'), separators=(',', ':'))
RIVALS = json.load(open(os.path.join(here, 'rivals.json'), encoding='utf-8'))   # from the Rivals tab, see rivals.py
model = open(os.path.join(here, 'model.js'), encoding='utf-8').read()
cards = open(os.path.join(here, 'cards.js'), encoding='utf-8').read()
insights = open(os.path.join(here, 'insights.js'), encoding='utf-8').read()   # before app.js: it needs these at first render
report = open(os.path.join(here, 'report.js'), encoding='utf-8').read()
# Page weight. The history file above keeps everything; the page only gets what it reads.
#   - top-post thumbnail links (`th`) are only for cache_card_media.py and expire within days
#   - last month is only used to work out last month's ranks (Climber card)
PREV_KEEP = ['reelsPlays','cover','er','handle','name','type','category','followers','avgLikes','avgComments','avgReelViews','perMonth','own','typLikes','typComments','hidden','tracked']
def slim_top(r):
    return {**r, 'top': [{k: v for k, v in t.items() if k != 'th'} for t in r['top']]} if r.get('top') else r
PAGE_LB = {**LB, 'buckets': [{**b, 'rows': [slim_top(r) for r in b['rows']]} for b in LB['buckets']]}
PAGE_PREV = {**PREV, 'buckets': [{**b, 'rows': [{k: r[k] for k in PREV_KEEP if r.get(k) is not None} for r in b['rows']]} for b in PREV['buckets']]} if PREV else None
print('media:', len(MEDIA['logos']), 'logos,', len(MEDIA['thumbs']), 'thumbs · history:', month, '· previous:', older[-1] if older else 'none')

# ── assemble ────────────────────────────────────────────────────
out = (tpl.replace('/*__LB__*/', 'const LB = ' + json.dumps(PAGE_LB, separators=(',', ':')) + ';\nconst PREV_LB = ' + json.dumps(PAGE_PREV, separators=(',', ':')) + ';\nconst RIVALS = ' + json.dumps(RIVALS, separators=(',', ':')) + ';\nconst SHARES = ' + json.dumps(SHARES['accounts'], separators=(',', ':')) + ';\nconst MEDIA = ' + json.dumps(MEDIA, separators=(',', ':')) + ';')
          .replace('/*__MODEL__*/', model)
          .replace('/*__LOGO__*/', logo_line)
          .replace('/*__APP__*/', insights + '\n' + app + '\n' + cards + '\n' + report))
open(out_path, 'w', encoding='utf-8').write(out)
print('wrote', out_path, len(out))
