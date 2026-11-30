#!/bin/sh
# Starts the auction-data update on GitHub at the right Nairobi times, because GitHub's own scheduled runs
# start hours late (or not at all) on this repo. Runs on the VPS from cron at 13 minutes past every hour:
#   13 * * * * cd ~/chai-list && ./auction-pull.sh >> auction-pull.log 2>&1
# The script decides from Nairobi time (UTC+3, no daylight saving) whether this hour is an update hour,
# so the VPS clock's time zone does not matter. A run started this way begins within a minute.
# Needs auction-pull.env next to it with GITHUB_TOKEN= (a fine-grained token for maxndungu/chai-weekly
# with Actions: read and write). See deploy/listmonk/SETUP.md step 10. Never commit that file.
# Internal: do not publish these times anywhere on the site or in the newsletter.
set -e
cd "$(dirname "$0")"
[ -f auction-pull.env ] || { echo "auction-pull.env is missing: see SETUP.md step 10"; exit 1; }
set -a; . ./auction-pull.env; set +a
[ -n "$GITHUB_TOKEN" ] || { echo "GITHUB_TOKEN is empty in auction-pull.env"; exit 1; }

DAY=$(date -u -d '+3 hours' +%u)   # 1 = Monday ... 7 = Sunday, Nairobi
HOUR=$(date -u -d '+3 hours' +%H)  # Nairobi hour
case "$DAY:$HOUR" in
  1:10|1:12|1:14|1:16|1:17|2:10|2:12|2:14|2:16|2:17) ;;  # Monday and Tuesday, while the sale runs
  3:12|3:17) ;;                                          # Wednesday recheck
  5:14) ;;                                               # Friday, final figures
  *) exit 0 ;;
esac

echo "--- $(date -u '+%F %T') UTC: starting the auction-data update"
code=$(curl -sS -o auction-pull.out -w '%{http_code}' -X POST \
  -H "Authorization: Bearer $GITHUB_TOKEN" -H "Accept: application/vnd.github+json" -H "Content-Type: application/json" \
  https://api.github.com/repos/maxndungu/chai-weekly/actions/workflows/gather-sources.yml/dispatches \
  -d '{"ref":"main","inputs":{"csv_only":"true"}}')
if [ "$code" = 204 ]; then
  echo "Started."
else
  echo "GitHub refused (HTTP $code): $(cat auction-pull.out)"
  [ "$code" = 401 ] && echo "The token is wrong or has expired: make a new one (SETUP.md step 10)."
  exit 1
fi
