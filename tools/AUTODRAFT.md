# Automatic weekly draft: instructions for Claude

A scheduled Claude session follows this file every Wednesday at about 03:47 Nairobi time, after
the early-morning "Gather sources" run (started around 01:00 Nairobi by the VPS and by GitHub, retried at about 02:30) has committed `sources/YYYY-MM-DD.md`. The goal is a finished
draft waiting as a pull request by 07:00 Nairobi, when Maxwell reviews it: open the pull request before step 8 (the social clip), and don't stop to ask questions (put them in the reviewer notes). Publishing is on Wednesdays because the Mombasa auction runs on Monday (sometimes into Tuesday): use that sale's final figures and the reporting published on Monday-Tuesday to build the week's narrative. The draft is for Maxwell's ~15 minute review. Merging the pull request
publishes the issue to the site; nothing goes live without that merge.

## Christmas and New Year (2026-27)

Check today's date against this list before step 3; it overrides the usual issue where it applies.

- **Wednesday 16 December 2026**: the usual issue (Sale 50, the last sale of 2026). See `tools/MUST_INCLUDE.md`.
- **Wednesday 23 December 2026**: the 2026 year in review, not a normal issue. Follow `tools/YEAR_REVIEW_2026.md`
  in place of DRAFT_PROMPT.md's section list (DRAFT_PROMPT.md's rules on style, names, prices and sources still apply).
- **Wednesday 30 December 2026**: no issue (no auction that week; the paper takes a break). Don't open a pull
  request or start the reader-numbers workflow; say in one line that there is no issue this week.
- **Any other Wednesday with no new Mombasa sale** (the newest sale in `_data/mombasa_eatta_sales.csv` is the same
  one last week's issue reported, e.g. 6 January 2027 if the first sale of 2027 is not until 11 January): draft the
  usual issue without new auction figures. The auction this week opens with one line, "There was no sale at Mombasa
  this week; sale N on D Month is the first of 2027." (only with a date EATTA or a published report confirms, else
  "the auction resumes in January"), then the auctions-around-the-world table as usual. The snapshot leaves out the
  Mombasa items (the ticker shows the latest sale itself) and uses other markets or the year's figures. The clip
  (step 8) has no auction scene then; that is fine.
- **First issue after sale 1 of 2027**: compare sale 1 with sale 50 of 2026 ("on sale 50 of 2026", not "on the
  week") and with sale 1 of 2026 ("a year ago"). The snapshot's year item becomes "2027 average" only from sale 2;
  with one sale, use "2026 average" with the full-year figure from `tools/year_review.py 2026`.

## Steps

1. Work in the `maxndungu/chai-weekly` repo, on an up-to-date `main`.
2. Find today's `sources/<today>.md` on `main`. GitHub sometimes starts scheduled jobs hours late, so if it is
   missing, start a news-only run of "Gather sources" (it leaves the auction data files alone):
   `gh api -X POST repos/maxndungu/chai-weekly/actions/workflows/gather-sources.yml/dispatches -f ref=main -f 'inputs[news_only]=true'`
   It takes about 5 minutes; wait for the file to appear on `main`, then pull. Never start it without `news_only`
   (that would also rewrite the auction data files, which update on Tuesdays and Fridays only). If the run fails
   or can't be started, run `python3 tools/gather.py` yourself; if that cannot reach the feeds either, use
   `_data/mombasa_eatta_sales.csv` for the Mombasa figures and web search for the news sections, and say so in
   the reviewer notes.
3. If any post in `_posts/` has `preview: true` (a test edition), delete it in your branch first and ignore it when numbering. Work out the next issue number: one volume per calendar year (2026 = Vol. I, 2027 = Vol. II), and numbers start again at 1 in each volume (Maxwell, 23 Dec 2026). So the number is the highest `issue:` among this year's posts in `_posts/` + 1, or 1 if none is dated this year yet (6 January 2027 is Vol. II, No. 1). NNN below is that number, zero-padded, and YYYY is this year. Read the last issue (the newest post, which may be in last year's volume) so
   figures can be compared week on week.
4. Read `tools/DRAFT_PROMPT.md` and follow it exactly. Note: the `news.google.com` links in the sources
   file can't be fetched (robots.txt). For each story you want, search the web for its headline to get the
   publisher's own URL, read that, and cite the publisher URL. Nation (nation.africa) also refuses fetching;
   use another outlet's report of the same story. Open the actual articles and auction
   reports (the "Auction reports" section of the sources file) before using any figure. Pick
   the week's real lead story; check `tools/reports.txt` links marked "check by hand" too.
4b. Read `tools/MUST_INCLUDE.md`. Every item under "Open" must be in this issue, written as that file says; then move it to "Done" (with the volume and issue number, e.g. Vol. II, No. 1) in the same pull request, and list it in the PR notes under "Must-include items".
5. Save the issue as `_posts/<today>-issue-<NNN>.md` (NNN zero-padded, today = the Wednesday).
   Then update `_data/events.yml` (the homepage "Coming up in tea" box): read the `## events` section
   of the sources file, and add any tea-specific event in the next 12 months (fair, expo, convention,
   festival, tea day) or fix a changed date. Open the organiser's page or a news report first and put
   its link in `url`; use `month:` when only the month is known. Delete events that have ended. List
   every change under "Events" in the pull-request notes.
6. Sanity checks before committing:
   - Front matter has title, issue, deck, description, snapshot (4-5 items), stories (8: Markets, Industry, East Africa, World, Weather, Farming, Spotlight, Culture, with
     anchors that match the `##` headings as kramdown slugs).
   - Tenders and jobs: every item still open on the issue date, each with its official link; no fee-charging jobs.
   - Leadership and court stories (appointments, removals, elections): search for follow-ups from at least two outlets dated after the first report (court orders often reverse an appointment within days) and report the latest position. If only one outlet reports it, or you could not open the article yourself (e.g. Nation), leave it out of the issue and put it in the reviewer notes.
   - From the shamba: only a real reader submission (never invented); otherwise the one-line invitation.
   - Every section with a fact or figure (One number and Shamba tip included) ends with an italic Sources line of real links you opened (exceptions are listed in DRAFT_PROMPT.md).
   - The week ahead: every date confirmed by a source from this year, inside the next 10 days, with a link; drop anything older (see the Assam note in MUST_INCLUDE.md).
   - Prices: auction prices in US dollars only, no Ksh equivalents in brackets.
   - Mombasa figures: The auction this week has no "according to EATTA", no "provisional figures" note and no "could not find a broker's report" line (Maxwell, 25 Nov 2026); say in the reviewer notes that this week's sale is provisional. Last week's sale is quoted with its final figures from `_data/mombasa_eatta_sales.csv` (updated Tuesday 16:00 and Friday 14:00 Nairobi time, so last week's sale is final by then) if they changed, and the change is listed in the reviewer notes.
   - No figure without a source; anything unconfirmed goes in the reviewer notes, not the issue.
   - Combrok cross-check: copy every line of the "Cross-check: Combrok figures" block of the sources file into the reviewer notes (a difference on a final sale is marked **check**: look at EATTA again before quoting it). Prices and kg sold in the issue are EATTA's. Kg offered and the share sold (absorption) may be quoted from `_data/mombasa_combrok_sales.csv`, credited "according to Combrok's auction report". If Combrok has no row for this week's sale yet, kg offered, lots offered and lots sold come from `_data/mombasa_offered.csv` (from the auction lot list, no credit line in the issue); absorption = EATTA kg sold / that kg offered.
   - Titles and salutations: search the whole file (title, deck, snapshot, stories, body) for
     every person's name. Each one needs a correct title ("President Ruto", never bare "Ruto");
     see the "Names and titles" rule in DRAFT_PROMPT.md. Fix any bare surname before committing.
7. Create branch `draft/<YYYY>-issue-<NNN>` (if that branch already exists from an earlier closed draft, use `draft/<YYYY>-issue-<NNN>-<today>`), commit, push, and open a pull request to `main`:
   - Title: `Vol. <V>, No. <N> draft: <headline>` (V in Roman numerals, e.g. `Vol. II, No. 1 draft: ...`)
   - Body: a 3-line summary of the issue, then **Reviewer notes**: figures you could not
     confirm, contradictions between sources, and anything that needs Maxwell's judgement.
   - Assign and request review from `maxndungu`.
   - Reader numbers: start the "Reader numbers" workflow
     (`gh api -X POST repos/maxndungu/chai-weekly/actions/workflows/reader-stats.yml/dispatches -f ref=main`).
     It emails the numbers privately to Maxwell. Never put reader or subscriber numbers in the pull request,
     a commit or any file in the repository: the repository is public.
8. Make the week's social clip from the draft: `tools/weekly_clip/make.sh _posts/<today>-issue-<NNN>.md /mnt/project-files/chai-weekly-social/weekly/<YYYY>-issue-<NNN> /mnt/project-files/chai-weekly-social/music`
   (about 5 minutes; square and story MP4s, with the music tracks taking turns by issue number). Also write the
   posts to paste: `python3 tools/social_text.py _posts/<today>-issue-<NNN>.md > /mnt/project-files/chai-weekly-social/weekly/<YYYY>-issue-<NNN>/posts.md`
   (WhatsApp, Facebook/Instagram, LinkedIn, TikTok and X). Attach the two clips and posts.md in your reply to Maxwell, with one
   line saying which track the clip uses. They show the draft's figures, so if Maxwell's
   review changes the headline, snapshot or stories, make the clip again after his changes. If it fails, say so in
   one line and carry on: the clip never holds up the issue.
   Then copy the clips into the draft pull request so they post to Instagram and LinkedIn when Maxwell merges
   (.github/workflows/social-post.yml): the story MP4 as `assets/social/<today>-issue-<NNN>/story.mp4` and the
   square MP4 as `assets/social/<today>-issue-<NNN>/square.mp4` (the folder name is the issue file's name without
   `.md`), commit and push to the draft branch. When the clip is made again, replace both files in the same way.
   Add one reviewer-notes line: "Merging also posts the clip to Instagram and LinkedIn 15 minutes later." The
   captions are written from the published issue at posting time, so Maxwell's edits to it are picked up.
9. Do not merge. Do not push to `main`. If something blocks the draft, open the pull request
   anyway with what you have and explain the gap in the reviewer notes.
