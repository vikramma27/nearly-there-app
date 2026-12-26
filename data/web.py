"""Reads the places' own websites, as a polite visitor: only pages that the site's robots.txt allows, one page for a place, not more than one
request in a second for one server, a true name, and not again for two weeks. It keeps only the small part that websites write for search engines
(schema.org): opening hours, prices, telephone number, kitchen, position. No portals, no social networks (details.py knows them).

What it should read is in todo.json, which places.py wrote the last time. What it found is in pages.json.

usage: python web.py web_dir [seconds]
"""
import collections
import concurrent.futures as cf
import datetime
import json
import os
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser

from details import FOREIGN

UA = "NearlyThere-places/1.0 (+https://vikramma27.github.io/nearly-there-app/)"
AGAIN = {"ok": 14, "refused": 45, "none": 7, "moved": 45}  # days until the next visit
KEYS = {"openingHours": "oh", "openingHoursSpecification": "os", "priceRange": "pr", "telephone": "q", "servesCuisine": "k"}
NO_PLACE = {"product", "offer", "organization", "corporation", "website", "webpage", "person", "event", "aggregateoffer", "contactpoint"}


class Moved(Exception):
    pass


class Stay(urllib.request.HTTPRedirectHandler):
    """Follows a website to its own https or www address, but not to somebody else."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        a, b = ((urllib.parse.urlsplit(u).hostname or "").removeprefix("www.") for u in (req.full_url, newurl))
        if a != b:
            raise Moved(b)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


opener = urllib.request.build_opener(Stay)


def get(url, most=700_000):
    with opener.open(urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,*/*;q=.5"}), timeout=8) as r:
        return r.read(most).decode("utf-8", "ignore")


def walk(o):
    if isinstance(o, dict):
        yield o
        o = list(o.values())
    if isinstance(o, list):
        for x in o:
            yield from walk(x)


def found(html):
    """The pieces of schema.org about places, as they are. places.py reads them."""
    out = []
    for m in re.findall(r"(?is)<script[^>]*application/ld\+json[^>]*>(.*?)</script>", html)[:12]:
        try:
            j = json.loads(re.sub(r"[\x00-\x1f]", " ", m.strip().rstrip(";")))
        except ValueError:
            continue
        for o in walk(j):
            kind = {str(t).lower() for t in (o["@type"] if isinstance(o.get("@type"), list) else [o.get("@type")])}
            if kind & NO_PLACE:
                continue
            x = {short: o[k] for k, short in KEYS.items() if o.get(k) and len(json.dumps(o[k])) < 4000}
            g = o.get("geo")
            try:
                at = [round(float(g["latitude"]), 5), round(float(g["longitude"]), 5)] if isinstance(g, dict) else None
            except (KeyError, TypeError, ValueError):
                at = None
            if at:
                x["at"] = at
            if x and (len(x) > 1 or not {"q", "at"} >= set(x)) and x not in out:
                out.append(x)
    return out[:10]


def main(web, seconds="100"):
    web, end, today = pathlib.Path(web), time.time() + float(seconds), datetime.date.today()
    path = web / "pages.json"
    pages = json.loads(path.read_text("utf-8")) if path.exists() else {}
    todo = json.loads((web / "todo.json").read_text("utf-8")) if (web / "todo.json").exists() else []
    seen, hosts = set(), collections.defaultdict(list)
    for url, kind, has_hours in todo:
        old = pages.get(url)
        if url in seen or old and (today - datetime.date.fromisoformat(old["d"])).days < AGAIN[old["s"]]:
            continue
        seen.add(url)
        host = urllib.parse.urlsplit(url).netloc
        if not FOREIGN.search(host.removeprefix("www.")):
            hosts[host].append((old is not None, has_hours, url))
    # Never seen before and without hours first.
    order = sorted(hosts, key=lambda h: min(hosts[h]))

    def visit(host):
        done, robots, last, wait = [], None, 0, 1.0
        for _, _, url in sorted(hosts[host])[:40]:
            if time.time() > end - 10:
                break
            r = {"d": f"{today}", "s": "none"}
            try:
                if robots is None:
                    robots = urllib.robotparser.RobotFileParser()
                    try:
                        robots.parse(get(f"{urllib.parse.urlsplit(url).scheme}://{host}/robots.txt", 60_000).splitlines())
                    except urllib.error.HTTPError as e:
                        robots.allow_all, robots.disallow_all = e.code not in (401, 403, 429) and e.code < 500, e.code in (401, 403, 429) or e.code >= 500
                    except Moved:
                        robots.allow_all = True  # the website itself will say where it has gone
                    last, wait = time.time(), max(1.0, float(robots.crawl_delay(UA) or 1))
                if not robots.can_fetch(UA, url):
                    r["s"] = "refused"
                elif wait > 15:
                    r["s"] = "refused"
                else:
                    time.sleep(max(0, last + wait - time.time()))
                    last = time.time()
                    html = get(url)
                    r["s"], x = "ok", found(html)
                    if x:
                        r["x"] = x
                    two = re.search(r"(?i)(?:cost|average|price|meal)[^<>₹]{0,40}for (?:two|2)[^<>]{0,30}?(?:₹|rs\.?|inr)\s*[\d,]{3,6}", html)
                    if two:
                        r["two"] = two.group(0)[-60:]
            except Moved:
                r["s"] = "moved"
            except Exception as e:  # whatever a foreign server does, it must not stop the others
                r["s"] = "refused" if isinstance(e, urllib.error.HTTPError) and e.code in (401, 403, 429) else "none"
                if robots is None or r["s"] == "none" and not isinstance(e, urllib.error.HTTPError):
                    done += [(u, dict(r)) for _, _, u in sorted(hosts[host])[:40] if u not in dict(done)]
                    break
            done.append((url, r))
        return done

    n, ex = collections.Counter(), cf.ThreadPoolExecutor(64)
    jobs = [ex.submit(visit, h) for h in order]
    for f in cf.as_completed(jobs, timeout=float(seconds) + 60):
        for url, r in f.result():
            old = pages.get(url)
            if r["s"] == "none" and old and old["s"] == "ok" and (today - datetime.date.fromisoformat(old["d"])).days < 45:
                n["no answer, the old one stays"] += 1
                continue
            pages[url] = r
            n[r["s"]] += 1
    wanted = {u for u, _, _ in todo}
    pages = {u: r for u, r in sorted(pages.items()) if u in wanted}
    path.write_text(json.dumps(pages, ensure_ascii=False, separators=(",", ":")), "utf-8", newline="\n")
    print(f"{len(seen)} pages were due: {dict(n)}. Known now: {len(pages)}, of these with something to read {sum('x' in r for r in pages.values())}")
    sys.stdout.flush()
    os._exit(0)


if __name__ == "__main__":
    main(*sys.argv[1:])
