"""Import a verified event from a private D1 export. Never copy contact data."""

import json
from pathlib import Path
import sys
from community import extract, sources


def approved_row(submission):
    if submission["type"] != "event" or submission["status"] != "approved":
        raise ValueError("Only approved events may be published")
    payload = json.loads(submission["payload"])
    fields = "city venue title kind start end price desc url label time weekdays slots skip".split()
    row = {k: payload[k] for k in fields if k in payload}
    row["organizer"] = True
    row["label"] = row.get("label") or "主办方投稿"
    row["desc"] = row.get("desc") or "详情与报名请查看原文。"
    row["reviewed"] = True
    extract(row)
    return row


if __name__ == "__main__":
    rows = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8-sig"))
    path = sources / "imports/organizers.jsonl"
    path.parent.mkdir(parents=True, exist_ok=True)
    old = path.read_text(encoding="utf8").splitlines() if path.exists() else []
    entries = {json.loads(line)["submission"]: line for line in old if line.strip()}
    for row in rows:
        safe = approved_row(row)
        entries[row["id"]] = json.dumps(
            dict(safe, submission=row["id"]), ensure_ascii=False
        )
    tmp = path.with_suffix(".tmp")
    tmp.write_text("".join(line + "\n" for line in entries.values()), encoding="utf8")
    tmp.replace(path)
    print("Verified submissions", len(entries))
