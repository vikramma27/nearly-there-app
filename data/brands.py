"""The brands' own shop finders, as All the Places collects them every week (public domain, CC0): opening hours, telephone numbers, exact pins.

A shop finder that suddenly gives nothing, or much less, keeps its last good answer for a while.

usage: python brands.py web_dir
"""
import concurrent.futures as cf
import datetime
import json
import pathlib
import sys
import urllib.request

from places import BRANDS, ONLY_FILL

PETROL = ("shell", "hindustan_petroleum_in")
BOX = (76.1, 8.0, 80.5, 13.7)
KEEP = 60  # days that an old answer may stand in for a broken shop finder


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "NearlyThere-places/1.0"}), timeout=60).read()


def main(web):
    path = pathlib.Path(web, "brands.json")
    old = json.loads(path.read_text("utf-8")) if path.exists() else {"run": "", "spiders": {}}
    j = json.loads(get("https://data.alltheplaces.xyz/runs/latest.json"))
    if j["run_id"] == old["run"]:
        print("nothing new since", j["run_id"])
        return
    base, day, today = j["output_url"].rsplit("/", 1)[0], j["run_id"][:10], datetime.date.today()

    def one(name):
        try:
            g = json.loads(get(f"{base}/output/{name}.geojson"))
        except (OSError, ValueError) as e:
            return name, None, str(e)[:60]
        out = []
        for f in g.get("features", []):
            c = (f.get("geometry") or {}).get("coordinates")
            if c and isinstance(c[0], (int, float)) and BOX[0] < c[0] < BOX[2] and BOX[1] < c[1] < BOX[3]:
                p = {k: v for k, v in f["properties"].items() if isinstance(v, str) and v and (k in ("name", "brand", "branch", "ref", "phone", "website", "opening_hours") or k in ("addr:full", "addr:street_address", "addr:city"))}
                out.append({**p, "lat": c[1], "lon": c[0]})
        return name, out, ""

    new = {}
    with cf.ThreadPoolExecutor(8) as ex:
        for name, found, why in ex.map(one, sorted({*BRANDS, *ONLY_FILL, *PETROL})):
            was = old["spiders"].get(name)
            fresh = was and (today - datetime.date.fromisoformat(was["day"])).days <= KEEP
            if fresh and len(found or []) < .6 * len(was["all"]):
                new[name] = was
                print(f"{name}: {why or len(found)}, so the {len(was['all'])} of {was['day']} stay")
            elif found:
                new[name] = {"day": day, "all": found}
                print(f"{name}: {len(found)}, {sum('opening_hours' in p for p in found)} with hours")
            elif why:
                print(f"{name}: {why}")
    path.write_text(json.dumps({"run": j["run_id"], "spiders": new}, ensure_ascii=False, separators=(",", ":")), "utf-8", newline="\n")


if __name__ == "__main__":
    main(*sys.argv[1:])
