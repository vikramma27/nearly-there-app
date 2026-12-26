"""Reads named meeting places in Tamil Nadu from an OpenStreetMap extract. Nothing is added or guessed:
a field that OpenStreetMap does not have stays out of the file, and the app shows it as "unverified".

It writes venues.json, what the map says besides (more.json: phone, kitchen, entrance fee) and the petrol stations of the map (pumps.json).

usage: python venues.py venues.osm.pbf state.geojson out_dir
"""
import collections
import datetime
import json
import re
import sys

import osmium
from shapely.geometry import Point, Polygon, shape
from shapely.prepared import prep

import details

SHOPPING = {"department_store", "clothes", "books", "electronics", "shoes", "jewelry", "gift", "toys", "sports"}
# Launch cities: middle and half-size in degrees, only used to count.
CITIES = {"Chennai": (13.05, 80.22, .17), "Coimbatore": (11.01, 76.97, .13), "Madurai": (9.92, 78.12, .11),
          "Tiruchirappalli": (10.80, 78.69, .11), "Salem": (11.66, 78.14, .10)}
CLOSED = ("disused", "abandoned", "demolished", "was", "removed", "razed", "construction", "proposed")


def category(t):
    a, s = t.get("amenity"), t.get("shop")
    if a in ("cinema", "theatre"):
        return "theatre"
    if s == "mall":
        return "mall"
    if a in ("restaurant", "food_court", "fast_food"):
        return "restaurant"
    if a == "cafe":
        return "cafe"
    if t.get("tourism") == "hotel":
        return "hotel"
    if t.get("natural") == "beach":
        return "beach"
    if t.get("leisure") in ("park", "garden") and t.get("access") not in ("private", "no"):
        return "park"
    if s in SHOPPING or a == "marketplace":
        return "shopping"
    return None


def last_seen(t, edited):
    """The month in which someone last touched this entry or wrote that they had been there."""
    days = [f"{edited:%Y-%m}"] if edited and edited.year > 2004 else []
    days += [t[k][:7] for k in ("check_date", "survey:date", "check_date:opening_hours") if re.match(r"20\d\d-\d\d", t.get(k, ""))]
    today = f"{datetime.date.today():%Y-%m}"
    return max((d for d in days if d <= today), default=None)


def venue(kind, oid, t, lat, lon, pin, edited):
    v = {"id": f"{kind}{oid}", "c": category(t), "n": t.get("name:en") or t.get("name"),
         "lat": round(lat, 6), "lon": round(lon, 6), "pin": pin}
    ta = t.get("name:ta") or next((x for x in (t.get("name"),) if x and any("\u0b80" <= ch <= "\u0bff" for ch in x)), None)
    street = " ".join(x for x in (t.get("addr:housenumber"), t.get("addr:street")) if x)
    address = ", ".join(x for x in (street, t.get("addr:suburb"), t.get("addr:city")) if x)
    for key, value in (("ta", ta), ("h", t.get("opening_hours")), ("a", address), ("w", t.get("website") or t.get("contact:website")),
                       ("b", t.get("brand")), ("wc", t.get("wheelchair")), ("e", last_seen(t, edited))):
        if value:
            v[key] = value
    return v


def more(t):
    """What the map knows besides. Only the new list of places has it."""
    m = {"q": details.phone(t.get("phone"), t.get("contact:phone"), t.get("mobile"), t.get("contact:mobile")), "k": details.kitchen(t.get("cuisine"))}
    veg = t.get("diet:vegetarian"), t.get("cuisine", "")
    m["g"] = 2 if veg[0] == "only" else 1 if veg[0] == "yes" or "vegetarian" in veg[1] else None
    fee = t.get("fee", "").strip().lower()
    charge = t.get("charge") or (t.get("fee") if re.search(r"\d", fee) else None)
    m["f"] = 0 if fee == "no" else 1 if fee == "yes" or charge else None
    m["fc"] = charge[:60] if charge else None
    return {k: v for k, v in m.items() if v is not None}


def pump(kind, oid, t, lat, lon, edited):
    v = {"id": f"f{kind}{oid}", "n": t.get("name:en") or t.get("name") or "", "b": t.get("brand") or t.get("operator") or "", "lat": round(lat, 6), "lon": round(lon, 6),
         "ta": t.get("name:ta"), "h": t.get("opening_hours"), "q": details.phone(t.get("phone"), t.get("contact:phone")), "a": details.address(" ".join(x for x in (t.get("addr:housenumber"), t.get("addr:street")) if x), t.get("addr:suburb") or t.get("addr:city")),
         "e": last_seen(t, edited)}
    return {k: x for k, x in v.items() if x or k in ("n", "b")}


def sells_fuel(t):
    """Petrol or diesel for everyone: no pumps of firms, no stations that have only gas."""
    if t.get("amenity") != "fuel" or t.get("access") in ("private", "no", "permit") or any(k.split(":")[0] in CLOSED for k in t) or t.get("opening_hours") in ("closed", "off"):
        return False
    said = {k: x for k, x in t.items() if k.startswith("fuel:")}
    liquid = [x for k, x in said.items() if re.match(r"fuel:(octane|diesel|petrol|gasoline|e5|e10|e20|GTL|HGV)", k)]
    if said and "yes" not in liquid and any(x == "yes" for x in said.values()):
        return False
    who = f"{t.get('name', '')} {t.get('brand', '')} {t.get('operator', '')}"
    return "yes" in liquid or not re.search(r"(?i)\b(lpg|cng|gas|totalenergies|total energies|private)\b", who) or bool(re.search(r"(?i)petrol|diesel|fuel", who))


def main(src, border, out):
    state = shape(json.load(open(border))["features"][0]["geometry"])
    inside = prep(state)
    doors = {}
    for n in osmium.FileProcessor(src, osmium.osm.NODE):
        if "entrance" in n.tags:
            doors[n.id] = (2 if n.tags["entrance"] == "main" else 1, n.location.lat, n.location.lon)

    found, skipped, besides, pumps = [], collections.Counter(), {}, []
    for o in osmium.FileProcessor(src).with_areas():
        t = {k.k: k.v for k in o.tags}
        if sells_fuel(t):
            if o.is_node():
                pumps.append(pump("n", o.id, t, o.location.lat, o.location.lon, o.timestamp))
            elif o.is_area():
                p = Polygon([(n.lon, n.lat) for r in list(o.outer_rings())[:1] for n in r]).buffer(0).representative_point()
                pumps.append(pump("w" if o.from_way() else "r", o.orig_id(), t, p.y, p.x, o.timestamp))
        if not category(t):
            continue
        if not t.get("name"):
            skipped["no name"] += 1
            continue
        if any(k.split(":")[0] in CLOSED for k in t) or t.get("opening_hours") in ("closed", "off"):
            skipped["closed"] += 1
            continue
        if o.is_node():
            found.append(venue("n", o.id, t, o.location.lat, o.location.lon, "point", o.timestamp))
        elif o.is_area():
            best, ring = None, []
            for outer in o.outer_rings():
                for n in outer:
                    ring.append((n.lon, n.lat))
                    if n.ref in doors and (best is None or doors[n.ref][0] > best[0]):
                        best = doors[n.ref]
                break
            if best:
                lat, lon, pin = best[1], best[2], "entrance"
            else:
                p = Polygon(ring).buffer(0).representative_point()
                lat, lon, pin = p.y, p.x, "middle"
            found.append(venue("w" if o.from_way() else "r", o.orig_id(), t, lat, lon, pin, o.timestamp))

        besides[found[-1]["id"]] = more(t)

    # The same place is often drawn twice, as a point and as a building.
    seen, kept = {}, []
    order = {"entrance": 0, "point": 1, "middle": 2}
    for v in sorted(found, key=lambda v: (order[v["pin"]], -len(v), v["id"])):
        if not inside.contains(Point(v["lon"], v["lat"])):
            skipped["outside the state"] += 1
            continue
        key = (v["c"], "".join(ch for ch in v["n"].lower() if ch.isalnum()))
        if any(abs(v["lat"] - a) < .0015 and abs(v["lon"] - b) < .0015 for a, b in seen.get(key, ())):
            skipped["drawn twice"] += 1
            continue
        seen.setdefault(key, []).append((v["lat"], v["lon"]))
        kept.append(v)
    kept.sort(key=lambda v: (v["lat"], v["lon"], v["id"]))
    with open(f"{out}/venues.json", "w", encoding="utf-8") as f:
        json.dump(kept, f, ensure_ascii=False, separators=(",", ":"))

    ids = {v["id"] for v in kept}
    for name, x in (("more", {k: m for k, m in besides.items() if m and k in ids}), ("pumps", [p for p in pumps if inside.contains(Point(p["lon"], p["lat"]))])):
        with open(f"{out}/{name}.json", "w", encoding="utf-8") as f:
            json.dump(x, f, ensure_ascii=False, separators=(",", ":"))
        print(name, len(x))

    names = ["theatre", "mall", "shopping", "restaurant", "cafe", "hotel", "beach", "park"]
    print("| Area | " + " | ".join(names) + " | all | with hours | Tamil name |\n|---|" + "---|" * (len(names) + 3))
    for area, box in [("Tamil Nadu", None), *CITIES.items()]:
        some = [v for v in kept if box is None or abs(v["lat"] - box[0]) < box[2] and abs(v["lon"] - box[1]) < box[2]]
        n = collections.Counter(v["c"] for v in some)
        print(f"| {area} | " + " | ".join(str(n[c]) for c in names) + f" | {len(some)} | {sum('h' in v for v in some)} | {sum('ta' in v for v in some)} |")
    print("\nLeft out:", dict(skipped), "\n\nPins:", dict(collections.Counter(v["pin"] for v in kept)))


if __name__ == "__main__":
    main(*sys.argv[1:])
