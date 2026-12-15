#!/usr/bin/env python3
"""Turn a Teams/Stream transcript in JSON (OneDrive .../media/transcripts/{id}/streamContent?format=json)
into a WebVTT file with <v Speaker> tags, so transcript_stats.py can read who said what.

Usage: python3 -I json_to_vtt.py in1.json [in2.json ...] > out.vtt
Several files (e.g. a meeting recorded in two parts) are joined in the order given.
"""
import json
import re
import sys


def ts(offset):
    # offsets look like "00:01:23.4567890" (hh:mm:ss.fffffff)
    m = re.match(r"(\d+):(\d{2}):(\d{2})(?:\.(\d+))?", str(offset or "0:00:00"))
    if not m:
        return "00:00:00.000"
    h, mi, s, frac = m.groups()
    return "%02d:%s:%s.%s" % (int(h), mi, s, (frac or "0")[:3].ljust(3, "0"))


def main():
    out = ["WEBVTT", ""]
    for path in sys.argv[1:]:
        with open(path, encoding="utf-8-sig") as f:
            data = json.load(f)
        for e in data.get("entries", []):
            text = (e.get("text") or "").strip()
            if not text:
                continue
            who = (e.get("speakerDisplayName") or "Unknown").replace(">", "")
            out.append("%s --> %s" % (ts(e.get("startOffset")), ts(e.get("endOffset"))))
            out.append("<v %s>%s</v>" % (who, text))
            out.append("")
    sys.stdout.write("\n".join(out))


if __name__ == "__main__":
    main()
