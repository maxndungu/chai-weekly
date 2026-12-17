# The 2026 year in review: instructions for the Wednesday 23 December 2026 draft

Sale 50 (14-15 December) is the last Mombasa sale of 2026. Its normal issue goes out on Wednesday 16 December, so
nothing from that week is lost. The Wednesday after, **23 December 2026**, the scheduled draft session writes this
review **instead of a normal issue** (Maxwell, 10 Dec 2026). It is the next issue number and goes through the same
pull request, review and merge as any issue. Everything in `tools/AUTODRAFT.md` and `tools/DRAFT_PROMPT.md` still
applies (titles and salutations, US dollars only, Sources lines, no "according to EATTA", no provisional notes, no
update schedule, never say how drafts are prepared), except where this file says otherwise.

## Figures

Run `python3 tools/year_review.py 2026` on an up-to-date `main`. It prints every auction figure the review needs,
worked out the same way as the Auctions page: the year average against 2025, kg sold, absorption, the best and
worst sales, month by month against 2025, orthodox, the long view since 2009, and the averages by origin and by
Kenyan group. Sale 50's figures are final from Friday 18 December, so the numbers are final by 23 December.

- Use only figures from that output, from the issues already published in `_posts/` (each with its own Sources),
  or from sources you open. No estimates, no rounding that changes a figure.
- The origin and Kenyan-group table comes from the auction results as far as the last sale the lot data covers
  (the output says which). If it stops before sale 50, say "to sale NN" in the text, and say in the reviewer notes
  that Maxwell's GeneralReport for sale 50 is missing (see `chai-weekly-add-sale` in project memory). Never name
  Combrok, broker files or lot records in the issue: the Sources line credits EATTA and links the Auctions page.
- In the reviewer notes, ask Maxwell to check the Kenyan-group changes on 2025 before publishing.

## Front matter

- `title`: a newspaper headline about the year at Mombasa, e.g. "2026 at Mombasa: Higher Prices on Less Tea". Title Case.
- `issue`: the next number, as usual. Add `review: 2026` on its own line (marks the edition as the year review).
- `deck`, `description`: one sentence each.
- `snapshot`, 4 items, the year not the week: `{ label: "2026 average", value: "$X.XX/kg", note: "▲ N¢ on 2025" }`,
  `{ label: "Tea sold in 2026", value: "NNN.NM kg", note: "▼ N% on 2025" }`, `{ label: "Best sale", value: "$X.XX/kg", note: "Sale NN, D Mon" }`,
  `{ label: "Absorption", value: "NN.N%", note: "NN.N% in 2025" }`. Never a label starting "Mombasa" (the ticker
  shows the latest sale itself).
- `stories`: 8, using the section names and anchors below (the email and front page read them).

## Sections, in this order (about 1,200 to 1,500 words)

Open with a datelined lede ("NAIROBI —") of two or three sentences: the year's average against 2025, what drove it
if published reporting says so, and the year's best sale.

1. `## The year at the auction` (section "Markets"): the year average and kg sold against 2025, absorption, first
   and last sale of the year, the halves and the strongest and weakest months (a short month-by-month table with
   `{: .auction-table}` under it is welcome). Link `[Every sale of 2026]({{ '/auctions/' | relative_url }})`.
   Then, on its own line with a blank line above and below: `{% include ad.html slot="issue" %}`
2. `## Best and worst sales` (section "Markets"): a bulleted list: highest and lowest average, most and least tea
   sold, the biggest weekly rise and fall. One line of context each only where a published issue or report gives
   the reason (link it).
3. `## Kenyan tea by group` (section "Industry"): KTDA factories east and west of the Rift, estates and independent
   factories: 2026 average, change on 2025, kg sold. Plain words on what it means for farmers.
4. `## East Africa at Mombasa` (section "East Africa"): Uganda, Rwanda, Burundi and Tanzania teas at the auction
   (same figures), then the year's biggest East African stories from our issues, each with its link.
5. `## Orthodox's first full year` (section "Industry"): sales with orthodox, kg and average, best sale. The
   orthodox catalogue started at sale 38 of 2025, so no full-year comparison.
6. `## The stories of the year` (section "Industry"): 4 to 6 of the year's biggest tea stories from our issues
   (read every issue in `_posts/`), one short paragraph each with a bold lead-in and a link to the issue
   (`{{ '/issues/...' | relative_url }}` style, as the archive page builds them). Check the latest position of each
   court or leadership story first (two outlets, as the drafting rules say) and report where it stands now.
7. `## Around the tea world in 2026` (section "World"): 3 or 4 short paragraphs on the year elsewhere (Sri Lanka,
   India, China, the big buyers), only from sources you open, each with its Sources.
8. `## 2026 in the long view` (section "Markets"): where 2026 ranks among the years since 2009 by yearly average,
   the last six years in one line. Link `[The long view]({{ '/auctions/' | relative_url }})`.
9. `## Looking ahead to 2027` (section "Spotlight"): the first sale of 2027 (number and date only if EATTA or a
   published report confirms it), events from `_data/events.yml` in the first months, court dates and decisions due,
   each with a link.
10. `## One number for 2026` (section "Culture" in `stories`): the year's most striking figure, in two sentences.

Each section with a fact or figure ends with an italic Sources line, as in every issue. Leave out the weekly
sections (Weather, Shamba tip, From the shamba, Factory spotlight, Tea culture, Tenders and jobs, The week ahead)
for this edition; put one line at the very end: "Chai Weekly returns on Wednesday 6 January 2027 with the first
sale of the new year." only if the first 2027 sale and Maxwell's choice for 30 December make that true (see
AUTODRAFT.md, "Christmas and New Year").

## Pull request and clip

- Title `Issue #N draft: 2026 in review: <headline>`; reviewer notes as usual, plus the checks named above.
- Step 8 of AUTODRAFT.md (the weekly clip) is replaced for this issue: the year-end clip is already made
  (`/mnt/project-files/chai-weekly-social/year-2026/`). Remake it after sale 50 is final if it was made before:
  `tools/year_clip/make.sh 2026 /mnt/project-files/chai-weekly-social/year-2026 /mnt/project-files/chai-weekly-social/music`
  and write the posts with `python3 tools/social_text.py <the review post> > /mnt/project-files/chai-weekly-social/year-2026/posts.md`.
