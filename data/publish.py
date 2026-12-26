"""Publishes the new data: first the files, then the small live.json that points to them, so that no phone ever sees half of it.

usage: python publish.py dir time_of_the_map
"""
import datetime
import gzip
import hashlib
import json
import os
import pathlib
import shutil
import struct
import subprocess
import sys
import time
import zlib

REPO, TAG = os.environ["REPO"], "live"
KEEP = 3  # days that old files stay, for phones that are in the middle of something


def run(*a, **k):
    return subprocess.run(a, check=True, capture_output=True, text=True, **k).stdout


def index(b):
    """For every square of the road file where it lies and its checksum. A phone compares it with its own and fetches only what has changed."""
    n = struct.unpack_from("<I", b, 4)[0]
    out = bytearray(b"NTI1" + struct.pack("<I", n))
    for i in range(n):
        row, column, offset, packed, size = struct.unpack_from("<hhIII", b, 8 + 16 * i)
        out += struct.pack("<hhIIII", row, column, offset, packed, size, zlib.crc32(b[offset:offset + packed]))
    return bytes(out)


def main(d, at):
    d, up = pathlib.Path(d), pathlib.Path("up")
    up.mkdir()
    when = datetime.datetime.fromisoformat(at.strip().replace("Z", "+00:00"))
    name = when.strftime("%Y%m%d%H%M")
    before = json.loads(pathlib.Path("live.json").read_text()) if pathlib.Path("live.json").exists() else {"files": {}}
    guide = (d / "guide.ntr").read_bytes()
    content = {"venues": ("json.gz", gzip.compress((d / "venues.json").read_bytes(), 9, mtime=0)), "all": ("ntr", (d / "roads-all.ntr").read_bytes()), "main": ("ntr", (d / "roads-main.ntr").read_bytes()),
               "guide": ("ntr", guide), "index": ("idx", index(guide)), "forks": ("tsv", (d / "forks.tsv").read_bytes())}
    for k in ("places", "fuel"):
        if (d / f"{k}.json").exists():
            content[k] = ("json.gz", gzip.compress((d / f"{k}.json").read_bytes(), 9, mtime=0))
    # When there is no new big list, the last one stays.
    files = {k: before["files"][k] for k in ("places", "fuel") if k not in content and k in before["files"]}
    for k, (end, b) in content.items():
        sha = hashlib.sha256(b).hexdigest()
        old = before["files"].get(k)
        if old and old["sha"] == sha:
            files[k] = old  # nothing has changed, so no phone has to fetch it again
            continue
        # Two runs may build from the same map. Then the name alone would not tell their files apart.
        f = f"{k}-{name}-{sha[:6]}.{end}"
        (up / f).write_bytes(b)
        files[k] = {"f": f, "n": len(b), "sha": sha}
    # Two sources: some networks in India do not reach every server on which GitHub keeps the files of releases.
    owner, repo = REPO.split("/")
    info = {"v": 1, "id": name, "at": int(when.timestamp() * 1000), "from": [f"https://{owner}.github.io/{repo}/live/", f"https://github.com/{REPO}/releases/download/{TAG}/"],
            "before": sorted({f["f"] for f in before["files"].values()} - {f["f"] for f in files.values()}), "places": len(json.loads((d / "venues.json").read_text("utf-8"))), "files": files}
    if "places" in content:
        info["all"] = len(json.loads((d / "places.json").read_text("utf-8")))
    elif "all" in before:
        info["all"] = before["all"]

    if subprocess.run(["gh", "release", "view", TAG, "-R", REPO], capture_output=True).returncode:
        run("gh", "release", "create", TAG, "-R", REPO, "--prerelease", "--latest=false", "--title", "Live data",
            "--notes", "Places and roads for the app, renewed every two hours from OpenStreetMap (© OpenStreetMap contributors, ODbL), Overture Maps and the brands' own shop finders. The app fetches them by itself. To install the app, take the newest version instead.")
    new = sorted(str(f) for f in up.iterdir())
    if new:
        run("gh", "release", "upload", TAG, "-R", REPO, "--clobber", *new)
    # What the websites said, in case the cache of the workflow gets lost. The app does not need it.
    if pathlib.Path("web/pages.json").exists():
        pathlib.Path("web.json.gz").write_bytes(gzip.compress(pathlib.Path("web/pages.json").read_bytes(), 9, mtime=0))
        run("gh", "release", "upload", TAG, "-R", REPO, "--clobber", "web.json.gz")
    for k, f in files.items():
        got = run("gh", "api", f"repos/{REPO}/releases/tags/{TAG}", "--jq", f'.assets[]|select(.name=="{f["f"]}")|.size').strip()
        assert got == str(f["n"]), f"{f['f']}: {got} bytes there, {f['n']} here"
    pathlib.Path("live.json").write_text(json.dumps(info), "utf-8")
    shutil.copy("live.json", up / "live.json")
    run("gh", "release", "upload", TAG, "-R", REPO, "--clobber", str(up / "live.json"))
    run("git", "config", "user.name", "Live data")
    run("git", "config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com")
    for i in range(5):
        # On top of what is there now: another run or a change of the page may have come first. The newest live.json is the one of this run.
        run("git", "fetch", "origin", "main")
        run("git", "reset", "--hard", "FETCH_HEAD")
        pathlib.Path("live.json").write_text(json.dumps(info), "utf-8")
        run("git", "add", "live.json")
        if subprocess.run(["git", "diff", "--cached", "--quiet"]).returncode == 0:
            break
        run("git", "commit", "-m", f"Live data of {when:%d %B %Y, %H:%M} UTC")
        if subprocess.run(["git", "push", "origin", "HEAD:main"], capture_output=True).returncode == 0:
            break
        time.sleep(5)
    else:
        sys.exit("could not push live.json")

    # Old files go after a few days. What live.json names now or named before always stays.
    needed = {f["f"] for x in (info, before) for f in x["files"].values()} | {"live.json", "web.json.gz"}
    old = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=KEEP)
    gone = 0
    for line in run("gh", "api", "--paginate", f"repos/{REPO}/releases/tags/{TAG}", "--jq", '.assets[]|"\\(.name) \\(.created_at)"').splitlines():
        n, made = line.split()
        if n not in needed and datetime.datetime.fromisoformat(made.replace("Z", "+00:00")) < old:
            run("gh", "release", "delete-asset", TAG, n, "-R", REPO, "--yes")
            gone += 1
    print(f"\nPublished {name}: " + ", ".join(f"{f['f']} {f['n'] / 1e6:.2f} MB" for f in files.values()) + f". New: {len(new)} files. Old ones deleted: {gone}")


if __name__ == "__main__":
    main(*sys.argv[1:])
