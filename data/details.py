"""Small readers for what is written about a place: phone, website, kitchen, prices. What is not clear is left out."""
import re
import urllib.parse

# Portals and social networks. Their pages are not the place's own, and most forbid programs to read them.
FOREIGN = re.compile(r"(^|\.)(facebook|fb|instagram|twitter|x|threads|youtube|youtu|pinterest|linkedin|google|goo|g|bing|zomato|zoma|swiggy|dineout|eazydiner|magicpin|justdial|jsdl|sulekha|indiamart|tradeindia|exportersindia|yellowpages|asklaila|"
                     r"tripadvisor|booking|agoda|expedia|hotels|trivago|makemytrip|goibibo|yatra|cleartrip|easemytrip|ixigo|airbnb|hostelworld|oyorooms|fabhotels|treebo|bookmyshow|ticketnew|paytm|whatsapp|wa|linktr|bit|tinyurl|dotpe|thrillophilia|holidify|"
                     r"wikipedia|wikimapia|foursquare|yelp|burrp|tripwolf|mouthshut|nearbuy|dunzo|blogspot|wordpress|business|indiacom|page|ueniweb|petpooja|urbanpiper)\.(com|co\.in|in|net|org|site|gl|be|ee|me|ly|to|app|link|co|page|us|lk)$")


def phone(*texts):
    """The first number that can be dialled in India: +91 and ten digits, or 1800 and the rest."""
    for text in texts:
        for part in re.split(r"[;,/|]| or ", str(text or "")):
            d = re.sub(r"\D", "", part)
            d = re.sub(r"^(0091|091|91(?=\d{10,})|0(?=\d{10}$))", "", d)
            d = re.sub(r"^0(?=\d{10}$)", "", d)
            if re.fullmatch(r"1800\d{6,7}", d) or re.fullmatch(r"1860\d{7}", d):
                return d
            if re.fullmatch(r"[1-9]\d{9}", d) and not re.fullmatch(r"(\d)\1{9}", d) and not d.startswith(("1800", "1860")):
                return "+91" + d
    return None


def site(url):
    """The address of an own website, without the marks that advertisers hang on it."""
    if not url:
        return None
    url = str(url).split(";")[0].strip()
    if not re.match(r"(?i)https?://", url):
        url = "https://" + url if re.fullmatch(r"(?i)(www\.)?[a-z0-9.-]+\.[a-z]{2,}(/\S*)?", url) else ""
    try:
        s = urllib.parse.urlsplit(url)
        host = (s.hostname or "").lower()
    except ValueError:
        return None
    if "." not in host or re.fullmatch(r"[\d.]+", host) or FOREIGN.search(host.removeprefix("www.")) or re.search(r"[^\x21-\x7e]", url):
        return None
    q = "&".join(x for x in s.query.split("&") if x and not re.match(r"(?i)(utm_|gclid|fbclid|y_source|source=|ref=)", x))
    url = urllib.parse.urlunsplit((s.scheme.lower(), host + (f":{s.port}" if s.port else ""), s.path, q, ""))
    return url if len(url) <= 160 else None


def kitchen(text):
    """Kinds of food as the map writes them: "south_indian;biryani"."""
    out = []
    for x in re.split(r"[;,|]", str(text or "").lower()):
        x = re.sub(r"[^a-z]+", "_", x).strip("_")
        x = {"south_indian_food": "south_indian", "biriyani": "biryani", "briyani": "biryani", "northindian": "north_indian", "southindian": "south_indian", "coffee_shop": "coffee", "veg": "vegetarian", "ice_cream_shop": "ice_cream"}.get(x, x)
        if 2 < len(x) <= 24 and x not in out and x not in ("restaurant", "hotel", "yes", "regional", "all", "multi_cuisine", "local", "food"):
            out.append(x)
    return ";".join(out[:4]) or None


def _numbers(text):
    return [int(float(x.replace(",", ""))) for x in re.findall(r"\d[\d,]*(?:\.\d+)?", text)]


def price(text, category):
    """What a place's own website says about its prices, as one of
    {"p": 1..4}          ₹ to ₹₹₹₹
    {"rn": [low, high]}  rupees for a night in a hotel
    {"r": [low, high]}   rupees for one person, only when it says that this is for one or two people
    {"i": [low, high]}   rupees for single things on the menu, or it does not say for how many
    """
    t = re.sub(r"\s+", " ", str(text or "")).strip()
    if not t or len(t) > 60 or re.search(r"(?i)\b(lkr|rub|usd|eur|gbp|aed|sgd|myr)\b|[$€£?]", t):
        return {}
    if re.fullmatch(r"(₹\s*){1,4}", t):
        # One ₹ for a hotel is what the makers of websites leave in when nobody fills it in.
        n = t.count("₹")
        return {"p": n} if category in ("restaurant", "cafe") or category == "hotel" and n > 1 else {}
    if re.fullmatch(r"(?i)((rs\.?|inr)\s*){2,4}", t) or ";" in t:
        return {}
    if re.search(r"(?i)[a-z]", re.sub(r"(?i)\b(rs|inr|rupees|per|for|a|one|two|person|people|night|onwards|to|from|approx|avg|average|cost|starting|starts|at|pax|head|onward)\b\.?", "", t)):
        return {}
    n = _numbers(t)
    if not 1 <= len(n) <= 2 and not (len(n) == 3 and re.search(r"(?i)for \d", t)):
        return {}
    two = bool(re.search(r"(?i)for (two|2)\b", t))
    one = bool(re.search(r"(?i)(per|a) (person|head|pax)|for (one|1)\b", t))
    n = [x for x in n if not (x <= 2 and (two or one))]
    if not n:
        return {}
    low, high = min(n), max(n)
    if category == "hotel":
        return {"rn": [low, high]} if 400 <= low and high <= 60000 and high <= 12 * low and not two else {}
    if category in ("restaurant", "cafe"):
        if two or one:
            low, high = (low // 2, high // 2) if two else (low, high)
            return {"r": [low, high]} if 30 <= low and high <= 6000 else {}
        return {"i": [low, high]} if len(n) == 2 and 10 <= low < high <= 5000 else {}
    return {}


CAPS = {"kfc", "krs", "srm", "ssm", "psg", "abc", "tvs", "bbq", "omr", "ecr", "gst", "itc", "grt", "jj", "kk", "mgr", "mgm", "vgp", "cp", "ac", "a2b", "pvr", "agp", "agr", "avm", "ags", "evp", "nh", "ii", "iii", "iv", "svs", "kpm", "rkv", "kvr"}


SMALL = {"and", "of", "the", "by", "in", "at", "n", "with", "for", "on", "de", "la", "to", "from"}


def tidy(name):
    """A name as one would write it on a card. Nothing is added; only shouting is turned into normal writing."""
    n = re.sub(r"[\s_]+", " ", re.sub(r"[\u200b-\u200f\ufeff\u00ae\u2122]", "", name)).strip(" .,-|*")
    n = re.split(r"\s*[|•]\s*|\s+-{2,}\s+", n)[0].strip()
    n = re.sub(r",(?=[^\s\d])", ", ", n)
    letters = [c for c in n if c.isalpha() and c.isascii()]
    if len(letters) >= 4 and (all(c.isupper() for c in letters) or all(c.islower() for c in letters)):
        def one(w):
            bare = re.sub(r"[^a-z0-9]", "", w.lower())
            if not bare or bare in CAPS or re.search(r"\d", bare) or "." in w[:-1] or len(bare) > 1 and not re.search(r"[aeiouy]", bare):
                return w.upper()
            i = next(i for i, c in enumerate(w) if c.isalnum())
            return w[:i] + w[i].upper() + w[i + 1:].lower()
        words = n.split(" ")
        # A single short word in capitals is mostly a sign and no word.
        if len(words) > 1 or len(letters) > 4:
            n = " ".join(w.lower() if i and w.lower() in SMALL else one(w) for i, w in enumerate(words))
    else:  # single words that fell out of step: "Sri Lakshmi theatre", "City Shopping MALL"
        n = " ".join(w[0].upper() + w[1:] if re.fullmatch(r"[a-z']{3,}", w) and w not in SMALL else w.title() if w in ("MALL", "HOTEL", "HOTELS", "THEATRE", "CINEMAS", "RESTAURANT", "CAFE", "RESORT", "INN", "THE", "FAMILY", "PARK", "FOOD", "COURT", "HOUSE") else w for w in n.split(" "))
    return n


def address(text, town):
    t = re.sub(r"\s+", " ", re.sub(r"\\[nrt]", " ", str(text or ""))).strip(" ,.-")
    t = re.sub(r"(?i)[\s,-]*\bph(one)?\b[.: ]*(no)?[.: ]*[\d\s-]{8,}", "", t)
    t = re.sub(r"(?i),?\s*(tamil\s*nadu|india)\b[\s,.-]*", ", ", t)
    t = re.sub(r"\s*,[\s,]*", ", ", t).strip(" ,.-")
    if len(t) < 5 and not re.search(r"[a-zA-Z]{3}", t):
        t = ""
    town = re.sub(r"(?i)\s+sub-district$", "", str(town or "")).strip()
    if town and town.lower() not in t.lower():
        t = f"{t}, {town}" if t else ""
    if len(t) > 110:
        t = t[:110].rsplit(",", 1)[0]
    letters = [c for c in t if c.isalpha()]
    if letters and sum(c.isupper() for c in letters) > .8 * len(letters):
        t = tidy(t)
    return t or None


if __name__ == "__main__":
    assert phone("+91 44 2345 6789; 98400 12345") == "+914423456789" and phone("098400 12345") == "+919840012345" and phone("2345 6789") is None and phone("+9118002022022") == "18002022022" and phone("0452-4354777") == "+914524354777"
    assert site("http://Www.rbsresidency.in/?utm_source=x") == "http://www.rbsresidency.in/" and site("https://www.facebook.com/abc") is None and site("https://maps.app.goo.gl/x") is None and site("www.aloft.com") == "https://www.aloft.com"
    assert site("https://restaurants.kfc.co.in/kfc-1/Home?utm_source=l&utm_medium=b") == "https://restaurants.kfc.co.in/kfc-1/Home" and site("https://xhotels.in/") and site("https://www.vikram.in/")
    assert price("₹₹₹", "cafe") == {"p": 3} and price("1425 - 2500", "hotel") == {"rn": [1425, 2500]} and price("25 - 410", "restaurant") == {"i": [25, 410]} and price("0;10000", "cafe") == {} and price("12454 RUB", "hotel") == {}
    assert price("₹1,200 - ₹3,500 per night", "hotel") == {"rn": [1200, 3500]} and price("₹600 for two", "restaurant") == {"r": [300, 300]} and price("INR 6000 - INR 15000", "hotel") == {"rn": [6000, 15000]} and price("$$", "cafe") == {}
    assert tidy("HOTEL RAAJ BHAAVAN") == "Hotel Raaj Bhaavan" and tidy("KKM International") == "KKM International" and tidy("SRM HOTEL") == "SRM Hotel" and tidy("ABC Cafe | Best Coffee") == "ABC Cafe" and tidy("the red box") == "The Red Box" and tidy("KFC") == "KFC" and tidy("Sri Lakshmi theatre") == "Sri Lakshmi Theatre" and tidy("Suntac City Shopping MALL") == "Suntac City Shopping Mall"
    assert kitchen("South Indian; Biriyani") == "south_indian;biryani" and address("41, Ponniamman Koil St, Tamil Nadu 628001", "Chennai") == "41, Ponniamman Koil St, 628001, Chennai"
    print("details: all examples right")
