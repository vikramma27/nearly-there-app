"""Names of streets and quarters with where they are. With them `extra.py` checks whether a place from another list really lies where its address says.

usage: python streets.py ways.pbf spots.pbf streets.json.gz

ways.pbf holds named highways, spots.pbf the points of quarters, villages and towns.
"""
import collections
import gzip
import json
import math
import re
import sys

SHORT = {"rd": "road", "raod": "road", "roa": "road", "st": "street", "str": "street", "ave": "avenue", "av": "avenue", "hwy": "highway", "ln": "lane", "extn": "extension", "ext": "extension", "ngr": "nagar",
         "jn": "junction", "jct": "junction", "opp": "", "nr": "", "near": "", "no": "", "the": "", "main": "", "salai": "road", "1st": "first", "2nd": "second", "3rd": "third", "4th": "fourth", "ii": "second", "i": "first", "iii": "third"}


def plain(s):
    """One spelling for a street: "100 Feet Rd." and "100 feet road" are the same."""
    s = re.sub(r"(?<=\b[a-z])\.(?=[a-z]\b)", "", s.lower().replace("'", "").replace("\u2019", ""))
    return "".join(SHORT.get(w, w) for w in re.sub(r"[^a-z0-9\u0b80-\u0bff ]", " ", s).split())


# How far from its point a quarter, village or town may reach, in metres.
REACH = {"suburb": 1800, "quarter": 1500, "neighbourhood": 1000, "locality": 1000, "hamlet": 1200, "village": 1800, "town": 2500}


def main(ways, spots, out):
    import osmium
    streets, areas = collections.defaultdict(set), []
    for w in osmium.FileProcessor(ways).with_locations():
        if not w.is_way():
            continue
        names = {plain(w.tags[k]) for k in ("name", "name:en", "alt_name", "old_name") if k in w.tags}
        last = None
        points = []
        for n in w.nodes:
            if not n.location.valid():
                continue
            p = (n.location.lat, n.location.lon)
            if last:
                far = math.hypot(p[0] - last[0], p[1] - last[1])
                for i in range(1, int(far / .0015) + 1):  # about every 160 metres
                    points.append((last[0] + (p[0] - last[0]) * i * .0015 / far, last[1] + (p[1] - last[1]) * i * .0015 / far))
            points.append(p)
            last = p
        for n in names:
            if len(n) >= 6:
                streets[n] |= {(round(a * 1000), round(b * 1000)) for a, b in points}
    for n in osmium.FileProcessor(spots):
        kind = n.tags.get("place")
        if n.is_node() and kind in REACH:
            for name in {plain(n.tags[k]) for k in ("name", "name:en", "alt_name") if k in n.tags}:
                if len(name) >= 4:
                    areas.append([name, round(n.location.lat, 4), round(n.location.lon, 4), REACH[kind]])
    b = json.dumps({"streets": {k: sorted(v) for k, v in sorted(streets.items())}, "areas": areas}, ensure_ascii=False, separators=(",", ":")).encode()
    with gzip.open(out, "wb", 6) as f:
        f.write(b)
    print(f"{len(streets)} names of streets, {len(areas)} of quarters and villages, {len(b) / 1e6:.1f} MB")
    if len(streets) < 5000 or len(areas) < 5000:
        sys.exit("too few names")


if __name__ == "__main__":
    main(*sys.argv[1:])
