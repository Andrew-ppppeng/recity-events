"""Build a provisional feed, retry missing reads, and keep the last known good release."""

import sys, subprocess, shutil, json
from pathlib import Path
from datetime import date
from events import dest, today


def main():
    cache = Path(".cache")
    cache.mkdir(exist_ok=True)
    candidate = cache / "community-preview.json"
    report = cache / "community-report.json"
    shutil.copyfile(dest, cache / "last-feed.json")
    subprocess.run(
        [
            sys.executable,
            "scripts/events.py",
            "--preview",
            *(["--reuse"] if "--reuse" in sys.argv else []),
        ],
        check=True,
    )
    status = json.loads(report.read_text(encoding="utf8"))["stats"]
    issues = status["errors"]
    if issues:
        print("First pass", issues)
        (cache / "first-pass.json").write_text(
            json.dumps(issues, ensure_ascii=False), encoding="utf8"
        )
    # Unknown venues stay in the report. Retry downloads with no cached result.
    if any(i.get("used_cache") == False for i in issues):
        subprocess.run(
            [sys.executable, "scripts/events.py", "--reuse", "--preview"], check=True
        )
    rows = json.loads(candidate.read_text(encoding="utf8"))["items"]
    old = json.loads(dest.read_text(encoding="utf8"))["items"]
    for city in ("bj", "dl"):

        def count(items):
            return sum(
                e["city"] == city and date.fromisoformat(e["end"]) >= today
                for e in items
            )

        before, after = count(old), count(rows)
        print(city, before, "=>", after)
        if not after or after < before * 0.75:
            raise SystemExit(
                "Check unexplained loss of unexpired events before publishing"
            )
    subprocess.run([sys.executable, "scripts/events.py", "--reuse"], check=True)
    try:
        subprocess.run(
            [
                sys.executable,
                "-m",
                "unittest",
                "discover",
                "-s",
                "tests",
                "-p",
                "test*.py",
            ],
            check=True,
        )
        subprocess.run(
            ["npm.cmd" if sys.platform == "win32" else "npm", "test"], check=True
        )
    except BaseException:
        shutil.copyfile(cache / "last-feed.json", dest)
        raise
    print("Ready for publication. Compare the live release and confirm source health.")


if __name__ == "__main__":
    main()
