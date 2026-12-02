#!/bin/sh
# Starts the auction-data update on GitHub at the right Nairobi times, because GitHub's own scheduled runs
# start hours late (or not at all) on this repo. Runs on the VPS from cron every 15 minutes (on the hour, 15, 30 and 45 past):
#   0,15,30,45 * * * * cd ~/chai-list && ./auction-pull.sh >> auction-pull.log 2>&1
# On Mondays and Tuesdays (sale days) it updates every 15 minutes from 08:00 to 17:00 Nairobi (Maxwell, 1 Dec).
# The script decides from Nairobi time (UTC+3, no daylight saving) whether this hour is an update hour,
# so the VPS clock's time zone does not matter. A run started this way begins within a minute.
# Needs auction-pull.env next to it with GITHUB_TOKEN= (a fine-grained token for maxndungu/chai-weekly
# with Actions: read and write). See deploy/listmonk/SETUP.md step 10. Never commit that file.
# Early on Wednesday it also starts the news collection for the draft (news only, the auction data files are left
# alone), with a second try if today's sources file is still missing, so the draft session (03:47 Nairobi)
# finds the file and Maxwell has the draft by 07:00 (Maxwell, 2 Dec).
# Internal: do not publish these times anywhere on the site or in the newsletter.
set -e
cd "$(dirname "$0")"
[ -f auction-pull.env ] || { echo "auction-pull.env is missing: see SETUP.md step 10"; exit 1; }
set -a; . ./auction-pull.env; set +a
[ -n "$GITHUB_TOKEN" ] || { echo "GITHUB_TOKEN is empty in auction-pull.env"; exit 1; }

NOW=$(date -u -d '+3 hours' +%u:%H:%M)   # Nairobi: weekday (1 = Monday) : hour : minute
DAY=${NOW%%:*}; HM=${NOW#*:}; HOUR=${HM%%:*}; MIN=${HM#*:}
SLOT=$(( ${MIN#0} / 15 * 15 ))           # which quarter-hour slot this run is (cron runs at :00, :15, :30, :45)
INPUTS='{"csv_only":"true"}'
WHAT="auction-data update"
case "$DAY:$HOUR:$SLOT" in
  3:01:0|3:02:30)                                         # Wednesday news for the draft, then a second try
    TODAY=$(date -u -d '+3 hours' +%F)
    if [ "$HOUR" = 02 ] && curl -sSf -o /dev/null -H "Authorization: Bearer $GITHUB_TOKEN" \
         "https://api.github.com/repos/maxndungu/chai-weekly/contents/sources/$TODAY.md?ref=main"; then
      exit 0                                              # the first run already saved today's file
    fi
    INPUTS='{"news_only":"true"}'; WHAT="Wednesday news collection" ;;
  [12]:0[89]:*|[12]:1[0-6]:*|[12]:17:0) ;;                # sale days: every 15 minutes, 08:00 to 17:00
  3:12:0|3:17:0) ;;                                       # Wednesday recheck
  5:14:0) ;;                                              # Friday, final figures
  *) exit 0 ;;
esac

echo "--- $(date -u '+%F %T') UTC: starting the $WHAT"
code=$(curl -sS -o auction-pull.out -w '%{http_code}' -X POST \
  -H "Authorization: Bearer $GITHUB_TOKEN" -H "Accept: application/vnd.github+json" -H "Content-Type: application/json" \
  https://api.github.com/repos/maxndungu/chai-weekly/actions/workflows/gather-sources.yml/dispatches \
  -d "{\"ref\":\"main\",\"inputs\":$INPUTS}")
if [ "$code" = 204 ]; then
  echo "Started."
else
  echo "GitHub refused (HTTP $code): $(cat auction-pull.out)"
  [ "$code" = 401 ] && echo "The token is wrong or has expired: make a new one (SETUP.md step 10)."
  exit 1
fi
