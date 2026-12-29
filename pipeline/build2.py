#!/usr/bin/env python3
"""Brand Heat Leaderboard v2.  python3 build2.py base-live.html leaderboard.json logo_line.txt v2.html app.js index.html
Scoring model comes from the live site's code with three evidence-based changes (see MODEL NOTES in the page's method panel):
  1. Reach uses measured Reel views / followers (neutral if no Reels), not a follower-count guess.
  2. Expected engagement for a given size is fitted from the data (log-log), per account type, not generic tier ranges.
  3. Accounts under 5K followers or with <5 own posts in the window are not ranked."""
import json, sys

live_path, json_path, logo_path, tpl_path, app_path, out_path = sys.argv[1:7]
html = open(live_path, encoding='utf-8').read()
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

# ── model block from the live page ──────────────────────────────
s0 = html.index('<script>\n// ── DATA'); s1 = html.index('</script>', s0)
script = html[s0 + len('<script>'):s1]
model = script[script.index('// ── SCORING ENGINE'):script.index('// ── STATE')]
d0 = model.index('// Main Gap: plain-English diagnosis of the weakest metric\nfunction getMainGap(raw, med, heat, conf)')
d1 = model.index('function confidence(brands)')
model = model[:d0] + model[d1:]

def rep(old, new):
    global model
    assert old in model, 'model missing: ' + old[:80]
    model = model.replace(old, new, 1)

rep("const MICRO_THRESHOLD = 5000; // Brands below this are excluded from scoring",
    "const MICRO_THRESHOLD = 5000; // below this: tracked, not ranked\nconst MIN_POSTS = 5;           // fewer own posts in the window: tracked, not ranked")
rep("const rankable = brands.filter(b => (b.followers || 0) >= MICRO_THRESHOLD);\n  const micro    = brands.filter(b => (b.followers || 0) > 0 && (b.followers || 0) < MICRO_THRESHOLD);",
    "const okAcc    = b => !b.tracked && (b.followers || 0) >= MICRO_THRESHOLD && (b.own || 0) >= MIN_POSTS;\n  const rankable = brands.filter(okAcc);\n  const micro    = brands.filter(b => !okAcc(b) && (b.followers || 0) > 0);")
# 4. few posts = less certainty: Heat is nudged towards 50 by own/(own+4). EARLY_POSTS flags the "Early read" tag.
rep("    const h        = calcHeat(raw, med, iq, activity);",
    "    const h        = calcHeat(raw, med, iq, activity);\n    h.heatRaw = h.heatScore; { const n = b.own || 0; h.heatScore = Math.round(50 + (h.heatScore - 50) * n / (n + SHRINK_K)); }")
rep("const MIN_POSTS = 5;", "const MIN_POSTS = 5;\nconst SHRINK_K = 4;            // few posts: Heat is nudged towards 50 by own / (own + SHRINK_K)\nconst EARLY_POSTS = 12;        // under this, rows carry an Early read tag")
# 5. size-adjust Reach and Interaction quality the way Engagement already is: judge each against accounts of similar size.
rep("function calcRaw(b) {",
    r"""// What is typical at this size. Accounts closer in size count for more, the general size trend is taken out first, and only the
// middle half is averaged. It replaced "the middle one of the 21 nearest accounts" (29 Dec 2026), which could jump 20% when a few accounts
// joined or left. With 5% of accounts removed at random, 95% of these figures now move under 7%.
const NORM_SLOPE = new Map();
function normSlope(pts) {
  if (NORM_SLOPE.has(pts)) return NORM_SLOPE.get(pts);
  const n = pts.length, L = pts.map(p => Math.log(p[1])), mx = pts.reduce((s, p) => s + p[0], 0) / n, my = L.reduce((s, v) => s + v, 0) / n;
  let a = 0, b = 0; pts.forEach((p, i) => { a += (p[0] - mx) * (L[i] - my); b += (p[0] - mx) ** 2; });
  const m = b ? a / b : 0; NORM_SLOPE.set(pts, m); return m;
}
function sizeNorm(pts, b) {
  const x = Math.log(b.followers), m = normSlope(pts), P = pts.filter(p => p[2] !== b.handle);
  const gaps = P.map(p => Math.abs(p[0] - x)).sort((p, q) => p - q), width = Math.max(0.6, gaps[Math.min(21, gaps.length - 1)] / 1.5);
  const L = P.map(p => [Math.log(p[1]) + m * (x - p[0]), Math.exp(-0.5 * ((p[0] - x) / width) ** 2)]).sort((p, q) => p[0] - q[0]);
  const T = L.reduce((s, p) => s + p[1], 0);
  let c = 0, sum = 0, w = 0;
  L.forEach(([v, q]) => { const lo = Math.max(c, T * 0.25), hi = Math.min(c + q, T * 0.75); if (hi > lo) { sum += v * (hi - lo); w += hi - lo; } c += q; });
  return Math.exp(sum / w);
}
""" + "let M_PTS = {}, M_CACHE = {};\nconst M_KEYS = ['engDepthRate', 'commentRate', 'viewConvRate', 'reachRate'];\nfunction rawMetrics(b) {\n  const f = b.followers || 1, L = b.avgLikes || 0, C = b.avgComments || 0, V = b.avgReelViews || 0;\n  return { engDepthRate: (L + C) / f * 100, commentRate: Math.min(C, 0.15 * L) / f * 100, viewConvRate: V > 0 ? (L + C) / V * 100 : null, reachRate: V > 0 ? V / f * 100 : null };\n}\nfunction expectedM(k, b) {\n  const t = b.btype || 'brand', pts = M_PTS[t] && M_PTS[t][k];\n  if (!pts || pts.length < 12) return null;\n  const ck = k + t + b.followers + (b.handle || ''); if (M_CACHE[ck]) return M_CACHE[ck];\n  return M_CACHE[ck] = sizeNorm(pts, b);\n}\n\nfunction calcRaw(b) {")
rep("  return {\n    engDepthRate, commentRate, tierAdjEngRate, commentDepthRatio, tierAdjCDR,",
    "  const rm = rawMetrics(b), sz = k => { if (rm[k] == null) return null; const e = expectedM(k, b); return e ? rm[k] / e : 1; };\n  const engSz = sz('engDepthRate'), cmtSz = sz('commentRate'), vcSz = sz('viewConvRate'), reachSz = sz('reachRate');\n  return {\n    engSz, cmtSz, vcSz, reachSz,\n    engDepthRate, commentRate, tierAdjEngRate, commentDepthRatio, tierAdjCDR,")
rep("    posts30d:        median(brands.map(b => b.posts30d || 0)),",
    "    engSz: median(r.map(x => x.engSz)),\n    cmtSz: median(r.map(x => x.cmtSz)),\n    vcSz: (() => { const v = r.filter(x => x.vcSz != null).map(x => x.vcSz); return v.length >= 3 ? median(v) : null; })(),\n    reachSz: (() => { const v = r.filter(x => x.reachSz != null).map(x => x.reachSz); return v.length >= 3 ? median(v) : null; })(),\n    posts30d:        median(brands.map(b => b.posts30d || 0)),")
rep("const commentIdx  = idx(raw.commentRate,  med.commentRate);", "const commentIdx  = idx(raw.cmtSz, med.cmtSz);")
rep("const engDepthIdx = idx(raw.engDepthRate, med.engDepthRate);", "const engDepthIdx = idx(raw.engSz, med.engSz);")
rep("if (raw.hasReels && med.viewConvRate) {", "if (raw.hasReels && med.vcSz) {")
rep("const viewConvIdx = idx(raw.viewConvRate, med.viewConvRate);", "const viewConvIdx = idx(raw.vcSz, med.vcSz);")
rep("  }).sort((a, b) => b.heatScore - a.heatScore);", "  }).sort((a, b) => b.heatScore - a.heatScore || b.engDepthRate - a.engDepthRate);\n  ranked.forEach((b, i) => { b.rank = i + 1; b.pn = ranked.length; });")
rep("    ...b, isMicro: true, heatScore: null, med, conf,",
    "    ...b, isMicro: true, heatScore: null, med, conf,\n    microReason: b.tracked ? b.tracked : (b.followers || 0) < MICRO_THRESHOLD ? 'Under 5K followers' : `Only ${b.own} post${b.own === 1 ? '' : 's'} in ${LB.days} days`,")
# 1. measured reach
rep("const reachRate         = Math.max(8, 28 - Math.max(0, (Math.log10(f) - 4.5) * 8));",
    "const reachRate         = hasReels ? (b.avgReelViews / f) * 100 : null;   // measured, not a size guess")
rep("reachRate:       median(r.map(x => x.reachRate)),",
    "reachRate:       (() => { const v = r.filter(x => x.reachRate != null).map(x => x.reachRate); return v.length >= 3 ? median(v) : null; })(),")
rep("const ri = idx(raw.reachRate,       med.reachRate);",
    "const ri = (raw.reachRate != null && med.reachRate) ? idx(raw.reachRate, med.reachRate) : 1.0;")
rep("const ri = (raw.reachRate != null && med.reachRate) ? idx(raw.reachRate, med.reachRate) : 1.0;", "const ri = (raw.reachSz != null && med.reachSz) ? idx(raw.reachSz, med.reachSz) : 1.0;")
# giveaway guard: comment-to-like above 15% (contests, giveaways) counts as 15% in the score
rep("const commentRate       = (b.avgComments / f) * 100;", "const commentRate       = (Math.min(b.avgComments, 0.15 * b.avgLikes) / f) * 100;")
rep("const tierAdjCDR        = commentDepthRatio / getExpectedCDR(f);", "const tierAdjCDR        = Math.min(commentDepthRatio, 0.15) / getExpectedCDR(f);")
# 2. expected engagement fitted from data
rep("function calcRaw(b) {",
    "let ER_FIT = {};\nlet ER_PTS = {}, ER_CACHE = {};\nfunction expectedER(b) {\n  const t = b.btype || 'brand', pts = ER_PTS[t];\n  if (!pts) return getFollowerTier(b.followers).mid;\n  const ck = t + b.followers + (b.handle || ''); if (ER_CACHE[ck]) return ER_CACHE[ck];\n  return ER_CACHE[ck] = sizeNorm(pts, b);\n}\n\nfunction calcRaw(b) {")
rep("const tierAdjEngRate    = engDepthRate / t.mid;", "const tierAdjEngRate    = engDepthRate / expectedER(b);")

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
older = sorted(f[:7] for f in os.listdir(hist) if f.endswith('.json') and f[:7] < month)
PREV = json.load(open(os.path.join(hist, older[-1] + '.json'), encoding='utf-8')) if older else None
if PREV:   # same fix for last month, so the two months are measured the same way
    for b in PREV['buckets']:
        for r in b['rows']:
            if r.get('posts') and not r.get('cover') and not r.get('tracked') and (r.get('seen') or 0) < 190 and not (r['posts'] >= 100 and r.get('perMonth', 0) * PREV['days'] / 30 > r['posts'] * 1.15):
                r['perMonth'] = round(r['posts'] / PREV['days'] * 30, 1)
RIVALS = json.load(open(os.path.join(here, 'rivals.json'), encoding='utf-8'))   # from the Rivals tab, see rivals.py
cards = open(os.path.join(here, 'cards.js'), encoding='utf-8').read()
insights = open(os.path.join(here, 'insights.js'), encoding='utf-8').read()   # before app.js: it needs these at first render
report = open(os.path.join(here, 'report.js'), encoding='utf-8').read()
# Page weight. The history file above keeps everything; the page only gets what it reads.
#   - top-post thumbnail links (`th`) are only for cache_card_media.py and expire within days
#   - last month is only used to work out last month's ranks (Climber card)
PREV_KEEP = ['er','handle','name','type','category','followers','avgLikes','avgComments','avgReelViews','perMonth','own','typLikes','typComments','hidden','tracked']
def slim_top(r):
    return {**r, 'top': [{k: v for k, v in t.items() if k != 'th'} for t in r['top']]} if r.get('top') else r
PAGE_LB = {**LB, 'buckets': [{**b, 'rows': [slim_top(r) for r in b['rows']]} for b in LB['buckets']]}
PAGE_PREV = {**PREV, 'buckets': [{**b, 'rows': [{k: r[k] for k in PREV_KEEP if r.get(k) is not None} for r in b['rows']]} for b in PREV['buckets']]} if PREV else None
print('media:', len(MEDIA['logos']), 'logos,', len(MEDIA['thumbs']), 'thumbs · history:', month, '· previous:', older[-1] if older else 'none')

# ── assemble ────────────────────────────────────────────────────
out = (tpl.replace('/*__LB__*/', 'const LB = ' + json.dumps(PAGE_LB, separators=(',', ':')) + ';\nconst PREV_LB = ' + json.dumps(PAGE_PREV, separators=(',', ':')) + ';\nconst RIVALS = ' + json.dumps(RIVALS, separators=(',', ':')) + ';\nconst MEDIA = ' + json.dumps(MEDIA, separators=(',', ':')) + ';')
          .replace('/*__MODEL__*/', model)
          .replace('/*__LOGO__*/', logo_line)
          .replace('/*__APP__*/', insights + '\n' + app + '\n' + cards + '\n' + report))
open(out_path, 'w', encoding='utf-8').write(out)
print('wrote', out_path, len(out))
