"""Compares the new data with the published data. A map that anyone may edit can be damaged by anyone, so a sudden big change is not published.

usage: python gate.py new_dir old_dir      (old_dir may be empty the first time)
"""
import collections
import gzip
import json
import pathlib
import re
import struct
import sys

# What may be lost or gained between two versions, in percent. Two hours never change more than a small part of this.
LIMITS = {"places": (4, 15), "checked": (10, 60), "known to the second list": (12, 40), "points": (1, 5), "roads": (1, 5), "main points": (1, 5), "main roads": (1, 5), "squares": (.5, 3), "road bytes": (2, 6),
          "theatre": (12, 40), "mall": (12, 40), "shopping": (8, 40), "restaurant": (6, 30), "cafe": (8, 40), "hotel": (6, 30), "beach": (12, 40), "park": (8, 40)}
# The big list and the petrol stations. They have several sources, and one of them comes only once a month, so more may change at once.
# If one of these is out of bounds, only these two files stay as they were.
BIG = {"in the big list": (6, 25), "only in other lists": (25, 60), "with hours": (15, 100), "with telephone": (15, 60), "with a website": (15, 60), "petrol stations": (6, 25)}
BIG_LEAST = {"in the big list": 9500, "only in other lists": 1800, "with hours": 800, "with telephone": 3500, "with a website": 1500, "petrol stations": 2900}
LEAST = {"places": 6500, "points": 1_000_000, "roads": 1_200_000, "main points": 200_000, "squares": 1100, "checked": 150, "known to the second list": 2000}


def count(d):
    d = pathlib.Path(d)
    if not (d / "venues.json").exists():
        return None
    v = json.loads((d / "venues.json").read_text("utf-8"))
    for x in v:
        if not (8 < x["lat"] < 13.7 and 76.1 < x["lon"] < 80.5 and x["n"].strip() and x["id"]):
            sys.exit(f"not a place: {x}")
    if len({x["id"] for x in v}) != len(v):
        sys.exit("a place is in the list twice")
    out = {"places": len(v), "checked": sum("t" in x for x in v), "known to the second list": sum("s" in x for x in v), **collections.Counter(x["c"] for x in v)}
    for name, prefix in (("roads-all.ntr", ""), ("roads-main.ntr", "main ")):
        with gzip.open(d / name) as f:
            magic, points, roads = struct.unpack("<4sII", f.read(12))
        assert magic == b"NTR1", name
        out[prefix + "points"], out[prefix + "roads"] = points, roads
    with open(d / "guide.ntr", "rb") as f:
        magic, n = struct.unpack("<4sI", f.read(8))
        assert magic == b"NTG1"
        out["squares"] = n
        out["road bytes"] = sum(struct.unpack("<hhIII", f.read(16))[4] for _ in range(n))
    return out


def big(d):
    """The same for places.json and fuel.json. None when they are not there."""
    d = pathlib.Path(d)
    if not all((d / f"{k}.json").exists() for k in ("venues", "places", "fuel")):
        return None
    v, p, f = (json.loads((d / f"{k}.json").read_text("utf-8")) for k in ("venues", "places", "fuel"))
    for x in p + f:
        if not (8 < x["lat"] < 13.7 and 76.1 < x["lon"] < 80.5 and x["n"].strip() and re.fullmatch("[a-z][0-9a-z]{1,23}", x["id"])):
            raise ValueError(f"not a place: {x}")
    if len({x["id"] for x in p}) != len(p) or len({x["id"] for x in f}) != len(f):
        raise ValueError("something is in a list twice")
    # Only the doubles and the nameless ones are left out (tidy in places.py), about 75 of 7,454.
    gone = len({x["id"] for x in v} - {x["id"] for x in p})
    if gone > len(v) * .02:
        raise ValueError(f"{gone} places of venues.json are missing in places.json")
    has = lambda k: sum(k in x for x in p)
    return {"in the big list": len(p), "only in other lists": has("o"), "with hours": has("h"), "with telephone": has("q"), "with a website": has("w"), "petrol stations": len(f)}


def main(new, old):
    a, b, bad = count(old), count(new), []
    print("| What | published | new | change |\n|---|---|---|---|")
    for k, n in b.items():
        was = a.get(k) if a else None
        change = (n - was) / was * 100 if was else 0
        down, up = LIMITS[k]
        # A handful of places is no damage, however large its share.
        if was and not -down <= change <= up and abs(n - was) > 8 or n < LEAST.get(k, 0):
            bad.append(k)
        print(f"| {k} | {was if was is not None else ''} | {n} | {change:+.2f} %{' **too much**' if k in bad else ''} |")
    try:
        a, b, wrong = big(old), big(new), []
        for k, n in (b or {}).items():
            was = a.get(k) if a else None
            change, (down, up) = (n - was) / was * 100 if was else 0, BIG[k]
            if was and not -down <= change <= up or n < BIG_LEAST[k]:
                wrong.append(k)
            print(f"| {k} | {was if was is not None else ''} | {n} | {change:+.2f} %{' **too much**' if k in wrong else ''} |")
        if b is None:
            wrong = ["not built"]
    except (ValueError, KeyError) as e:
        wrong = [str(e)]
    if wrong:
        print(f"\n**The big list and the petrol stations stay as they were: {wrong}**\n")
        for k in ("places", "fuel"):
            pathlib.Path(new, f"{k}.json").unlink(missing_ok=True)
    if bad:
        sys.exit(f"Not published: {bad}. If the change is right, run the workflow by hand after looking at it, with new limits in gate.py.")


if __name__ == "__main__":
    main(*sys.argv[1:])
