# Brand Heat leaderboard: handover (1 Jan 2027)

This file lives in two places and they must match: `docs/HANDOVER.md` in the repo and `claude/HANDOVER.md` in the Claude Project. They drifted apart between 22 Oct and 13 Nov. Update both at the end of a session.

## Project
- Site: leaderboard.thisisneverwork.com. Repo: github.com/eatherlincoln/neverwork-leaderboard.
- Local folder: Desktop/DESKTOP MESS/Claude-Work/Projects/Instagram/IG-Analysis/neverwork-leaderboard.
- Data: Google Sheet `account-directory-taxonomy` (id 1vKfq9-cKaHWmEO9gbqQT-SoaTlu4MFDxclSA24A1DaU). Master tab is the account list.
- GitHub Actions "Monthly leaderboard refresh" scans via Apify, builds static index.html, Vercel serves it.
- Purpose: free tool to bring traffic and job seekers to NeverWork.

## Workflow rules
- Code or layout change: scan unticked, `only` empty (free rebuild).
- New accounts: scan ticked, `only` = handles.
- Never leave `only` empty with scan ticked. Full scan costs about $15-25. The form now defaults to scan unticked.
- Claude's shell cannot delete files, so it must not run `git commit`, `git stash` or `git pull` in this folder. They leave lock files and junk in `.git`. Lincoln commits and pushes from Terminal.

## 1 Jan 2027: intake, promote fix, scan schedule
**Waiting on Lincoln**
- Run "Monthly leaderboard refresh" by hand: scan ticked, `only` = `villagepsychic,_indiarobinson,haydenrodgers_1,toddglaser,surfingsuperleague,loci.cullen,khrmaclothing,taylor_knox,nikkivandijk,surf.stats,haevn.world,vaughandeadly,raglansurfreport,ronnieblakey_,itsjust_morgan,tajamos`. These 16 are in Master (rows 500-515) but not in the 30 Dec scan. Add any he puts in Master after that. The first 5 (Village Psychic to Khrma Clothing) may be form tests from his own emails; his call whether they stay.
- Resume the automatic scan. A cloud session wrote the change but could not push (repo not in that session's access). Apply `resume-scan.patch`, or uncomment `schedule:` and `- cron: '0 0 1 * *'` in `.github/workflows/monthly-refresh.yml` and push to `main`. First automatic full scan would then be 1 Feb 2027, 10am Brisbane. Nothing runs on 1 Jan. Until it's pushed the schedule is still PAUSED.
- Remove `promoteTicked` from the Apps Script and its menu item (see below).

**Scan state**
- Full scan #41 ran 30 Dec (data to 30 Dec, shares scan too). No full rescan on 1 Jan: it would cost about $15-25 plus about $8.50 for shares for almost no change.
- `only=` runs score the new accounts with plays and 90 days of posts, so Heat is the same as everyone else's. They skip the shares scan (`shares.js` runs only on schedule or scan ticked with `only` empty). New accounts have no shares rate, no "Most shared Reel" card and no share of attention until the next full scan (1 Feb if the schedule is resumed).
- The "N surf, skate, snow and outdoor brands, athletes and media" figure on the home page is counted from ranked accounts at build time (`introStats()` in `app.js`). Nothing to edit by hand: every scan or rebuild updates it. It counts ranked accounts only, so new accounts under 5K followers, with under 5 posts, or hiding likes don't add to it. No counts are hard-coded in `pipeline/v2.html` or the social meta tags.

**Intake (Requests tab, Sheet)**
- Promoted 1 Jan: Village Psychic (`villagepsychic`) and India Robinson (`_indiarobinson`, trailing space trimmed). Stamped "promoted 2026-12-31" in Promoted (the script uses UTC). Both are in Master.
- Five more form submissions arrived 9:36-9:39am 1 Jan from Lincoln's own emails (Hayden Rodgers, Todd Glaser, Surfing Super League, Loci Cullen, Khrma Clothing), with full instagram.com URLs in the handle column. URLs are fine: `_handle()` strips them. They were later promoted and sit in Master rows 502-506. About 10 more went in on the same day (Taylor Knox, Nikki van Dijk, Surf Stats, Haevn World, Vaughan Blakey, Raglan Surf Report, Ronnie Blakey, Morgan Cibilic, Taj Burrow).
- Use IG Directory > **Promote requests > Master** (`promoteRequests`). It reads the Tally layout: L Promote ticked and M Promoted empty, handle from E, name from D. `promoteTicked` ("Promote ticked rows") is old Pending-layout code (A at, B handle, ...), so it reads the wrong columns and can write bad rows into Master. Run it and you may see the old "Need both a Pending and a Master tab" error. Remove it.
- Duplicates: `promoteRequests` checks handles against Master (lowercased, URL, `@` and trailing slash stripped) and within the same run. A repeat gets "already in Master" and its Promote tick is cleared. Master had 495 unique handles and 0 duplicates on 1 Jan. Gaps: same brand under two different handles isn't caught; Rivals and other tabs aren't checked.
- `doPost` (classifier feed into Requests) de-dupes on column B, which is Respondent ID in the current layout, so that check does nothing. Only matters if the classifier still posts to Requests. Fix before relying on it.
- Status column N is blank on the newer rows: the formula didn't fill down. The script only writes M. Rows 199-204 show M "promoted 2026-12-04" with a blank N, so they're done.
- Apps Script project is called "Leaderboard Script". Authorising it shows Google's unverified-app warning; normal for a personal script. Advanced > Go to ... > Allow.
- Counts on 1 Jan (before the new rows): 195 promoted, 2 "already in Master", 0 New. Email requesters: only after the brand is live on the site.

- This file also lives in the Claude Project (`claude/HANDOVER.md`). Keep both copies the same.

## 30 Dec 2026 (evening): four questions, four numbers. LIVE
Lincoln put `preview/heat-v2` live on 30 Dec so people can test it. Everything in this section and the next is on `main`.
- Heat stays the headline. Beside it on every account: share of attention, shares per 1,000 views, and trend.
- Share of attention: an account's share of the likes and of the Reel views its rival set earned in 90 days, averaged. Counts everything, so the post count sits beside it. Never shown for a whole group, because WSL takes 87% of surf brand likes. `attention()` in `insights.js`.
- Shares: `pipeline/shares.js` reads each ranked account's latest 30 own Reels (3+ days old) after a scan. First run 30 Dec: 4,748 of 4,760 Reels, $8.50, 371 accounts, 286 with a rate (needs 5 Reels). Uses Instagram plays only. Saves are never stored, because the repo is public. Not part of Heat. A failed share scan keeps last month's figures and doesn't hold up the board. It runs after full scans only, not `only=` runs.
- Limit: 30 Reels is about a week for WSL-type accounts, so "Most shared Reel" is the most shared one we checked, and the site says so.
- Most shared Reel: a card per group, on each account, and a social card for the group winner (groups with 6+ accounts).
- Trend: likes and followers since the last scan now. Share of attention joins at the next scan, when both months count plays.
- "Who runs this" on the How page: Lincoln runs NeverWork, does marketing at DHD and owns Empire Ave. Lincoln to decide on also naming Wood Surfboards, Stab and Bellroy.
- Lincoln is looking into: showing every post behind a score, a "something look wrong?" link, a public change log with one formula change a year at most, and five brands checking our numbers against their Insights.

## 30 Dec 2026 (later): new Heat formula. LIVE since 30 Dec evening
- Heat = likes 40, comments 30, Reel views 30. Each is per post, against normal for its size, against the middle of its group, then square-rooted. 50 is the middle, 71 is double, 100 is four times. No Reels: likes and comments share the 30. The few-posts nudge is unchanged. Posting more no longer affects Heat.
- The score now lives in one file, `pipeline/model.js`. `base-live.html` and the patches in `build2.py` are no longer used.
- `pipeline/test-model.js` runs before every build and stops it if more likes, comments or views could lower a score, or if account size starts leaking into Heat.
- Checked on the 30 Dec data by raising each account's likes, comments and views 20% one at a time and re-ranking its group: 0 falls. Typical Heat is 50 to 52 at every size. Average move from the live score 3.9, 57 of 371 accounts change band.
- Moves: Oakley Surf 71 to 82 (#1), The Mad Hueys 74 to 67 (#1 to #5), Quiksilver 29 to 29, DHD 49 to 50, Empire Ave 56 to 50 (still #8), Stab 79 to 70 (still #2). Biggest rises are media and streetwear: Free Skate 66 to 94, The Cool Hunter 67 to 92.
- Table, account panel, compare, shortlist, cards, one-page report and the How page all use the same three numbers now.
- Phone rankings: names were cut to one letter (also on live). Fixed.
- Still to do: update `docs/brand-heat-explained.pdf/.png`, which show the old formula. Don't send them out until then.
- Tested against shares and saves (120 accounts, Reels): Heat agrees at 0.70 and 0.68. The live formula ties with it. Claude's advice: keep shares out of Heat, show them as their own stat. Detail in the Project doc `heat-vs-shares-saves-2026-12-30.md`.

## 30 Dec 2026: live, full scan done
- `preview/boss-report` merged to `main` and live (Lincoln's go-ahead). Everything in the two 29 Dec sections below is now live.
- Test run #40 (4 accounts), then full scan #41, about 45 minutes. 449 of 493 scored, 371 ranked. 414 accounts post Reels and all of them have play counts (99.8% of Reels). Data to 30 Dec. 23,481 posts pulled.
- Stitching works live: WSL covers 64 days now and should reach 90 next scan. Complex, Hypebeast, GQ, Sneaker News and Sneaker Freaker cover 3 to 35 days.
- 5 failed, no recent own posts: oliver.martin, nicolasmuellair, wibmerfabio, lairdhamiltonsurf, gearpatrol.
- No Climber cards this month, on purpose: November mixed views and plays.
- The automatic scan is STILL PAUSED. Do not resume it before 1 Jan, or it pays for a second full scan two days after this one. Suggested: resume in January for 1 Feb.
- Rivals tab edits by Lincoln are flowing through.
- Heat formula, proposed, waiting on Lincoln: the live one can drop when likes rise. With 20% more likes and nothing else changed, 153 of 371 accounts lose Heat, because Community (25% of the score) is comments per like. It also uses fixed size steps for comments. Proposed: likes 40, comments 30, Reel views 30, each against normal for its size and the group's middle, square-rooted so 50 is the middle and 100 is four times it. Zero accounts drop in the same test. Steadier between the 4 and 30 Dec scans (average move 3.0 against 3.9). Correlation with today's Heat 0.90. Quiksilver 29 to 29, DHD 49 to 50, Oakley Surf becomes surf #1, The Mad Hueys #1 to #5, Empire Ave 56 to 49.

## 29 Dec 2026: scan paused, Reel fix, rivals and one-page report
**Automatic scan is PAUSED** (Lincoln, 29 Dec; on `main`). The schedule in `monthly-refresh.yml` is commented out. Uncomment two lines to resume. Manual runs still work.

Everything else went live on 30 Dec. Tim to check the copy in the first week of January.
- Reel views: plays only (`videoPlayCount`), never `videoViewCount`. Every account now goes through the post scraper, because the profile scraper returns no plays (that is why 68 accounts showed 0). Live test 29 Dec on 3 of them: 8 of 8 Reels had plays. A full scan stops and publishes nothing if over 3% of accounts with Reels have no plays; the rejected results are kept as a GitHub artifact for 14 days. Rows carry `reels`, `reelsPlays`, `scannedAt`; the file carries `views: 'plays'`.
- The published data is still the 4 Dec scan. The 68 blanks only fill in on the next scan.
- Climber: places gained on accounts ranked in both months, only if Heat didn't fall, never when the two months used different Reel figures. 77 cards down to 63. After the first plays-only scan there are no Climber cards that month, on purpose.
- Rivals: the Rivals tab of the Sheet (Claude's first picks, Lincoln to check). Anyone not listed gets the closest by size. Visitors can edit theirs (localStorage `nw-rivals`).
- Stock advice removed. `advice()` in `insights.js` only uses the account's and its rivals' own numbers.
- One-page report: `pipeline/report.js`, a 1920x1080 PNG plus copy-as-text. No Reel reach on it until a plays-only scan has run. Downloads log as `/report/<handle>/<png|text>`.
- Change in likes only shows when both scans hold 12+ posts and neither has more than twice the other. Billabong's Nov scan had 6 posts, so its change is n/a.
- "Big but quiet" replaced by "On the up". Conversation is judged for size everywhere, matching the score. "Rolling 90 days" now says "Data to 4 Dec 2026". The worked example shows the few-posts adjustment.
- Workflow form now defaults to scan unticked (on the branch).

## 29 Dec 2026 (later): the numbers dialled in. Live since 30 Dec
Lincoln's calls: hide accounts that hide likes; rivals editable in the Sheet; always talk about the data positively; Tim checks copy; Lincoln will feed Instagram news and updates to use in the advice.
- Positive tone rule: lead with the best true thing. A drop is still shown as a number and worded as a target, never hidden or spun. No red for falls. "Gap" is now "Opportunity".
- Hidden likes: over a third of posts hidden = not ranked, with the reason on the row. 16 accounts drop out (Cotopaxi, McTavish, Worship Supplies, Catch Surf, Wasted Talent, Pilgrim, TCSS and others). Ranked accounts 382 to 366. They stay in Master and rejoin if they show likes.
- Posts a month = posts divided by the days we looked at (was days between first and last post). Also fixed for the Nov and Dec data.
- 200-post cap: first scan pulls up to 700 for about 15 busy accounts (WSL, SLS, Stab, Surfline, Method and others). After that each monthly scan pulls about 36 days' worth and joins last scan's saved posts (`pipeline/busy-posts.json.gz`) to cover the full 90 days. Simulated over three scans, not yet run live. Complex, Hypebeast, GQ, Sneaker News and Sneaker Freaker stay on their latest 200 posts and the site says so.
- Rivals tab in the directory Sheet feeds `pipeline/rivals.json` through `rivals.py` on every build. Bad names are skipped and listed as a warning in the GitHub run. Sheet picks beat the closest-by-size default.
- "Normal for its size" (`sizeNorm` in `build2.py`) replaces the middle of the 21 nearest accounts, which could jump 20% when a few accounts joined or left. Now 95% of figures move under 7% when 5% of accounts are removed. Closes the "freeze peer benchmarks" item. Heat moves by 2.7 on average; biggest moves are giants (adidas Originals 48 to 77, Nike 25 to 53, Supreme 50 to 75). Empire Ave 60 to 50.
- "New" on the rivals table = joined after the last scan (Nathan Florence and the other 4 Dec additions). WSL-type accounts show n/a until their scans cover the full 90 days.
- Partial runs no longer restamp the whole board's date. Footer says ranked, not scored. Card thumbnails shrunk (191 MB to 41 MB).
- Still open: resume the scan (needs Lincoln), the simpler Heat formula from 22 Dec (likes 40, comments 30, Reel views 30), shares on Reels.

## 4 Dec 2026: Media is now a Type
Lincoln's call: Media sits beside Brand, Athlete and Creator as its own Type. Media outlets were Type Brand before.
- Done in the Sheet: Type set to Media on the 19 Master rows with Category Media (rows 248-266: Red Bull, Berrics, Red Bull Skate, Thrasher, Transworld Skate, Method Mag, Red Bull Snow, Snowboard Mag, Snowboarder Mag, Teton Gravity, Beach Grit, Inherent Bummer, Red Bull Surf, Stab, Surfline, Swellnet, The Inertia, Wasted Talent, Yuth Magazine). Disciplines and categories unchanged. Type & Benchmark tab note updated.
- No code change needed. Every Type other than Athlete or Creator maps to the brand benchmark, and the site's Media group is pulled out by Category = Media. Scores, ranks and groups don't move. `pipeline/directory.js` picks up the new Type on the next scan run.
- So today Media is a label, not a separate benchmark. Media accounts still score against the 21 nearest-sized brands. A media-only pool would be about 19 accounts, below what size-matching needs (the model wants 21 neighbours, minimum 12). Revisit once there are 40+ media accounts.
- Rule for new rows: Type Media, Category Media. A Media Type row with any other Category would land in its discipline's brand group, not the Media group.
- Held back on purpose: Secondary Category (Specialist, Culture, Branded, Trade/B2B, Community, Premium Editorial, Product Reviews, Social-First, Podcast). Revisit when the dataset is bigger.
- Judgement calls for Lincoln: Red Bull (main account) is a drinks brand that runs like a media house, now typed Media. WSL (Pro Tour) and Street League (Junior/Rising) stay Brand.
- Later on 4 Dec: Lincoln added 168 accounts to Master (rows 332-499): 90 athletes (surf, skate, snow, trail running, golf, bike, MX, wake, bodyboard, adventure) and 78 media outlets. Claude set Type Media on rows 422-499 (all were Brand + Category Media). X Games and Boardriding are typed Media but are really events/orgs; Lincoln's call.
- Bike, MX, Wake and Bodyboard: shown together under one "Other sports" tab (Lincoln, 4 Dec), for athletes and media. `OTHER_DISC` in `app.js`.
- Scan run of 4 Dec (13:17 Brisbane, `only` = the 168 handles): 498 in the directory, 444 scored. New failures, "no profile / rate-limited": ryanwilliamsofficial, parksbonifay, soloskatemag, tormentmag, transfer_snowboard_mag, outdoorsportswire, boardriding, ourbmx, movementmagazine, vertmagazine. "No recent own posts": griffin_cola, nicolasmuellair, lairdhamiltonsurf, gearpatrol.
- That run went out before the `app.js` change was pushed. Claude pushed it from a cloud clone afterwards and ran a free rebuild (scan unticked). Lincoln's Mac caught up with GitHub on the evening of 4 Dec (`git pull --rebase`).
- Handle fixes in Master on 4 Dec: ryanwilliamsofficial -> rwilly, parksbonifay -> parxxx, tormentmag -> torment_mag. All 3 scored on a retry run. SOLO Skate Mag row cleared (the magazine closed in 2024). Now 447 of 497 scored.
- Still failing: transfer_snowboard_mag, vertmagazine and ourbmx don't exist on Instagram; boardriding, outdoorsportswire and movementmagazine are empty placeholder accounts (0 posts). Lincoln to find the real handles or remove the rows.
- griffin_cola is a "restricted profile" (Instagram hides it from logged-out viewers), so the scraper can't see his posts even though he posts weekly. It will fail every month. Same fix doesn't exist without a logged-in scraper; leave it or remove it.
- Shipped evening of 4 Dec (Lincoln approved a Vercel preview from branch `preview/home-intro`):
  - Media is a third main choice (Brands | Athletes & creators | Media). Media = Category Media. Media is now compared with media of its size (its own pool, about 95 accounts), and all media are scored as ONE group; the sport tabs filter it and re-number ranks. `rankGroups()` in `app.js`, also used for last month's Climber ranks in `cards.js`.
  - Score moves from that change (vs the 4 Dec afternoon build): media 67 of 84 moved, avg 3.4 (Teton Gravity 74 to 53, Slam 68 to 77, Empire Ave 53 to 60); brands 145 of 174, avg 3.5 (Channel Islands 35 to 49, Spitfire 82 to 67, New Era 48 to 61); athletes avg 1.9.
  - Home page intro (`renderIntro()`): what Brand Heat is, three points, a live size table (typical engagement falls ~5x from 20K to 2M+, typical Heat 49 to 53 in every band), honest "not sales or brand value" line. All numbers computed from live data. It folds to a bar ("Want to understand the leaderboard?") once the reader scrolls past it, and stays folded on later visits (localStorage `nw-intro`). Tim is reviewing the copy.
  - Report card path: search box "Get a report card", Download report card is the primary button in the account panel and drawer; picking an account scrolls to its result.
  - Fixed the wrong trimming copy on the scoring page.
- Tally request form (6DJ0re): Media added to Type and published (4 Dec). `app.js` treats Type Media as media even when Category isn't Media (`type` added to KEEP in `build2.py`).
- Expect existing scores to move after this run: each account is benchmarked against its 21 nearest-sized peers, and 90 new athletes join a pool of about 160. Climber cards next month will partly reflect pool changes, not performance.

## 4 Dec 2026 (evening): analytics and Instagram stories
- Vercel Web Analytics is on (commit 25d2a56). The script tag sits before `</head>` in `pipeline/v2.html` (the template) and `index.html`. Hobby plan: 50K events a month, no custom events.
- Report card downloads are logged as virtual page views, because Hobby has no custom events: `/report-card/<handle>/<card id or all>`, route `/report-card/[account]/[card]`. Code is in `saveCards()` in `pipeline/cards.js` (inlined into `index.html`). They show under Pages and Routes in Vercel Analytics. They also count as page views, so total page views and bounce rate include them. Bounce rate means little anyway: the site is one page.
- Story link: `leaderboard.thisisneverwork.com/?utm_source=instagram&utm_medium=story&utm_campaign=dec26`. Read results in Analytics > UTM Parameters and Referrers.
- Story frames for Dec 2026: Design canvas "Brand Heat stories, Dec 2026" (https://claude.ai/artifact/LW94DZ3QNUCErg4aDCJFEL). Featured: Stab vs Surfline poll, The Mad Hueys, Pearson Arrow, Nathan Florence. Picked for top-of-group rank, no hidden-likes problems, no big moves in the 4 Dec rebuild. Empire Ave left out on purpose (Lincoln's own outlet). Stab hits the 200-post cap (scored on about 75 days).

## 3 Dec 2026: intake run and state of the data
Live data: scan of 3 Dec (15:21 Brisbane). 330 accounts in the directory, 301 scored, 5 failed. Lincoln's Mac was still on the 20 Nov commit at the start of this session, so `git pull` before anything else.

Done:
- Promoted 6 requests: Bellroy, Nike, Wasted Talent, Yuth Magazine, ACSOD, Wood Surfboards. Run #26 green. Requester emails sent, rows stamped "emailed 2026-12-03". Bellroy checked: #3 of 15, Heat 77.
- Lincoln added 25 surfboard brands to Requests (rows 11-35). All 25 are promoted and scanned. Notify is ticked on all 25, emails not sent.
- Quiksilver ANZ rename, the 5 name fixes, the avatar step and the `deep`/`seen` fields all work in the live data.

How intake works (learned this month):
- Ticking Promote does nothing by itself. Only the menu action IG Directory > Promote requests > Master promotes. A promoted row gets a date stamp in Promoted and Status.
- Promote deleted a Duplicate request row (Yuth Magazine) from Requests.
- New Era and Worship Supplies (promoted in October) were stamped "emailed 2026-12-03" with Notify unticked. Possible script bug: Email requesters may email every promoted row that has no Emailed stamp. Check the lincolneather@me.com inbox before running it again.
- The site loads its rows with JavaScript, so a plain page fetch shows nothing. Read `pipeline/leaderboard.json` or `index.html` from the repo instead.

Problems found on 3 Dec:
- 4 of the 25 failed to scan ("no profile / rate-limited"): morningoftheearthsurfboards, xanadusurfboards, stewartsurfboards, infinitysurfboards. Either wrong handles or a rate limit. Rerun with `only` = those 4 to find out.
- Of the other 21, 12 are ranked and 9 are not: Stacey (2 posts), Gary McNeill (3), Panda (likes hidden on 16 of 20), Aloha (hidden on 3 of 4), Misfit (likes hidden), Vouch (inactive since Aug), WRV (posts are collabs owned by @wrv1967_puertorico), Bessell (767 followers), Surf Prescriptions (2.4K followers).
- All 25 Requests rows carry Lincoln's own email. Running Email requesters would send him 25 "you're live" emails, including for the 13 that aren't ranked or didn't scan.
- ACSOD (@acsod) shows as inactive, last post Oct 2024. Likely the wrong handle.
- ACSOD and Wood Surfboards are Category "Hardgoods", so they sit in Surf brands, not the Surfboards group.
- Wasted Talent and Yuth Magazine were Type "Creator". Fixed in the Sheet; Type Media since 4 Dec.
- oliver.martin failed: no recent own posts.
- HIDDEN LIKES are the real cause of the "thin samples" flagged on 20 Nov (that note blamed failed deep scans; wrong). 36 accounts have 3 or more posts with hidden likes. Arc'teryx 58 of 59, Nidecker 79 of 81, Jordan 28 of 29, O'Neill 18 of 19. The site then says "Only 1 post in 90 days", which is false. Worse, accounts with some likes visible are ranked on just those posts: Worship Supplies 12 of 60, Cotopaxi 17 of 57, McTavish 7 of 50, Wasted Talent 12 of 49.
- The 200-post cap still bites: WSL is scored on 27 days, Street League 32, Surfline 62, Method Mag 62, Stab 75.

## 20 Nov 2026: full project audit
All of this was committed, pushed and rebuilt on 20 Nov.

Bugs fixed:
- Climber card was wrong. Last month's ranks were worked out on the raw scan groups (Surf brands = 78 accounts, with surfboards and media mixed in) and compared with this month's site groups (Surf brands = 36). Quiksilver, ranked last of 36, got a card saying "up 28 places". Surfboards, Media and Lifestyle & Streetwear accounts could never get a Climber card. Now both months use the same groups (`splitBuckets` in `app.js`, used by `cards.js`). Climber cards went from 98 to 79; scores and ranks are unchanged for all 255 ranked accounts.
- `only=` runs ignored Sheet edits to accounts that weren't rescanned. An account removed from Master stayed on the site, and a renamed or re-grouped account kept its old label until a full paid scan. Kept rows now follow the Sheet (`build-leaderboard.js`).
- New accounts never got an avatar (New Era, Worship Supplies, Futures, VEIA, Katin, Ocean & Earth, Ryan Miller, Teresa Bonvalot and Epokhe show initials). The monthly job now saves an avatar for any account without one (`cache_card_media.py`, workflow `git add`). It fills in from the 1 Dec scan; the 1 Nov links have expired.
- 7 surfers had avatars saved under the wrong file name (`brisa-hennessy.png` and so on), so they showed initials. Correctly named copies added.
- Page weight: index.html carried every expired Instagram thumbnail link plus all of last month's data. 1.76 MB down to 0.55 MB on the next build. History files are untouched.
- No meta description or canonical link on the page. Added to `v2.html`.
- 5 name typos fixed in the Master tab: John Elliott, Gabriela Bryan, Lakey Peterson, Molly Picklum, Tati Weston-Webb. Live at the next scan run.

Later on 20 Nov (Lincoln's calls, shipped the same night):
- Under 40 is called "Chasing" everywhere, site and cards. "Behind" is gone as a band name.
- Athlete and creator cards say "their", not "its". Site rows still say "for its size" for people; not changed.
- Card captions: cut at a divider (———) and drop a list of tags at the end, so Sally Fitzgibbons reads "Trestles", not her sponsor list.
- Card bug fixed: long names shrink (floor 36px, was 60) instead of pushing the logo off the edge.
- Master: "Quiksilver Australia & New Zealand" renamed "Quiksilver ANZ".

Tidy-ups: removed the old report-card code in `app.js` that `cards.js` had replaced, two no-op lines in `build2.py`, stale comments and paths, `__pycache__` and `sheet.csv` added to `.gitignore`. `docs/METHODOLOGY.md` now says up front that most of it describes the retired IG-Analysis model. Scan rows now carry `deep` and `seen` so coverage can be checked after a run.

Open decisions from this audit (need Lincoln):
- The three must-fixes from the 22 Oct audit never got signed off and the 1 Nov scan ran without them (views vs plays, coverage, frozen benchmarks). See below.
- Scan cap: the deep scan stops at 200 posts per account. On 1 Nov that cut WSL to 17 days of posts, Street League to 33, Surfline to 65, Stab to 71. They are scored as if that were 90 days.
- Coverage: several accounts were scored on a handful of posts. Cause confirmed 3 Dec: hidden likes, not failed scans. See the 3 Dec section.
- "Posts a month" is posts divided by the days between the first and last post seen, not by the window. HaydenShapes: 6 posts in 4 days shows as 46 a month and earns the full posting boost in Community. Nidecker 42, Reef 30.
- Workflow form defaults to scan ticked, which is the one combination the rules forbid.
- Analytics: fixed 4 Dec 2026 (Vercel Web Analytics, see the 4 Dec evening section).
- Report-card thumbnails are full-size Instagram images, up to 4.3 MB each, 96 MB in total, drawn at 200 px wide.
- Sheet: Da Kine (should be Dakine), John Florence, Slow Tide, Tolhurst for @thunderboltsurfboards. WSL is "Pro Tour" not Media. `AX` category on Nixon, Slowtide, NEMO, Epokhe. Inactive accounts still in Master: dakine_surf, kira_kimura, wenlong_yang44, wrangleraustralia.
- Old site still live at ig-analysis-lincoln-eathers-projects.vercel.app.
- `.git` holds about 98 MB of junk from earlier Claude sessions.
- Files Lincoln can bin (Claude does not delete): `brand-logos/sharpeyesurfboards.jpg` (old handle), 95 files in `instagram_avatars/images/` that match no account in Master (88 old accounts plus the 7 misnamed `.png` files), `instagram_avatars/download_avatars.py` and `fetch_and_download.py` (one-offs), `docs/PROMOTE-BUTTON-SETUP.md` (retired), the whole `delete/` folder (35 MB, not in git), and the stale June clone at Projects/Never-Work/neverwork-leaderboard.
- Bigger clean-ups, not started: trim `engine.js` to the raw numbers the site uses and drop `classifier.js` and `baselines.js`; move the scoring model out of the 181 KB `base-live.html` into its own file so `build2.py` stops patching strings.

## Audit, 22 Oct 2026
- Full audit doc: "Brand Heat audit: data, method and history test" (Claude Docs artifact https://claude.ai/artifact/UhYJDmj9Uufbe3aGxWQsb8).
- Backtest: 40 brands, Apify post scraper run 02kiOJrrwr0ahKuWd (dataset KJ5MQQ77FGd8nJfvq, 6,985 items, ~US$16), posts 20 Jan-22 Oct 2026.
- Headline findings: Heat is size-fair and stable (April vs October rank correlation 0.87, 31 of 39 kept band) but does not predict growth (+0.16); score precision about +/-5-6 points; Heat is audience response, not brand strength.
- Must-fix, still open: (1) Apify returned Reel plays only (no views) on 22 Oct while live data used views; engine.js silently falls back between them (`videoViewCount || videoPlayCount`). Pin one field and fail the build on a mix. (2) Coverage check: Stab kept a 12-post sample on 20 Oct; 19 rows covered under half the 90 days. (3) Freeze peer benchmarks per run (adding New Era moved Palace 79 -> 70).
- Audit scripts and data bundle: neverwork-leaderboard/delete/audit-2026-10-22/ (audit_bundle.tgz, index_live.html).

## Built and working
- Requests tab: Status column (In Master / Duplicate request / New), Notify checkbox, Emailed column.
- Apps Script menu "IG Directory": Promote requests, Email requesters, Set up Requests columns. "Promote ticked rows" pointed at the old Pending tab and now errors; remove it next time the script is open.
- Requests is the only intake tab. Pending was deleted 22 Oct 2026. katinusa, ocean_earth79 and badboyryry_ went live on the 1 Nov refresh.
- New Era and Worship Supplies are live (run #15).
- Monthly history snapshots are saved to `pipeline/history/` by `build2.py` (2026-10 and 2026-11 exist). The Climber card reads last month's.

## Current focus (no builds until Lincoln signs off)
Get the data and the copy easy to understand before any more reports go out.
1. List every number the site and cards show. One plain sentence on what it means, one on how it can mislead.
2. Mark each: safe to headline / needs a caveat / keep off cards.
3. Rewrite card copy against that list. Test: could a social manager repeat it to their boss without the methodology?

Known problems to resolve:
- Two "average likes": the scan stores a mean and a trimmed "typical" figure. The site and cards use typical. Old decks used the mean (983 vs 418 for Quik ANZ).
- Mixed windows: rank and Heat are 90 days, the year view is 12 months.
- Hidden likes are dropped silently (22 of 127 Quik posts).
- Brand counts differ. The footer says "291 of 301 tracked accounts scored" but only 255 are ranked (under 5 posts, under 5K followers and giveaway-heavy accounts are scored by the scan and then left unranked by the site). Ranked vs scanned vs listed is not labelled.
- Collab posts: only posts owned by the account count. Collabs owned by someone else don't.
- Jargon: "Median Reel reach for its size", "Median conversation", "Heat 71".
- "Posts a month ~18 each, 583 in total" tile: 583 is a sum of monthly rates; group median is 12 (found in audit).

## Year-long data lessons (Quik ANZ test)
- Apify export had 252 items, only 127 owned by quiksilver.anz. The rest were tagged posts from other accounts. Always filter by ownerUsername.
- The scraper returned no video view counts for any post (all 66 reels). The 22 Oct audit scrape also returned only videoPlayCount. Plays run 2-17x views (median 3.3x).
- 22 of 127 posts have hidden likes, so "typical" is based on 105 posts.
- Posts per month range 3 to 20, October 2025 is partial.
- 21x best post = one 9.3K post vs median 436. One outlier carries the headline.
- "Reels win" slide uses average likes, the site uses engagement rate.
- "Giant Killer" label was replaced on the site by "Punching above its size".
- Instagram image URLs expire in about 1-2 days (oe= timestamp).

## Offered, not started (need Lincoln's go-ahead)
- Rankings file.
- Klaviyo template and flow (needs API key and verified sender domain).
- Meta Business Discovery API test with about 20 handles.
- Archetype rules tested on about 10 brands.
- Softer or opt-out Wrapped for low-ranked brands.
- GA traffic pull via analytics-mcp. Note: the page has no GA tag (Vercel Web Analytics is on since 4 Dec).
- vercel.json no-cache setting (unanswered).
- Audit top-10 actions (see 22 Oct audit doc section F).

## Taxonomy (Lincoln's clean-up, not done yet as of 20 Nov)
- Category does not affect scores. The live model's expected engagement uses the 21 nearest-sized accounts of the same type (brand/creator) across all groups. Category is a label and a filter, except that Category = Surfboards or Media pulls a brand into its own group on the site.
- Ladders are grouped benchmarkType|discipline. Lifestyle and Streetwear are merged on the site.
- Labels are inconsistent: surf boards are "Surfboards" but skate/snow boards are "Hardgoods"; Burton and Vans Snow are "Tech/Hardware"; sls is "Junior/Rising"; WSL is "Pro Tour"; four brands are "AX". The Controlled Values tab doesn't match Master ("Surfing" vs "Surf", "Headwear & Bags" vs "Bags", no "Surfboards" or "Pro Tour"). Lincoln to settle one list, update Controlled Values, then clean Master.
- Only two accounts were ever typed Creator: iambrittmathews (removed, the handle no longer exists) and badboyryry_. Lincoln to build a proper creator list later.

## Uncommitted work on Lincoln's Mac
- `git stash@{0}` "pipeline edits 22 Oct, not reviewed": the unshipped "Post value" feature for Media accounts (what a sponsored post is worth, plus a fourth report card). Touches app.js, build-leaderboard.js, build2.py, cards.js, engine.js, scan.js. Checked 20 Nov: it still applies cleanly on top of the audit changes. Review before shipping (`git stash pop`). Pushing it redeploys the site.
- `docs/POST-VALUE.md` (untracked) is the write-up for that stashed feature. Keep it with the stash or bin both.

## Scheduled tasks for this project
- Weekly "IG Leaderboard Directory Weekly Build" (trig_01P2CGoHKgHzQL53cJhHxoWH): DELETED 22 Oct 2026.
- Monthly "Brand Heat monthly: new brand requests" (trig_019APYC5UEzf3nmSApTorhuo): 1st of the month 7:52am Brisbane. Reports the Requests tab only, read-only. It ran on 1-3 Dec and Lincoln used that chat for the intake above; project work belongs in the Project chat, not there.
- The monthly GitHub Actions "Monthly leaderboard refresh" did the full scan on the 1st (10am Brisbane). PAUSED since 29 Dec 2026.

## Session 13 Nov 2026
- 1 Nov refresh: 291/301 scored (274 last run), 8 inactive, 2 failed (686, iambrittmathews).
- 686 removed from Master (13 Nov). Apify's profile, post AND general Instagram scrapers all read an all-digit username as a numeric account ID and return the wrong account (@andreamunafo), even via full URL (runs AK9hP0DBK2ZfLd6cp, eFrAA8m9b8SIrfRW1). Routing workarounds were reverted. Re-add 686 only if Apify fixes this.
- 686 and iambrittmathews are gone from Master but still in `pipeline/directory.js`, which is only rebuilt on a scan run. They drop off on the next one.
- APIFY_TOKEN secret was dead (401). Replaced with a new token `neverwork-leaderboard-github`, used by GitHub only.
- Apify usage was $60 of $100 on 13 Nov, mostly Stab scrapes. Check credit before the 1 Dec full scan.
- Workflow: ubuntu-24.04 pinned, checkout/setup-node/setup-python on v6, Node 24, Python 3.12.
- Stale June clone at Projects/Never-Work/neverwork-leaderboard. Don't work there; move to delete/.
