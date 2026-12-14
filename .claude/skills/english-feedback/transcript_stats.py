#!/usr/bin/env python3
"""Read a Teams meeting transcript (.vtt or .docx) and, optionally, a Teams
attendance report (.csv). Print JSON with what each person said and how much.

Usage:
  python3 -I transcript_stats.py TRANSCRIPT [ATTENDANCE.csv]

Output (stdout, JSON):
  { "speakers": { "Name": { "turns": n, "words": n, "seconds": n,
                            "lines": ["…", …] } },
    "attendance": { "Name": { "email": "…", "minutes": n } } }

Standard library only. Nothing is sent anywhere.
"""
import csv
import io
import json
import re
import sys
import zipfile
from xml.etree import ElementTree as ET

TS = re.compile(r"(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d+))?")


def secs(t):
    m = TS.search(t or "")
    if not m:
        return 0.0
    h, mi, s, frac = m.groups()
    return int(h or 0) * 3600 + int(mi) * 60 + int(s) + (float("0." + frac) if frac else 0)


def add(out, who, text, dur=0.0):
    who = (who or "Unknown").strip()
    text = re.sub(r"\s+", " ", text or "").strip()
    if not text:
        return
    sp = out.setdefault(who, {"turns": 0, "words": 0, "seconds": 0.0, "lines": []})
    # Teams splits one turn into several cues: join consecutive cues of the same person
    if out.get("_last") == who and sp["lines"]:
        sp["lines"][-1] += " " + text
    else:
        sp["turns"] += 1
        sp["lines"].append(text)
    sp["words"] += len(text.split())
    sp["seconds"] += dur
    out["_last"] = who


def read_vtt(raw):
    out = {}
    blocks = re.split(r"\n\s*\n", raw.replace("\r", ""))
    for b in blocks:
        lines = [l for l in b.split("\n") if l.strip()]
        tline = next((l for l in lines if "-->" in l), None)
        if not tline:
            continue
        a, _, z = tline.partition("-->")
        dur = max(0.0, secs(z) - secs(a))
        body = " ".join(lines[lines.index(tline) + 1:])
        m = re.match(r"\s*<v\s+([^>]+)>(.*?)(?:</v>)?\s*$", body)
        if m:
            who, text = m.group(1), m.group(2)
        else:
            m2 = re.match(r"\s*([^:]{2,60}):\s+(.*)$", body)
            who, text = (m2.group(1), m2.group(2)) if m2 else ("Unknown", body)
        add(out, who, re.sub(r"<[^>]+>", "", text), dur)
    return out


def read_docx(path):
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    with zipfile.ZipFile(path) as z:
        root = ET.fromstring(z.read("word/document.xml"))
    paras = ["".join(t.text or "" for t in p.iter("{%s}t" % ns["w"])).strip() for p in root.iter("{%s}p" % ns["w"])]
    paras = [p for p in paras if p]
    out, who = {}, None
    # Teams .docx: a header line "Name   0:03" (or "Name 0:03 - 0:10"), then what they said
    head = re.compile(r"^(.{2,60}?)\s+(\d{1,2}:\d{2}(?::\d{2})?)(?:\s*-\s*\d{1,2}:\d{2}(?::\d{2})?)?$")
    for p in paras:
        m = head.match(p)
        if m:
            who = m.group(1)
            continue
        if who:
            add(out, who, p)
    return out


def read_attendance(path):
    raw = open(path, "rb").read()
    for enc in ("utf-16", "utf-8-sig", "utf-8", "cp1252"):
        try:
            text = raw.decode(enc)
            if "\x00" not in text:
                break
        except UnicodeDecodeError:
            continue
    lines = text.replace("\r", "").split("\n")
    # Find the participants table header (Teams puts a summary block first)
    hi = next((i for i, l in enumerate(lines) if re.search(r"\bname\b", l, re.I) and re.search(r"duration|email", l, re.I)), None)
    if hi is None:
        return {}
    delim = "\t" if "\t" in lines[hi] else ","
    rows = list(csv.reader(io.StringIO("\n".join(lines[hi:])), delimiter=delim))
    head = [h.strip().lower() for h in rows[0]]

    def col(*keys):
        return next((i for i, h in enumerate(head) if any(k in h for k in keys)), None)

    ci, cd, ce = col("name"), col("in-meeting duration", "duration"), col("email", "upn", "participant id")
    out = {}
    for r in rows[1:]:
        if not r or ci is None or ci >= len(r) or not r[ci].strip():
            if out:
                break  # end of the participants table
            continue
        name = r[ci].strip()
        d = r[cd] if cd is not None and cd < len(r) else ""
        h = re.search(r"(\d+)\s*h", d)
        mi = re.search(r"(\d+)\s*m(?!s)", d)
        s = re.search(r"(\d+)\s*s", d)
        minutes = (int(h.group(1)) * 60 if h else 0) + (int(mi.group(1)) if mi else 0) + (int(s.group(1)) / 60 if s else 0)
        if not (h or mi or s) and ":" in d:
            minutes = secs(d) / 60
        prev = out.get(name, {"minutes": 0})
        out[name] = {"email": (r[ce].strip() if ce is not None and ce < len(r) else ""), "minutes": round(prev["minutes"] + minutes)}
    return out


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    path = sys.argv[1]
    if path.lower().endswith(".docx"):
        speakers = read_docx(path)
    else:
        speakers = read_vtt(open(path, encoding="utf-8-sig", errors="replace").read())
    speakers.pop("_last", None)
    for sp in speakers.values():
        sp["seconds"] = round(sp["seconds"])
    res = {"speakers": speakers}
    if len(sys.argv) > 2:
        res["attendance"] = read_attendance(sys.argv[2])
    json.dump(res, sys.stdout, ensure_ascii=False, indent=1)
    print()


if __name__ == "__main__":
    main()
