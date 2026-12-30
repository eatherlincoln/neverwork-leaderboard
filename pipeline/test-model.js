// Stops the build if the score breaks its own rules.  node pipeline/test-model.js
// Runs the real model.js and the real grouping code from app.js on the current data.
const fs = require('fs'), path = require('path'), rd = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const app = rd('app.js'), cut = app.slice(0, app.indexOf('const GEN = new Date')), raw = JSON.parse(rd('leaderboard.json'));
const LB = { ...raw, buckets: raw.buckets.map(b => ({ ...b, type: b.benchmarkType || b.type })) };
const T = new Function('LB', 'document', 'window', rd('model.js') + '\n' + cut + '\nreturn { ALLRANKED, heatFrom, partScore, PARTS };')(LB, {}, {});
const all = Object.values(T.ALLRANKED).flat().filter(b => !b.isMicro), bad = [], ok = (c, m) => { if (!c) bad.push(m); };
all.forEach(b => {
  T.PARTS.forEach(p => { if (b.x[p.k] == null) return;
    [1.01, 1.2, 3].forEach(f => ok(T.heatFrom({ ...b.x, [p.k]: b.x[p.k] * f }, b.own).heatExact >= b.heatExact - 1e-9, `${b.handle}: ${f}x ${p.k} lowers Heat`)); });
  ok(b.heatScore >= 0 && b.heatScore <= 100, `${b.handle}: Heat ${b.heatScore} is outside 0-100`);
  ok(Math.abs(Object.values(b.weights).reduce((s, w) => s + w, 0) - 1) < 1e-9, `${b.handle}: weights don't add to 1`);
});
ok(T.partScore(1) === 50 && T.partScore(4) === 100 && T.partScore(9) === 100, 'part scale moved: 1.0 must be 50, 4.0 must be 100');
ok(T.heatFrom({ likes: 1, comments: 1, views: 1 }, 40).heatScore === 50 && T.heatFrom({ likes: 1, comments: 1, views: null }, 40).heatScore === 50, 'a middle account must score 50, with or without Reels');
Object.entries(T.ALLRANKED).forEach(([k, L]) => { const s = L.filter(b => !b.isMicro); ok(s.every((b, i) => b.rank === i + 1 && (!i || s[i - 1].heatExact >= b.heatExact)), `${k}: ranks out of order`); });
const med = a => a.sort((x, y) => x - y)[a.length >> 1], sz = [[0, 1e5], [1e5, 5e5], [5e5, 2e6], [2e6, 1e12]].map(([lo, hi]) => med(all.filter(b => b.followers >= lo && b.followers < hi).map(b => b.heatScore)));
ok(Math.max(...sz) - Math.min(...sz) <= 10, `size is leaking into the score: typical Heat by size ${sz.join(', ')}`);
if (bad.length) { console.error(`::error::Score check failed (${bad.length}): ${bad.slice(0, 8).join('; ')}`); process.exit(1); }
console.log(`score check passed: ${all.length} accounts, typical Heat by size ${sz.join(', ')}`);
