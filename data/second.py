"""Asks a second, independent list of places (Overture Maps: Meta, Microsoft, Foursquare and others, free and open) whether it knows our places too.

It never adds a place and never changes one. It only
  marks a place that the second list has under the same name within about 200 metres: "s": 1
  takes out a place that the second list calls closed

Tried on 25 December 2026: the second list knew 84 % of the 198 places that had been checked on official pages, and 40 % of all others.

usage: python second.py venues.json cache_dir
"""
import collections
import difflib
import json
import math
import pathlib
import re
import sys
import urllib.request

import duckdb

BUCKET = "https://overturemaps-us-west-2.s3.amazonaws.com/"
# Words that say what a place is, not which one.
COMMON = {"the", "hotel", "restaurant", "and", "mall", "cafe", "theatre", "cinemas", "cinema", "shop", "store", "park"}


def words(s):
    w = re.sub(r"[^a-z0-9\u0b80-\u0bff ]", " ", s.lower().replace("'", "").replace("\u2019", "")).split()
    return "".join(x for x in w if x not in COMMON) or "".join(w)


def same(a, b):
    if a == b:
        return 1.0
    if len(a) > 4 and len(b) > 4 and (a in b or b in a):
        return .95
    m = difflib.SequenceMatcher(None, a, b)
    return m.ratio() if m.real_quick_ratio() > .82 and m.quick_ratio() > .82 else 0.0


def metres(a, b, c, d):
    return math.hypot((a - c) * 111_195, (b - d) * 111_195 * math.cos(math.radians(a)))


def fetch(db, source, to):
    """What `places.py` and `fuel.py` need of the second list as well."""
    db.execute(f"""copy (select id, names.primary as n, bbox.ymin as lat, bbox.xmin as lon, confidence as c, operating_status as st, basic_category as kind, taxonomy.primary as fine,
            brand.names.primary as br, phones[1] as q, websites[1] as w, addresses[1].freeform as a, addresses[1].locality as l, sources[1].dataset as ds, sources[1].update_time as u
        from read_parquet('{source}') where bbox.xmin between 76.2 and 80.4 and bbox.ymin between 8.0 and 13.6 and names.primary is not null) to '{to.as_posix()}' (format parquet, compression zstd)""")


def main(path, cache):
    cache = pathlib.Path(cache)
    cache.mkdir(exist_ok=True)
    listing = urllib.request.urlopen(BUCKET + "?list-type=2&prefix=release/&delimiter=/", timeout=60).read().decode()
    release = max(re.findall(r"release/(\d{4}-\d\d-\d\d\.\d+)/", listing))
    kept = cache / f"{release}-2.parquet"
    db = duckdb.connect()
    if not kept.exists():
        db.execute("install httpfs; load httpfs; set s3_region='us-west-2'")
        fetch(db, f"s3://overturemaps-us-west-2/release/{release}/theme=places/type=place/*", kept)
        for f in cache.glob("*.parquet"):
            if f != kept:
                f.unlink()
    venues = json.loads(pathlib.Path(path).read_text("utf-8"))
    cells = {(int(v["lat"] * 500) + i, int(v["lon"] * 500) + j) for v in venues for i in (-1, 0, 1) for j in (-1, 0, 1)}
    near = collections.defaultdict(list)
    all_of_them = db.execute(f"select n, lat, lon, c, st from read_parquet('{kept.as_posix()}')").fetchall()
    for n, lat, lon, c, st in all_of_them:
        k = (int(lat * 500), int(lon * 500))
        if k in cells:
            near[k].append((words(n), lat, lon, c or 0, st))
    if len(all_of_them) < 300_000:
        sys.exit(f"the second list has only {len(all_of_them)} places here")

    out, closed = [], []
    for v in venues:
        me, best = words(v["n"]), (0, None)
        y, x = int(v["lat"] * 500), int(v["lon"] * 500)
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                for q in near.get((y + i, x + j), ()):
                    s = same(me, q[0])
                    if s > best[0] and metres(v["lat"], v["lon"], q[1], q[2]) < 220:
                        best = (s, q)
        s, q = best
        if s >= .95 and q[4] in ("permanently_closed", "temporarily_closed"):
            closed.append(v["n"])
            continue
        if s >= .82 and q[3] >= .4:
            v["s"] = 1
        out.append(v)
    pathlib.Path(path).write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), "utf-8", newline="\n")
    checked = [v for v in out if "t" in v]
    print(f"second list {release}: {len(all_of_them)} places. It knows {sum('s' in v for v in out)} of our {len(out)}, "
          f"and {sum('s' in v for v in checked)} of the {len(checked)} checked ones. Closed and taken out: {closed}")


if __name__ == "__main__":
    main(*sys.argv[1:])
