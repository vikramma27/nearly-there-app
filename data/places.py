"""Makes the big list of places (places.json) and the petrol stations (fuel.json).

It starts with venues.json, the places of the map, and keeps every one of them. Then it
  adds what the map, the brands' own shop finders, the second list (Overture Maps) and the places' own websites say besides
  adds places that only the second list or a brand's own shop finder knows, and only when there are good reasons to believe in them

Nothing is made up: what nobody says stays out. README.md explains every key.

usage: python places.py out_dir state_dir second_dir web_dir
"""
import collections
import gzip
import hashlib
import json
import math
import pathlib
import re
import sys

import duckdb
from shapely.geometry import Point, shape
from shapely.prepared import prep

import details
import hours
from second import metres, same, words
from streets import plain

CITIES = {"Chennai": (13.05, 80.22, .17), "Coimbatore": (11.01, 76.97, .13), "Madurai": (9.92, 78.12, .11), "Tiruchirappalli": (10.80, 78.69, .11), "Salem": (11.66, 78.14, .10)}

# Kinds of the second list -> our category, kitchen, and how sure the list must be. Below the first number nothing is taken; between the two the
# address must name a street or quarter that really is there.
FOOD, HOTEL, OTHER = (.80, .90), (.90, .95), (.90, .95)
KINDS = {
    "restaurant": ("restaurant", None, FOOD), "indian_restaurant": ("restaurant", "indian", FOOD), "vegetarian_restaurant": ("restaurant", "vegetarian", FOOD), "pizza_restaurant": ("restaurant", "pizza", FOOD),
    "asian_restaurant": ("restaurant", "asian", FOOD), "chinese_restaurant": ("restaurant", "chinese", FOOD), "seafood_restaurant": ("restaurant", "seafood", FOOD), "barbecue_restaurant": ("restaurant", "barbecue", FOOD),
    "burger_restaurant": ("restaurant", "burger", FOOD), "italian_restaurant": ("restaurant", "italian", FOOD), "chicken_restaurant": ("restaurant", "chicken", FOOD), "asian_fusion_restaurant": ("restaurant", "asian", FOOD),
    "theme_restaurant": ("restaurant", None, FOOD), "middle_eastern_restaurant": ("restaurant", "arab", FOOD), "arabian_restaurant": ("restaurant", "arab", FOOD), "buffet_restaurant": ("restaurant", None, FOOD),
    "european_restaurant": ("restaurant", None, FOOD), "mexican_restaurant": ("restaurant", "mexican", FOOD), "thai_restaurant": ("restaurant", "thai", FOOD), "breakfast_and_brunch_restaurant": ("restaurant", "breakfast", FOOD),
    "japanese_restaurant": ("restaurant", "japanese", FOOD), "korean_restaurant": ("restaurant", "korean", FOOD), "lebanese_restaurant": ("restaurant", "arab", FOOD), "steakhouse": ("restaurant", None, FOOD),
    "fast_food_restaurant": ("restaurant", "fast_food", FOOD), "sandwich_shop": ("restaurant", "sandwich", FOOD), "taco_restaurant": ("restaurant", "mexican", FOOD), "diner": ("restaurant", None, FOOD),
    "cafe": ("cafe", None, FOOD), "coffee_shop": ("cafe", "coffee", FOOD), "tea_room": ("cafe", "tea", FOOD), "bubble_tea_shop": ("cafe", "tea", FOOD), "ice_cream_shop": ("cafe", "ice_cream", FOOD), "gelato_shop": ("cafe", "ice_cream", FOOD),
    "frozen_yogurt_shop": ("cafe", "ice_cream", FOOD), "dessert_shop": ("cafe", "dessert", FOOD), "donut_shop": ("cafe", "donut", FOOD), "smoothie_juice_bar": ("cafe", "juice", FOOD),
    "movie_theater": ("theatre", None, (.85, .92)), "theatre_venue": ("theatre", None, OTHER), "shopping_mall": ("mall", None, OTHER), "department_store": ("shopping", None, OTHER),
    "park": ("park", None, OTHER), "beach": ("beach", None, OTHER), "hotel": ("hotel", None, HOTEL), "resort": ("hotel", None, (.95, .97)), "beach_resort": ("hotel", None, (.95, .97)),
}
# No place to meet, or no place at all: services, firms, homes, rooms that are only sold online.
NOT = re.compile(r"(?i)\b(catering|caterers?|enterprises?|agency|agencies|agencys|pvt|private limited|ltd|limited|llp|headquarters|corporate|consult\w*|solutions?|services|traders?|trading|tours?|travels|cabs?|taxi|training|academy|institute|school of|abacus|"
                 r"polytechnic|hospital|clinic|pharmacy|ashram|matrimony|marriage hall|mandapam|event management|photography|recording|manufacturers?|suppliers?|dealers?|distributors?|wholesale|exports?|industries|products|batter|cloud kitchen|central kitchen|"
                 r"food truck|online|delivery|parcel|closed|moved|under construction|coming soon|test|demo|real estate|promoters|builders|properties|parking|toilet|atm|bank limited|gym|fitness|salon|browsing|internet|xerox|net ?cafe|cyber cafe|gaming|wines|tasmac|"
                 r"hostel|water ?park|repair|insurance|office)\b")
NO_HOTEL = re.compile(r"(?i)\b(oyo|spot on|fab ?hotels?|fab ?express|treebo|collection o|capital o|townhouse|zostel|serviced? apartments?|apartments?|home ?stays?|guest ?house|lodge|lodging|boarding|mansion|villas?|cottages?|farm ?(house|stay)|pg|paying guest|rooms?|dormitory|tents?|"
                      r"camping|bars?|mahal|studio|holidays|homes?|stays?|flats?|residences)\b")
# A hotel says so in its name or its address on the web. Without that it may be a firm that owns one.
HOTEL_WORDS = re.compile(r"(?i)hotel|resort|residency|\binns?\b|regency|palace|\bpark\b|grand|suites|towers|international|heritage|plaza|retreat|taj|radisson|novotel|hyatt|hilton|marriott|ramada|accord|westin|leela|itc|ibis|lemon tree|ginger|grt|fortune|sterling|savoy|clarks|keys|royal|beach|bay|castle|manor|haven|comfort")
# What the name of the other kinds must say.
MUST = {"theatre": re.compile(r"(?i)cinema|cineplex|cinepolis|cinemax|theat|talkies|imax|multiplex|\bpvr\b|\binox\b|movie|\bcine"), "mall": re.compile(r"(?i)\bmall\b|galleria|\bplaza\b"),
        "park": re.compile(r"(?i)\b(park|parks|garden|gardens|poonga)$"), "beach": re.compile(r"(?i)\bbeach$")}
MUST_NOT = {"theatre": re.compile(r"(?i)ice ?cream|\bmall\b|service|road|arts|operation"), "mall": re.compile(r"(?i)food court|tyres|gadgets"), "park": re.compile(r"(?i)techno|\btech\b|\bit\b|business|kids|hotel|infotech|sez|logistic|industrial|trailer|office"), "beach": re.compile(r"(?i)resort|hotel")}
# Of these there is only one with the same name in a town. A second one near by is the same place with a wrong pin.
ALONE = {"theatre": 3000, "mall": 3000, "park": 3000, "beach": 3000, "hotel": 3000, "restaurant": 700, "cafe": 700, "shopping": 700}
BUDGET = re.compile(r"oyorooms|fabhotels|treebo|spoton", re.I)
# Words that many places share, so that they say nothing about which one it is.
WEAK = {"chennai", "madurai", "coimbatore", "salem", "trichy", "tiruchirappalli", "biryani", "biriyani", "briyani", "sweets", "bakery", "coffee", "bhavan", "bhavanam", "residency", "grand", "royal", "international", "special", "veg", "vegetarian", "non", "south", "indian",
        "north", "chettinad", "family", "food", "foods", "court", "fast", "house", "corner", "point", "garden", "palace", "plaza", "inn", "resort", "resorts", "beach", "road", "street", "nagar", "anna", "new", "old", "sri", "shri", "shree", "sree", "mess", "tiffin", "centre",
        "center", "kitchen", "juice", "bake", "cream", "tamil", "nadu", "lakshmi", "murugan", "ganesh", "arabian", "chinese", "pizza", "burger", "chicken", "shop", "stores", "branch", "regency", "classic", "star", "saravana", "krishna", "vilas", "amman"}


# What the second list calls a place must fit to what it is on the map, before its telephone number is taken over. A shop next to the park often carries the park's name.
FOODS = re.compile(r"restaurant|eatery|cafe|coffee|food|bar$|beverage|juice|bakery|dessert|ice_cream|tea_room|gastropub|shopping$")
FITS = {"restaurant": FOODS, "cafe": FOODS, "hotel": re.compile(r"hotel|resort|lodging|bed_and|inn$|restaurant|event_venue"), "theatre": re.compile(r"theat|cinema|venue|arts_and"), "mall": re.compile(r"shopping|department"),
        "shopping": re.compile(r"store|shop|retail|wholesaler|market|tailor|pharmacy"), "park": re.compile(r"park$|garden|playground|recreation|zoo|lake|historic|attraction"), "beach": re.compile(r"beach|attraction")}


class Grid:
    """Finds what lies near a spot."""
    def __init__(self, step=.0025):
        self.step, self.cells = step, collections.defaultdict(list)

    def add(self, v):
        self.cells[int(v["lat"] / self.step), int(v["lon"] / self.step)].append(v)

    def near(self, lat, lon, far):
        r = int(far / 111_195 / self.step) + 1
        y, x = int(lat / self.step), int(lon / self.step)
        for i in range(y - r, y + r + 1):
            for j in range(x - r, x + r + 1):
                for v in self.cells.get((i, j), ()):
                    m = metres(lat, lon, v["lat"], v["lon"])
                    if m <= far:
                        yield m, v


class Streets:
    """Does this spot fit to its address?"""
    def __init__(self, path):
        with gzip.open(path) as f:
            d = json.load(f)
        self.at, self.spread, self.points, self.areas = collections.defaultdict(list), {}, {}, collections.defaultdict(list)
        for k, l in d["streets"].items():
            for a, b in l:
                self.at[a, b].append(k)
            self.spread[k] = len({(a // 30, b // 30) for a, b in l})
            if len(k) >= 9:
                self.points[k] = l
        # Names that stand at the same beginning are looked up together: that is much faster than trying every street of the state.
        self.begin = collections.defaultdict(list)
        for k in self.points:
            if self.spread[k] <= 25:
                self.begin[k[:5]].append(k)
        for n, a, b, r in d["areas"]:
            self.areas[int(a * 20), int(b * 20)].append((n, a, b, r))

    def fits(self, lat, lon, address, town):
        """2: the street in the address is here, 1: the quarter is, 0: nothing known, -1: that street lies somewhere else in this town."""
        a = plain(address or "")
        y, x = round(lat * 1000), round(lon * 1000)
        if any(len(k) >= 7 and k in a and self.spread[k] <= 25 for i in range(-3, 4) for j in range(-3, 4) for k in self.at.get((y + i, x + j), ())):
            return 2
        for i in range(max(0, len(a) - 8)):
            for k in self.begin.get(a[i:i + 5], ()):
                if a.startswith(k, i):
                    m = min(metres(lat, lon, p / 1000, q / 1000) for p, q in self.points[k])
                    if 600 < m < 12_000:
                        return -1
        b = plain(f"{address or ''} {town or ''}")
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                for n, p, q, r in self.areas.get((int(lat * 20) + i, int(lon * 20) + j), ()):
                    if n in b and metres(lat, lon, p, q) < r:
                        return 1
        return 0


def tokens(name):
    return {w for w in re.sub(r"[^a-z0-9\u0b80-\u0bff ]", " ", name.lower().replace("'", "")).split() if len(w) > 3 and w not in WEAK and w not in ("hotel", "restaurant", "cafe", "theatre", "cinemas", "cinema", "mall", "park", "store")}


COMMON = re.compile(r"(?i)\b(the|sri|shri|sree|shree|hotels?|resorts?|residency|restaurants?|cafe|coffee|inn|park|grande?|palace|beach|chennai|coimbatore|madurai|salem|trichy|ooty|kodaikanal|cinemas?|theatres?|theaters?|mall|foods?|veg|vegetarian|family|international|biriyani|biryani|briyani|and|pizza|sweets|bhavan|india|new|by|house|kitchen|shop)\b")


def belongs(url, name):
    """The second list ties some places to the website of somebody else. The own one has a piece of the name in its address."""
    if not url:
        return None
    host = re.sub(r"[^a-z0-9]", "", url.split("/")[2].removeprefix("www.").rsplit(".", 1)[0])
    ws = [re.sub(r"[^a-z0-9]", "", w) for w in COMMON.sub(" ", name.lower().replace("'", "")).split()]
    n = "".join(ws)
    return url if any(n[i:i + 4] in host for i in range(len(n) - 3)) or any(1 < len(w) < 4 and (host.startswith(w) or host.endswith(w)) for w in ws) or not n and re.sub(r"[^a-z0-9]", "", name.lower()) in host else None


def fill(v, **more):
    for k, x in more.items():
        if x is not None and x != "" and k not in v:
            v[k] = x


# ------------------------------------------------------------------ brands

# Shop finders with exact pins (compared with the map on 27 December 2026: half of them within 15 to 50 metres). The others only give a phone number.
BRANDS = {"kfc_in": ("restaurant", "chicken"), "dominos_pizza_in": ("restaurant", "pizza"), "burger_king_in": ("restaurant", "burger"), "taco_bell_in": ("restaurant", "mexican"), "costa_coffee": ("cafe", "coffee"), "chaayos_in": ("cafe", "tea"),
          "westside_in": ("shopping", None), "croma_in": ("shopping", None), "hamleys_in": ("shopping", None), "hm": ("shopping", None), "zara": ("shopping", None), "ikea": ("shopping", None), "adidas": ("shopping", None), "nike": ("shopping", None), "blackberrys_in": ("shopping", None),
          "marriott_hotels": ("hotel", None), "accor": ("hotel", None), "radisson_hotels": ("hotel", None), "hilton": ("hotel", None), "hyatt": ("hotel", None), "ihg_hotels": ("hotel", None)}
ONLY_FILL = {"bata_in", "jockey_in", "ramraj_cotton_in", "tanishq_in", "united_colors_of_benetton", "pepe_jeans_in", "skechers", "wyndham", "forever_new_in", "louvre_hotels"}
SHOWN = {"Cromā": "Croma", "Domino's": "Domino's Pizza", "Adidas": "Adidas"}


def brand_word(s):
    return re.sub(r"[^a-z0-9]", "", s.lower().replace("ā", "a").replace("&", "and"))[:8]


def from_brands(all_of_them, places, grid, inside):
    n = collections.Counter()
    for p in all_of_them:
        day = p["day"]
        spider = p["spider"]
        if spider not in BRANDS and spider not in ONLY_FILL:
            continue
        lat, lon = p["lat"], p["lon"]
        if not inside(lat, lon):
            continue
        name = SHOWN.get(p.get("name"), p.get("name") or p.get("brand") or "")
        if not name:
            continue
        h, q, w = hours.clean(p.get("opening_hours")), details.phone(p.get("phone")), details.site(p.get("website"))
        if h and re.search(r":\d?[1-46-9]\b", h) and not h.endswith("23:59"):
            h = None  # nobody opens at 10:27, that was a slip of the hand
        a = details.address(p.get("addr:full") or p.get("addr:street_address"), p.get("addr:city"))
        brand = SHOWN.get(p.get("brand"), p.get("brand")) if p.get("brand") != "Domino's" else "Domino's"
        key = brand_word(brand or name)
        hotel = BRANDS.get(spider, ("",))[0] == "hotel"
        best = min(((m, v) for m, v in grid.near(lat, lon, 220 if hotel else 150) if (same(words(v["n"]), words(name)) >= .8 if hotel else v["c"] in ("restaurant", "cafe", "shopping") and (brand_word(v["n"]).startswith(key[:6]) or brand_word(v.get("b", "")).startswith(key[:6])))), key=lambda x: x[0], default=None)
        if best:
            v = best[1]
            if h and (v.get("t") is None or "h" not in v):
                v["h"], v["hs"], v["hd"] = h, "b", day
            fill(v, q=q, w=w, a=a, b=brand)
            v["s"] = 1
            n["found in the map"] += 1
        elif spider in BRANDS:
            c, k = BRANDS[spider]
            v = {"id": "o" + hashlib.sha1(f"{spider} {p.get('ref')}".encode()).hexdigest()[:20], "c": c, "n": name, "lat": round(lat, 6), "lon": round(lon, 6), "o": 1, "s": 1}
            fill(v, a=a, h=h, q=q, w=w, k=k, b=brand)
            if h:
                v["hs"], v["hd"] = "b", day
            places.append(v)
            grid.add(v)
            n["new"] += 1
    return n


# ------------------------------------------------------------------ the second list

def from_second(rows, pile, places, grid, streets, inside):
    n = collections.Counter()
    official = {brand_word(SHOWN.get(b, b))[:6] for b in ("KFC", "Domino's", "Burger King", "Taco Bell", "Croma", "Westside", "Hamleys", "H&M", "Zara", "IKEA", "Adidas", "Nike", "Blackberrys")}
    for id_, name, lat, lon, sure, st, kind, fine, br, q, w, a, l, ds, u in rows:
        name = details.tidy(name)
        if fine in ("movie_theater", "theatre_venue"):
            name = re.sub(r"(?i)[\s(-]+(full a/?c\b|a/?c\b|2k\b|4k\b|dts\b|dolby|sony|[57]\.1\b|atmos|rgb).*$", "", name)
        me = words(name)
        if not me or st in ("permanently_closed", "temporarily_closed"):
            continue
        q, own, a = details.phone(q), belongs(details.site(w), f"{name} {br or ''}"), details.address(a, l)
        # Known already? Then it only fills gaps.
        best = max(((same(me, words(v["n"])), -m, v) for m, v in grid.near(lat, lon, 250)), key=lambda x: x[:2], default=None)
        if best and best[0] >= .82:
            v = best[2]
            # A shop inside a mall often has the mall's name as well. So every other word must come from the address.
            more = tokens(name) - tokens(v["n"]) - set(re.findall(r"[a-z]+", f"{a or ''} {l or ''}".lower()))
            if best[0] >= .9 and sure >= .6 and ds != "Foursquare" and not more and (tokens(name) or not tokens(v["n"])) and FITS[v["c"]].search(fine or kind or "-") and (v["c"] != "mall" or fine == "shopping_mall") and not BUDGET.search(w or ""):
                fill(v, q=q, w=own, a=a if sure >= .8 else None)
                n["known already"] += 1
            continue
        if fine not in KINDS or not inside(lat, lon):
            continue
        c, k, (least, enough) = KINDS[fine]
        if c == "hotel" and re.search(r"(?i)\brestaurant\b", name):
            c = "restaurant"
        if sure < least:
            continue
        if c == "mall" and re.search(r"(?i)shopping|maxfashion", f"{name} {w or ''}"):
            c = "shopping"  # what small towns call a shopping mall is a big shop
        bad = NOT.search(name) or BUDGET.search(w or "") or not re.search(r"[a-zA-Z\u0b80-\u0bff]{3}", name) or len(name) > 60 or re.search(r"\d{5}|https?:|@|#", name)
        bad = bad or c == "hotel" and (NO_HOTEL.search(name) or not HOTEL_WORDS.search(f"{name} {own or ''}")) or c in MUST and (not MUST[c].search(name) or MUST_NOT[c].search(name))
        bad = bad or c in ("restaurant", "cafe") and re.search(r"(?i)\bbar$|\b(wine|beer|pub|copiers?|computers?|mobiles?|printers?|printing|electronics?|electricals?|furniture|hardware|textiles?|jewell\w*|tailors?|motors?|tyres?|finance|medicals?|stationery|videos?|flowers?)\b|oyo", name)
        if bad:
            n["no place to meet"] += 1
            continue
        # These brands name all their shops themselves. One that is missing there is closed, or somewhere else.
        if brand_word(br or name)[:6] in official or brand_word(name)[:6] in official:
            n["not among the brand's own shops"] += 1
            continue
        if ds == "Microsoft" and (sure < .9 or (u or "") < "2023"):
            n["old entry"] += 1
            continue
        if not a and c not in ("park", "beach", "mall"):
            n["without an address"] += 1
            continue
        if pile.get((round(lat, 5), round(lon, 5)), 1) >= 3 and c != "mall":
            n["many on one spot"] += 1  # the middle of a town, not where the place is
            continue
        if c == "hotel" and not (q and (own or sure >= .97)):
            n["hotel without phone or website"] += 1
            continue
        fit = streets.fits(lat, lon, a, l)
        if fit < 0 or sure < enough and fit == 0:
            n["address does not fit" if fit < 0 else "position not sure enough"] += 1
            continue
        if c not in ("restaurant", "cafe", "hotel") and fit < 1 and not own and c not in ("beach",):
            n["position not sure enough"] += 1
            continue
        if len(me) >= 6 and any(same(me, words(v["n"])) >= .95 and not (v.get("b") and c in ("restaurant", "cafe", "shopping")) for m, v in grid.near(lat, lon, ALONE[c])):
            n["the same name near by"] += 1
            continue
        if c in ("theatre", "mall", "park", "beach") and any(v["c"] == c for _, v in grid.near(lat, lon, 150)) or q and any(v.get("q") == q and v["c"] == c and not v.get("b") for _, v in grid.near(lat, lon, 1500)):
            n["probably known already"] += 1
            continue
        mine = tokens(name)
        if any(m < 70 and mine & tokens(v["n"]) or same(me, words(v["n"])) >= .75 for m, v in grid.near(lat, lon, 150)):
            n["probably known already"] += 1
            continue
        v = {"id": "o" + re.sub(r"[^0-9a-f]", "", id_.lower())[:20], "c": c, "n": name, "lat": round(lat, 6), "lon": round(lon, 6), "o": 1}
        fill(v, a=a, q=q, w=own, k=None if k == "vegetarian" else k, g=1 if k == "vegetarian" else None, b=br)
        places.append(v)
        grid.add(v)
        n["new"] += 1
    return n


# ------------------------------------------------------------------ own websites

def from_web(places, web):
    n, shared = collections.Counter(), collections.Counter(v["w"] for v in places if "w" in v)
    for v in places:
        r = web.get(v.get("w"))
        if not r or r.get("s") != "ok" or shared[v["w"]] > 1:
            continue
        # A page may describe several branches. The one that lies here counts, or the only one.
        here = [x for x in r.get("x", []) if x.get("at") and metres(v["lat"], v["lon"], *x["at"]) < 400]
        x = here[0] if here else r["x"][0] if len(r.get("x", [])) == 1 else None
        if not x or not here and x.get("at") and metres(v["lat"], v["lon"], *x["at"]) > 3000:
            continue
        # The first page of a chain tells the hours of its office, and a hotel's page those of its reception.
        h = hours.schema(x.get("oh"), x.get("os")) if v["c"] != "hotel" and (here or "b" not in v) else None
        if h == "24/7" and v["c"] in ("restaurant", "cafe"):
            h = None
        if h and "h" not in v:
            v["h"], v["hs"], v["hd"] = h, "w", r["d"]
            n["hours"] += 1
        p = details.price(x.get("pr") or r.get("two"), v["c"])
        if p:
            v.update(p)
            v["rd"] = r["d"]
            n["prices"] += 1
        fill(v, q=details.phone(x.get("q")), k=details.kitchen(x.get("k")))
    return n


# ------------------------------------------------------------------ petrol stations

FUEL = [("Indian Oil", r"indian ?oil|\biocl?\b|\bibp\b"), ("HP", r"hindust(h)?an|\bhpc?l?\b|h\.p\b"), ("Bharat Petroleum", r"bh?arath? ?pet|\bbpcl?\b|^bp$|bharat$"), ("Nayara", r"nayara"), ("Essar", r"ess?aa?r"), ("Shell", r"\bshell\b"), ("Jio-bp", r"jio"), ("Reliance", r"reliance")]
FAMILY = {"Essar": "Nayara", "Reliance": "Jio-bp"}


def fuel_brand(*texts):
    for t in texts:
        for b, r in FUEL:
            if t and re.search(r, t, re.I):
                return b
    return None


def stations(pumps, rows, brands, inside, streets, pile):
    out, grid, n = [], Grid(), collections.Counter()

    def known(lat, lon, b, far):
        fam = FAMILY.get(b, b)
        return min(((m, v) for m, v in grid.near(lat, lon, far) if not b or not v.get("b") or FAMILY.get(v["b"], v["b"]) == fam), key=lambda x: x[0], default=(0, None))[1]

    def named(name, b):
        """The brand, and the name of this one station if it has one of its own."""
        rest = re.sub(r"(?i)\b(indian ?oil( corporation)?|iocl?|ibp|hindust(h)?an( petro\w*)?|hpcl?|bh?arath?( petro\w*)?|bpcl?|nayara( energy)?|ess?aa?r|shell|jio[- ]?bp|reliance|petro\w*|petok|corporation|limited|ltd|pvt|p|petrol|pump|bunk|bank|retail|outlet|station|filling|fuels?|gas|service|hp|bp)\b", "", name)
        rest = re.sub(r"[^A-Za-z\u0b80-\u0bff]", "", rest)
        name = details.tidy(name)
        if len(rest) < 3:
            return {"HP": "HP Petrol Pump"}.get(b, b) or "Petrol pump"
        return name if not b or fuel_brand(name) == b else f"{b}, {name}"

    def road(a):
        """Addresses of petrol stations are full of land register numbers. The road and the village are enough."""
        parts = [x for x in (a or "").split(", ") if not re.match(r"(?i)(ground|gr|first|1st) floor|(old |new )?((r|t|s)?\.? ?s\.?|s\.? ?f|survey|plot|door|d|gat|ward|sy|re)\.? ?nos?\b|(old |new )?no\.? ?\d[\w/ &-]*$|[\d/ &a-z.-]{1,9}$", x)]
        return ", ".join(re.sub(r"(?i)^no\.? ?[\d/a-z&-]+ (?=[a-z]{3})", "", x) for x in parts) or None

    for p in sorted(pumps, key=lambda p: (-len(p), p["id"])):
        b = fuel_brand(p["b"], p["n"])
        if re.search(r"(?i)^(ev|electric|tata power|ather)\b|charging", p["n"]):
            continue
        same_one = known(p["lat"], p["lon"], b, 60)
        if same_one:
            fill(same_one, b=b, q=p.get("q"), h=p.get("h"), a=p.get("a"))
            if b and same_one["n"] == "Petrol pump":
                same_one["n"] = named(p["n"], b)
            n["drawn twice"] += 1
            continue
        v = {"id": p["id"], "n": named(p["n"], b), "lat": p["lat"], "lon": p["lon"]}
        fill(v, b=b, h=p.get("h") if hours.week(p.get("h") or "") else None, q=p.get("q"), a=p.get("a"), ta=p.get("ta"), e=p.get("e"))
        out.append(v)
        grid.add(v)
    n["map"] = len(out)
    for p in brands:
        if p["spider"] not in ("shell", "hindustan_petroleum_in") or not inside(p["lat"], p["lon"]):
            continue
        b = "Shell" if p["spider"] == "shell" else "HP"
        h, q = hours.clean(p.get("opening_hours")), details.phone(p.get("phone"))
        a = road(details.address(p.get("addr:full") or p.get("addr:street_address"), p.get("addr:city")))
        v = known(p["lat"], p["lon"], b, 150)
        if not v:
            v = {"id": "f" + hashlib.sha1(f"{p['spider']} {p.get('ref')}".encode()).hexdigest()[:20], "n": named(p.get("branch") or "", b), "lat": round(p["lat"], 6), "lon": round(p["lon"], 6), "b": b}
            out.append(v)
            grid.add(v)
            n["new from the brand"] += 1
        if h:
            v["h"], v["hs"], v["hd"] = h, "b", p["day"]
        fill(v, q=q, a=a, b=b)
        v["s"] = 1
    for id_, name, lat, lon, sure, st, kind, fine, br, q, w, a, l, ds, u in rows:
        if fine != "gas_station" and kind != "gas_station" or not inside(lat, lon) or st in ("permanently_closed", "temporarily_closed"):
            continue
        b = fuel_brand(br, name)
        if re.search(r"(?i)\b(lpg|cng|auto ?gas|indane|bharat ?gas|hp ?gas|gas (agency|service)|charging|lubricant|transport|agency|agencies|office|ltd|limited|terminal|depot)\b", name) and not re.search(r"(?i)petrol|filling|fuel|bunk|pump", name):
            n["no petrol station"] += 1
            continue
        raw, a = a, road(details.address(a, l))
        v = known(lat, lon, b, 150)
        if v:
            if sure >= .5:
                v["s"] = 1
                fill(v, b=b, q=details.phone(q) if sure >= .8 else None, a=a if sure >= .8 else None)
                if b and v["n"] == "Petrol pump":
                    v["n"] = named("", b)
            continue
        # What comes from the brands themselves lies within 50 metres of the map's pin in most cases (measured: 316 of 403). For the rest the address must fit.
        fit = streets.fits(lat, lon, raw, l)
        if sure < .9 or not b or not raw or fit < 0 or pile.get((round(lat, 5), round(lon, 5)), 1) >= 3 or ds not in ("AllThePlaces", "Uberall") and fit < 1:
            n["not sure enough"] += 1
            continue
        if any(m < 60 for m, _ in grid.near(lat, lon, 60)):
            n["another one on this spot"] += 1
            continue
        v = {"id": "f" + re.sub(r"[^0-9a-f]", "", id_.lower())[:20], "n": named(name, b), "lat": round(lat, 6), "lon": round(lon, 6), "b": b, "o": 1}
        fill(v, q=details.phone(q), a=a)
        out.append(v)
        grid.add(v)
        if ds in ("AllThePlaces", "Uberall"):
            v["s"] = 1
        n["new from the second list, " + ds] += 1
    return out, n


def main(out, state, second, web):
    out, state, second, web = pathlib.Path(out), pathlib.Path(state), pathlib.Path(second), pathlib.Path(web)
    area = prep(shape(json.loads((state / "state.geojson").read_text())["features"][0]["geometry"]))
    inside = lambda lat, lon: area.contains(Point(lon, lat))
    read = lambda p, empty: json.loads(p.read_text("utf-8")) if p.exists() else empty
    venues, more, official = read(out / "venues.json", None), read(out / "more.json", {}), set(read(out / "official.json", []))
    brands = [{**p, "spider": s, "day": x["day"]} for s, x in read(web / "brands.json", {"spiders": {}})["spiders"].items() for p in x["all"]]
    pages = read(web / "pages.json", {})
    streets = Streets(state / "streets.json.gz")
    parquet = max(second.glob("*-2.parquet")).as_posix()
    db = duckdb.connect()
    pile = {(a, b): m for a, b, m in db.execute(f"select round(lat,5), round(lon,5), count(*) from read_parquet('{parquet}') group by 1, 2 having count(*) >= 3").fetchall()}
    rows = db.execute(f"select id, n, lat, lon, c, st, kind, fine, br, q, w, a, l, ds, u from read_parquet('{parquet}') where c >= .5 order by c desc, id").fetchall()

    places, grid = [], Grid()
    for x in venues:
        v = {k: y for k, y in x.items() if k not in ("pin", "wc", "w")}
        fill(v, w=details.site(x.get("w")), **more.get(v["id"], {}))
        if x["id"] in official and "h" in x:
            v["hs"], v["hd"] = "c", x["d"]
        places.append(v)
        grid.add(v)
    said = {"brands": from_brands(brands, places, grid, inside)}
    good = [r for r in rows if r[7] in KINDS or r[6] in ("restaurant", "casual_eatery", "fast_food_restaurant", "cafe", "coffee_shop", "hotel", "resort", "movie_theater", "shopping_mall", "fashion_and_apparel_store", "department_store", "electronics_store", "park", "beach")]
    said["second list"] = from_second(good, pile, places, grid, streets, inside)
    said["own websites"] = from_web(places, pages)
    places, said["put in order"] = tidy(places)
    places.sort(key=lambda v: (v["lat"], v["lon"], v["id"]))
    fuel, said["petrol stations"] = stations(read(out / "pumps.json", []), [r for r in rows if r[6] in ("gas_station", "fueling_station")], brands, inside, streets, pile)
    for v in fuel:
        v["n"] = clean(v["n"]) or v["n"]
        if "a" in v:
            v["a"] = address(v["a"])
            if not v["a"]:
                del v["a"]
    fuel.sort(key=lambda v: (v["lat"], v["lon"], v["id"]))
    for name, x in (("places", places), ("fuel", fuel)):
        assert len({v["id"] for v in x}) == len(x), f"{name}: something is there twice"
        (out / f"{name}.json").write_text(json.dumps(x, ensure_ascii=False, separators=(",", ":")), "utf-8", newline="\n")
    # What the website reader should look at next.
    (web / "todo.json").write_text(json.dumps([[v["w"], v["c"], "h" in v] for v in places if "w" in v], ensure_ascii=False), "utf-8", newline="\n")
    report(venues, places, fuel, said)



# Nobody meets at these, or the name says nothing that would help to find the place.
NOWHERE = re.compile(r"(?i)ration shop|\btnpds\b|\bpds cent|fair price shop|\b(high|higher secondary|government|govt|primary|matric\w*) school$|\b(boys|girls|mens|womens|ladies) hostel$")
NAMELESS = re.compile(r"(?i)(the |a )?(tea ?(shop|stall)|restaura?[eu]?nt|hotel|shops?|store|cafe|coffee shop|bakery|mall|lodge|mess|food|juice shop|supermarket|textiles?)")
NAMELESS_GREEN = re.compile(r"(?i)(the )?(park|garden|beach|playground)")
EATING = ("restaurant", "cafe")


def clean(t):
    """Text that went through the wrong alphabet once, line breaks, double blanks, and commas at the ends."""
    if re.search(r"[âÃÂ]", t):
        try:
            t = t.encode("cp1252").decode("utf-8")
        except UnicodeError:
            # Only parts of it are wrong.
            t = re.sub(r"[âÃÂ][^\x00-\x7f]{1,2}", lambda m: _back(m[0]), t)
    return re.sub(r"\s+", " ", t).strip(" ,;-")


def address(t):
    """Without the tax and telephone numbers that some lists write into it."""
    t = re.sub(r"(?i)\b((gs)?tin|lock|lk|dealer|ro)\b[ .:]*(no|code)?[ .:]*\d{8,}\b|\b\d{10,}\b", " ", clean(t))
    return clean(re.sub(r"\s*,(\s*,)+", ",", re.sub(r"\s+,", ",", t)))


def _back(t):
    try:
        return t.encode("cp1252").decode("utf-8")
    except UnicodeError:
        return " "


def tidy(places):
    n, kept, grid = collections.Counter(), [], Grid()
    # Whoever is checked, and then whoever has more to say, stays when a place is there twice.
    for v in sorted(places, key=lambda v: ("t" not in v, "o" in v, -len(v), v["id"])):
        for k in ("n", "ta", "a"):
            if k in v:
                t = (address if k == "a" else clean)(v[k])
                n["text repaired"] += t != v[k]
                v[k] = t
        if "a" in v and not v["a"]:
            del v["a"]
        if "t" not in v and (not v["n"] or NOWHERE.search(v["n"]) or (NAMELESS_GREEN if v["c"] in ("park", "beach") else NAMELESS).fullmatch(v["n"])):
            n["no place to meet, or no name"] += 1
            continue
        key = lambda x: re.sub(r"[^a-z0-9\u0b80-\u0bff]", "", x["n"].lower().replace("&", "and"))
        twin = next((x for m, x in grid.near(v["lat"], v["lon"], 100) if key(x) == key(v) and (x["c"] == v["c"] or x["c"] in EATING and v["c"] in EATING)), None)
        if twin:
            n["there twice"] += 1
            for k in ("ta", "a", "q", "w", "k", "g"):
                if k in v and k not in twin:
                    twin[k] = v[k]
            continue
        kept.append(v)
        grid.add(v)
    return kept, n


def report(venues, places, fuel, said):
    names = ["theatre", "mall", "shopping", "restaurant", "cafe", "hotel", "beach", "park"]
    part = lambda l, box: [v for v in l if box is None or abs(v["lat"] - box[0]) < box[2] and abs(v["lon"] - box[1]) < box[2]]
    print("| Area | " + " | ".join(names) + " | all | hours | phone | website | prices | fuel |\n|---|" + "---|" * (len(names) + 6))
    for area, box in [("Tamil Nadu", None), *CITIES.items()]:
        a, b = part(venues, box), part(places, box)
        x, y = collections.Counter(v["c"] for v in a), collections.Counter(v["c"] for v in b)
        has = lambda *k: sum(any(q in v for q in k) for v in b)
        print(f"| {area} | " + " | ".join(f"{x[c]}→{y[c]}" for c in names) + f" | {len(a)}→{len(b)} | {has('h')} | {has('q')} | {has('w')} | {has('p', 'r', 'rn', 'i')} | {len(part(fuel, box))} |")
    for k, x in said.items():
        print(f"\n{k}: {dict(x)}")


if __name__ == "__main__":
    main(*sys.argv[1:])
