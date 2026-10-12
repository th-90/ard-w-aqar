# Performance baseline — web/mobile perf batch (ard-w-aqar)

**Agent:** perf-engineer
**Date:** 2026-10-12
**Scope:** "before" measurement only. No code changed. Roadmap NEXT ACTION item 2
(`project-docs/ROADMAP.md:389`): route code-splitting, hero video, image
compression, backend indexes + ratings caching.
**Status:** baseline captured; items 1–6 measured, items 7–8 structural (see
labelling). Nothing optimised yet — this is the number the "after" run is
compared against.

> **Citation correction (for the reader):** the task says item 2 is at
> `ROADMAP.md:359`. Line 359 is a `config:clear` runbook step; the actual item 2
> is `ROADMAP.md:389`. ROADMAP.md was **not** edited.

---

## Conditions (apply to every number below)

- **Machine:** this workstation, Linux, PHP 8.5.11 (CLI), Vite 8.2.2 (web) /
  8.3.0 (ionic), MySQL 8 on `127.0.0.1:3306`, Laravel dev server on `:8000`.
- **Builds:** fresh `npm run build` for both apps (deterministic — rebuilt chunk
  hashes matched the pre-existing `dist/`). `dist/` is git-ignored
  (`frontend/react/.gitignore:10`), so the rebuild touched no tracked file.
- **Backend data:** **tiny**. Exact row counts (TCP query, `information_schema`
  + `COUNT(*)`): `sales=26`, `rent_personals=26`, `rent_businesses=26`,
  `bookings=43`, `ratings=41`, `users=11`, `property_photos=78`,
  `property_amenities=137`, `favourites=10`.
- **HTTP timings:** warm, 3 runs each against the local dev server. These are
  **framework-dominated**, not DB-dominated, at this data size.
- **"Measured" vs "structural":** a measured finding has a command and output
  below. A **structural** finding is real in the code/plan but produces **no
  measurable speedup at 26 rows** — I say so rather than inventing a gain.

---

## Summary (worst first)

| # | Finding | Severity | Kind | Location |
|---|---------|----------|------|----------|
| 1 | Hero video **19,620,429 B (18.7 MiB)**, autoplay, no compression/re-encode | **HIGH** | measured | `frontend/react/src/pages/HomePage.jsx:149-157`; `frontend/react/public/assets/media/jordan-video.mp4` |
| 2 | Web ships **one 941,292 B JS chunk (gzip 264,393 B)** — zero route code-splitting; Leaflet + datepicker + react-icons all in the landing bundle | **HIGH** | measured | `frontend/react/src/App.jsx:9-34`; `frontend/react/dist/assets/index-DsyLzYHz.js` |
| 3 | `about-mission.png` **4,350,983 B**, 1920×1080 RGBA — and its `<img src>` is `/public/...`, which **404s** in the built site | **HIGH** (once path fixed) | measured | `frontend/react/src/pages/AboutUsPage.jsx:41`; `frontend/react/public/assets/media/about-mission.png` |
| 4 | Ionic initial JS payload **2,220,137 B raw / 516,057 B gzip**; the **1,088,384 B** framework chunk is `modulepreload`ed on every load | **MED–HIGH** | measured | `frontend/ionic-react/dist/index.html`; `.../assets/dist-BEU8j_vc.js` |
| 5 | "Favicon" is a **985×688 PNG, 405,810 B**, declared `type="image/svg+xml"`; `logo.png` is **905×541, 250,627 B** | **MED** | measured | `frontend/react/index.html:5`; `public/assets/media/favicon.jpeg`, `logo.png` |
| 6 | No index on `sales.type` / `rent_*.rental_duration`; EXPLAIN shows the PK is scanned and filtered. `name`/`location` indexes **would not help** the current `LIKE '%…%'` search | **MED** | structural | `backend/database/migrations/2026_09_07_154016_create_sales_table.php:12-28`; `FiltersListings.php:33-40` |
| 7 | Ratings aggregates recomputed on **every** request; no caching anywhere except JWKS | **LOW** (at current scale) | structural | `backend/app/Models/RentPersonal.php:119-125`; `RatingController.php:140-175` |
| 8 | Lazy-loading gaps: only **2 of 21** web `<img>` and **2 of 10** ionic `<img>` set `loading="lazy"` | **LOW** | measured | `frontend/react/src`; `frontend/ionic-react/src` |

Two corrections to the audit text in `ROADMAP.md:188-190` are listed in the
Detail sections (Leaflet attribution, bookings composite).

---

## Detail

### 1. Hero video — 18.7 MiB, uncompressed, autoplay (HIGH, measured)

`HomePage.jsx:149-157` renders `<video autoPlay muted loop playsInline>` with
`<source src="/assets/media/jordan-video.mp4">`. No `preload`, no `poster`, no
alternate encoding. It is a **public** asset, copied verbatim into the build.

Exact file (metadata + bytes):

```
$ file public/assets/media/jordan-video.mp4
public/assets/media/jordan-video.mp4: ISO Media, MP4 ... 
$ ffprobe -v error -show_entries stream=codec_name,width,height,bit_rate,duration ...
codec_name=h264  width=1920  height=1080  bit_rate=5222190  duration=30.033333
$ stat -c%s public/assets/media/jordan-video.mp4
19620429
```

Served raw, no content-encoding (built `dist/` served via `python3 -m http.server`):

```
$ curl -s -o /dev/null -D - http://127.0.0.1:8899/assets/media/jordan-video.mp4
HTTP/1.0 200 OK
Content-type: video/mp4
Content-Length: 19620429
```

5.22 Mbps × 30.0 s = 19.6 MB. This is the single largest transfer on the site
and it is on the landing page, fetched by every visitor because `autoPlay`
forces the download. It is also tracked in git (`git ls-files` confirms;
`git cat-file -s` = 19,620,429), so it is ~22 % of the 90 MB `.git` directory.

Re-encode/downscale estimate (not yet measured): 1080p h264 at ~1.5 Mbps →
~5.6 MB; 720p WebM/AV1 → ~2–3 MB. A `poster` image + `preload="none"` (or gating
`autoPlay` on a viewport/`prefers-reduced-motion` check) avoids the download for
visitors who never reach the hero. Any of these is a large, measurable win; the
"after" run will confirm.

### 2. Web bundle — one 941 kB chunk, no code-splitting (HIGH, measured)

`App.jsx:9-34` statically imports all 28 page modules; the router uses
`element={<Page/>}` with **no `React.lazy`** (`App.jsx:130-223`). Result is a
single JS chunk.

`npm run build` output (react):

```
dist/index.html                   0.47 kB │ gzip:   0.30 kB
dist/assets/index-CxU0ScAv.css  300.65 kB │ gzip:  46.32 kB
dist/assets/index-DsyLzYHz.js   941.29 kB │ gzip: 266.42 kB
(!) Some chunks are larger than 500 kB after minification. Consider:
    Using dynamic import() to code-split the application
```

`find dist/assets -name '*.js'` → **1** file. Cross-checked with `gzip -c`:
JS 264,393 B, CSS 46,571 B → **initial JS+CSS ≈ 1,241,943 B raw / 310,964 B gzip**.

The single chunk demonstrably contains the heavy deps (marker counts via
`grep -o … | wc -l` on `index-DsyLzYHz.js`): leaflet 1.9.4 (`1.9.4:1`,
`LatLng:88`, `_leaflet_id:9`), `react-datepicker` (200), react-icons (222).
Leaflet and datepicker are only needed on the map/wizard/dashboard routes yet
load on the landing page. `ROADMAP.md:189` cites "888 KB" — the current measured
figure is **941.29 kB** (gzip 266.42 kB).

### 3. `about-mission.png` — 4.2 MB, and currently a 404 (HIGH once path fixed)

The asset is a 1920×1080 RGBA PNG:

```
$ file public/assets/media/about-mission.png
PNG image data, 1920 x 1080, 8-bit/color RGBA, non-interlaced
$ stat -c%s public/assets/media/about-mission.png
4350983
```

`AboutUsPage.jsx:41` points at `src="/public/assets/media/about-mission.png"`.
Vite serves `public/` at the **root**, so the built site has the file at
`/assets/media/about-mission.png` and no `public/` directory. The built JS still
contains the literal `/public/…` string, and serving `dist/` confirms:

```
$ grep -o "public/assets/media/about-mission.png" dist/assets/*.js
public/assets/media/about-mission.png
$ ls dist/public/assets/media/about-mission.png
ls: cannot access 'dist/public/assets/media/about-mission.png': No such file or directory
$ curl -s -o /dev/null -w "http=%{http_code}\n" http://127.0.0.1:8899/public/assets/media/about-mission.png
http=404
$ curl -s -o /dev/null -w "http=%{http_code} size=%{size_download}\n" http://127.0.0.1:8899/assets/media/about-mission.png
http=200 size=4350983
```

**Consequence for prioritisation:** today the 4.2 MB does **not** download
because the request 404s (the mission image is broken). The moment someone fixes
the path, 4.2 MB is added to `/about`. So compression and the path fix must ship
**together** — fixing the path alone would make the page worse. WebP/AVIF at
display size should land well under 200 KB.

### 4. Ionic initial payload — 2.12 MiB raw / 504 KiB gzip (MED–HIGH, measured)

Ionic **does** code-split (routes.tsx uses `React.lazy` for
PropertyDetailsPage/PublicProfilePage/HostBookingsPage/AboutPage/ContactPage/
NotFoundPage), but `dist/index.html` `modulepreload`s a large set, so initial
load is still heavy. Summing every `assets/*.js|css` referenced by `index.html`
(raw | gzip, from `stat` + `gzip -c`):

```
1088384  215704  assets/dist-BEU8j_vc.js
 641926  187372  assets/index-DN1D9BO9.js
 311408   48144  assets/index-C1sFzwkZ.css
  56925   20953  assets/EmptyState-BgcVGh5g.js
  40736   11996  assets/icons-FK4m9oH6.js
  … (13 smaller preloaded chunks) …
TOTAL  2220137  516057   (raw | gzip)
```

**Correction to `ROADMAP.md:190`:** the 1,088,384 B chunk is **not** Leaflet. It
contains **zero** leaflet/`LatLng`/`_leaflet_id`/`1.9.4` markers and 10,377
`ion` markers — it is the **Ionic framework** chunk. Leaflet 1.9.4 is inside the
**main** `index-DN1D9BO9.js` (642 kB; `LatLng:86`, `1.9.4:1`). Both are loaded
app-wide; the conclusion (heavy app-wide payload) stands, the attribution does
not.

### 5. Favicon and logo are oversized PNGs (MED, measured)

```
favicon.jpeg   PNG 985 x 688  RGB   → 405,810 B   (served as the site favicon)
logo.png       PNG 905 x 541  RGBA  → 250,627 B
```

`index.html:5` declares the favicon as `type="image/svg+xml"` while the file is
PNG (correct MIME shown above). A favicon is rendered at 16–64 px; a 985×688,
396 KB raster is ~1000× the needed pixels. `logo.png` is likewise displayed far
smaller than 905×541 (`AboutUsPage.jsx:16`, `ContactUsPage.jsx:48`).

### 6. Missing DB indexes on listing filter columns (MED, structural)

Migrations create only the PK and the `user_id` FK:

```
$ mysql … "SELECT INDEX_NAME, SEQ_IN_INDEX, COLUMN_NAME FROM information_schema.statistics WHERE table_name='sales'"
PRIMARY               1  id       (unique)
sales_user_id_foreign 1  user_id
# identical shape for rent_personals and rent_businesses
```

So `sales` (`…create_sales_table.php:12-28`), `rent_personals` and
`rent_businesses` have **no** index on the column each listing endpoint filters
on (`FiltersListings.php:33-37`): `sales.type`; `rent_personals.rental_duration`;
`rent_businesses.rental_duration`. The sort is `latest('id')`
(`FiltersListings.php:43,56`).

EXPLAIN (real MySQL, `ard-w-aqar`):

```
EXPLAIN SELECT * FROM sales WHERE type='apartment' ORDER BY id DESC LIMIT 12;
 type=index  possible_keys=NULL  key=PRIMARY  rows=12  filtered=33.33
 Extra: Using where; Backward index scan

EXPLAIN SELECT * FROM rent_personals WHERE rental_duration='short_term' ORDER BY id DESC LIMIT 12;
 type=index  possible_keys=NULL  key=PRIMARY  rows=12  filtered=10.00
 Extra: Using where; Backward index scan
```

`possible_keys=NULL` confirms no index is even considered; MySQL walks the PK and
filters. **At 26 rows this is free** — I am not claiming a measured speedup. The
structural fix, if/when the tables grow, is a **composite** `(type, id)` /
`(rental_duration, id)` so the same index serves both the filter and the
`ORDER BY id DESC`, not a single-column index.

**Important correction:** `ROADMAP.md:188` lists `name`/`location` among the
missing indexes. The search is `WHERE name LIKE '%…%' OR location LIKE '%…%'`
(`FiltersListings.php:35-40`). A left-anchored wildcard cannot use a B-tree
index, so adding these would be **pure write overhead** (EXPLAIN: `key=PRIMARY`,
`filtered=20.99` even with the search). Do not add them; the search needs a
different mechanism (full-text, or prefix-only matching) if it ever matters.

Also, `ROADMAP.md:188` lists a "bookings composite" index as missing, but it
exists (and is used): `bookings_rent_personal_status_dates_index`
(`2026_09_25_000000_add_booking_overlap_index.php`) plus
`(renter_id,status)` and `(host_id,status)`. That item is **already done**.

### 7. Ratings — recomputed per request, no caching (LOW at current scale, structural)

No caching exists for ratings. `grep -rn "Cache::" app/` returns only
`app/Services/SocialAuth/Jwks.php:48,52,105` — nothing for ratings. Cache store is
`CACHE_STORE=database` with the cache table present
(`0001_01_01_000001_create_cache_table.php`), so the mechanism exists but is
unused.

Aggregates are rebuilt every request:

- Listing grid: `RentPersonal.php:119-125` (`withAvg` ×2 + `withCount`) attaches
  three correlated subqueries to the listing `SELECT`.
- `RatingController::forListing` (140-175) runs a paginated query **and** a
  separate `AVG/AVG/COUNT` query; `forHost` (182-211) likewise.

Measured query log (Laravel `DB::enableQueryLog()`, warm, current 26-row data):

```
rent-personal index: 6 queries, 12.65ms total DB
  4.62ms  select count(*) as `aggregate` from `rent_personals`
  2.64ms  select `rent_personals`.*, (select avg(rating) …), (select avg…), (select count…)
  1.05ms  select * from `users` where id in (…)
  2.33ms  select * from `property_photos` where …
  0.89ms  select * from `property_photos` where is_primary …
  1.12ms  select * from `property_amenities` where …

ratings forListing: 5 queries, 10.34ms total DB
  1.07ms  select count(*) from `ratings` …
  0.99ms  select * from `ratings` … order by created_at desc limit 10
  1.03ms  select AVG(listing_rating), AVG(host_rating), COUNT(*) from `ratings` …
```

The ratings indexes the roadmap might worry about **already exist and are used**
(EXPLAIN `ratings_rateable_type_rateable_id_index` rows=3;
`ratings_host_id_index` rows=1). The cost is not a scan, it is *doing the same
aggregate fresh on every hit*. At 41 ratings the HTTP endpoint is 22–40 ms and
DB time is ~10 ms; caching would be unmeasurable here. This is a **scaling**
item, not a current bottleneck. If pursued, invalidate on rating
store/update/destroy (`RatingController::store/update/destroy`) — staleness on a
public rating aggregate is user-visible, so the invalidation path is the real
work, not the `Cache::remember`.

### 8. Lazy-loading gaps (LOW, measured)

`loading="lazy"` is set on **2** of 21 react `<img>`
(`PropertyCard.jsx:237,247`) and **2** of 10 ionic `<img>`
(`PhotoGallery.tsx:392`, `PropertyCard.tsx:225`). Everything else loads eagerly.
Low value until the images themselves are compressed.

---

## Ranked by impact / effort (what to do next)

| Rank | Item | Impact | Effort | Why this order |
|------|------|--------|--------|----------------|
| 1 | Compress/replace hero video (#1) | **Very high** (18.7 MiB off the landing page) | Low–Med (re-encode; add poster + defer autoplay) | One asset, largest transfer, no code risk. Measure with the same `curl -w %{size_download}`. |
| 2 | Fix `about-mission` path **and** compress (#3) | High (4.2 MB) | Low (path + WebP/AVIF conversion) | Must be one change; path fix alone regresses the page. |
| 3 | Web route code-splitting (#2) | High (cut initial JS from 941 kB to a shell + per-route chunks) | Med (convert 28 static imports to `React.lazy` + `Suspense`) | Biggest web-vitals lever after the video; touches routing so needs the wiring check (`scripts/verify-page-wiring.mjs`). |
| 4 | Favicon + logo downsize (#5) | Med (≈640 KB, 3 files) | Low (regenerate at real display sizes) | Cheap, safe, visible on every page. |
| 5 | Ionic: trim initial `modulepreload` / split Ionic overlay chunk (#4) | Med | Med (needs Vite chunk tuning; verify no route breaks) | Real but fiddly; validate per-route with the build report. |
| 6 | DB indexes `(type,id)` / `(rental_duration,id)` (#6) | Low **now**, grows with data | Low | Not measurable at 26 rows. Add with a migration when data justifies it; **skip `name`/`location`.** |
| 7 | Ratings caching (#7) | Low now | Med (invalidation correctness) | Defer; correctness liability outweighs an unmeasurable gain today. |
| 8 | Lazy-load pass (#8) | Low | Low | Do alongside #3/#5, not on its own. |

## Not measured / deliberately out of scope

- **`ROADMAP.md:189` MED items** (double-fetch on filter change, per-render
  `JSON.parse(localStorage)`): **not re-measured here.** I did not instrument a
  render or a filter interaction, so I make no claim about them. If they are to
  be actioned, they need React Profiler / network-panel numbers first.
- **Real-world network timings** (3G/4G, cold cache): all numbers above are
  local, warm, and size-based. Bytes are network-independent and are the right
  baseline metric for the asset work; add Lighthouse/WebPageTest before
  claiming a user-perceived gain.
- **Post-change gains:** none are claimed. Every "impact" above is a size delta
  or a structural argument, not a measured speedup.

## Verification after optimising (for the "after" run)

- Re-run `npm run build` in both apps; diff the chunk table and `find … -name
  '*.js' | wc -l` (web should go from 1 chunk to many).
- Re-run `curl -s -o /dev/null -w '%{size_download}' -D -` against the hero and
  images on the built `dist/` served statically.
- Re-run the `DB::enableQueryLog()` snippet above for query **count** (not just
  ms) before/after any caching/index change.
- Confirm behaviour is unchanged: re-run `node scripts/verify-page-wiring.mjs`
  and the backend suite (`php artisan test`) after the code-splitting/index work.
