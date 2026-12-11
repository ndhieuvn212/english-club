#!/bin/bash
# Day apps-script/ len Google Apps Script va cap nhat Web app (giu nguyen URL).
# Lan dau: bat Apps Script API o https://script.google.com/home/usersettings, roi chay: clasp login
set -e
cd "$(dirname "$0")"
DEPLOYMENT_ID="AKfycbwqYGRHtiCKtdBpcWwJMN1v9VYeuJj3DIQsLxG5Zy8cCdoXrbpEzfNmUKqAZvEvgDu43A"
clasp push -f
clasp deploy -i "$DEPLOYMENT_ID" -d "${1:-Update $(date '+%Y-%m-%d %H:%M')}"
echo "Done – backend updated, Web app URL unchanged."
