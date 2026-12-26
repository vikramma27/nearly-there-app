"""Opening hours in the one form that the app understands ("Mo-Fr 09:00-21:00; Sa,Su 10:00-22:00"), read from what shops and websites write.

Whatever is not fully clear is left out. `week` is the same reader as in the app (engine/Hours.kt).
"""
import re

DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]


def week(text):
    """For each day the open minutes as (from, to), None for a day nothing is said about. None altogether when the text is not understood."""
    if not text:
        return None
    text = re.sub(r"\s*([-,])\s*", r"\1", re.sub("[–—]", "-", text.strip().lower()))
    if text == "24/7":
        return [[(0, 1440)]] * 7
    out = [None] * 7
    for rule in filter(None, (r.strip() for r in text.split(";"))):
        parts = rule.split()
        if len(parts) > 2:
            return None
        if parts[0] == "ph":
            continue
        named = _days(parts[0])
        if named is None and len(parts) == 2 or named is not None and len(parts) == 1:
            return None
        times = parts[-1]
        spans = [] if times in ("off", "closed") else [(0, 1440)] if times == "24/7" else [_span(t) for t in times.split(",")]
        if None in spans:
            return None
        for d in named if named is not None else range(7):
            out[d] = spans
    return out if any(d is not None for d in out) else None


def _days(s):
    out, low = [], [d.lower() for d in DAYS]
    for p in s.split(","):
        if p == "ph":
            continue
        ends = p.split("-")
        if len(ends) > 2 or any(e not in low for e in ends):
            return None
        d, last = low.index(ends[0]), low.index(ends[-1])
        out.append(d)
        while d != last:
            d = (d + 1) % 7
            out.append(d)
    return out


def _span(s):
    m = re.fullmatch(r"(\d{1,2}):(\d\d)-(\d{1,2}):(\d\d)", s)
    if not m:
        return None
    h1, m1, h2, m2 = map(int, m.groups())
    if h1 > 24 or h2 > 48 or m1 > 59 or m2 > 59:
        return None
    a, b = h1 * 60 + m1, h2 * 60 + m2
    return a, b if b > a else b + 1440


def write(days):
    """The shortest text for a week of spans, or None when it cannot be right: open for less than two hours a day, or nothing known at all."""
    if not days or all(d is None for d in days):
        return None
    if any(d and not 120 <= sum(b - a for a, b in d) <= 1440 for d in days) or all(not d for d in days):
        return None
    clock = lambda m: f"{m // 60:02}:{m % 60:02}" if m <= 1440 else f"{(m - 1440) // 60:02}:{m % 60:02}"
    texts = [None if d is None else "off" if not d else ",".join(f"{clock(a)}-{clock(b)}" for a, b in sorted(d)) for d in days]
    if all(t == "00:00-24:00" for t in texts):
        return "24/7"
    out, i = [], 0
    while i < 7:
        j = i
        while j < 6 and texts[j + 1] == texts[i]:
            j += 1
        if texts[i]:
            out.append((DAYS[i] if i == j else f"{DAYS[i]}-{DAYS[j]}") + " " + texts[i])
        i = j + 1
    text = "; ".join(out)
    assert week(text) is not None, text
    return text


def clean(text):
    """The same hours in the form above, or None."""
    return write(week(text))


def _day(s):
    s = str(s).rstrip("/").rsplit("/", 1)[-1].strip().lower()
    return next((i for i, d in enumerate(DAYS) if s[:2] == d.lower() and (len(s) <= 4 or s in ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "tues", "thurs"))), None)


def _time(s):
    m = re.fullmatch(r"\s*(\d{1,2})[:.](\d\d)(?::\d\d)?\s*(am|pm)?(?:\s*(?:ist|\+05:?30))?\s*|\s*(\d{1,2})\s*(am|pm)\s*", str(s).lower().replace(".m.", "m").replace("a.m", "am").replace("p.m", "pm"))
    if not m:
        return None
    h, mi, half = (int(m[1]), int(m[2]), m[3]) if m[1] else (int(m[4]), 0, m[5])
    if half:
        if not 1 <= h <= 12:
            return None
        h = h % 12 + (12 if half == "pm" else 0)
    return h * 60 + mi if h <= 24 and mi < 60 else None


def schema(hours=None, spec=None):
    """From schema.org: `openingHours` (a text or a list of them) or `openingHoursSpecification`."""
    if hours:
        texts = hours if isinstance(hours, list) else re.split(r"[;|]", str(hours))
        days = [None] * 7
        for t in texts:
            w = week(str(t)) or week(re.sub(r"\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*", lambda m: m[1][:2], str(t).lower()))
            if w is None:
                return None
            for i, d in enumerate(w):
                if d is not None:
                    days[i] = (days[i] or []) + d
        return write([None if d is None else sorted(set(d)) for d in days])
    if not spec:
        return None
    flat, days = [], [None] * 7
    todo = [spec]
    while todo:
        x = todo.pop(0)
        if isinstance(x, list):
            todo = x + todo
        elif isinstance(x, dict):
            flat.append(x)
        else:
            return None
    for x in flat:
        if x.get("validFrom") or x.get("validThrough"):
            continue  # holidays
        a, b = _time(x.get("opens", "")), _time(x.get("closes", ""))
        names = x.get("dayOfWeek")
        names = names if isinstance(names, list) else re.split(r"\s*,\s*", str(names)) if names else DAYS
        which = [_day(n.get("name") if isinstance(n, dict) else n) for n in names]
        if a is None or b is None or None in which:
            return None
        span = [] if a == b else [(a, 1440 if b >= 1439 else b if b > a else b + 1440)]
        for d in which:
            days[d] = (days[d] or []) + span
    return write([None if d is None else sorted(set(d)) for d in days])


if __name__ == "__main__":
    assert clean("Mo-Su 10:00-22:00") == "Mo-Su 10:00-22:00"
    assert clean("Mo-Su 09:00-02:00") == "Mo-Su 09:00-02:00"
    assert clean("Mo 11:00-23:00; Tu 11:00-23:00; We-Su 11:00-23:00") == "Mo-Su 11:00-23:00"
    assert clean("24/7") == "24/7" and clean("Mo-Su 00:00-24:00") == "24/7" and clean("by appointment") is None and clean("Mo-Su 10:00-10:30") is None
    assert schema(hours=["Mo-Su 07:00-10:00", "Mo-Su 12:30-15:00"]) == "Mo-Su 07:00-10:00,12:30-15:00"
    assert schema(hours="Monday-Sunday 11:00-23:00") == "Mo-Su 11:00-23:00"
    assert schema(spec=[[{"dayOfWeek": "sun", "opens": "08:00", "closes": "23:00"}], {"dayOfWeek": ["https://schema.org/Monday", "Tuesday"], "opens": "8:00 AM", "closes": "11 PM"}]) == "Mo-Tu 08:00-23:00; Su 08:00-23:00"
    assert schema(spec={"dayOfWeek": "Monday", "opens": "00:00", "closes": "23:59"}) == "Mo 00:00-24:00"
    assert schema(spec={"opens": "11:00:00", "closes": "01:00:00"}) == "Mo-Su 11:00-01:00"
    print("hours: all examples right")
