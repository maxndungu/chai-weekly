# Posting the weekly clip to Instagram and LinkedIn

When you merge a weekly issue, `.github/workflows/social-post.yml` waits 15 minutes and then posts that issue's clip:

- **Instagram:** the tall (9:16) clip as a Reel, also shown on the profile grid, with the Facebook/Instagram caption.
- **LinkedIn:** the square clip on the Chai Weekly page, with the LinkedIn caption and a link to the edition.

To stop a post in those 15 minutes: GitHub > Actions > **Social posts** > the run that is waiting > **Cancel workflow**.
To post an issue by hand, or try again after a failure: Actions > Social posts > **Run workflow**, give the issue file
(e.g. `_posts/2027-01-06-issue-001.md`). Tick **Only show what would be posted** to check first without posting.

Nothing posts until the secrets below are set. A network without its secrets is skipped with a note in the run.
Never put these keys in the repository or in a message: only in GitHub's secrets page.

Where to put a secret: github.com/maxndungu/chai-weekly > **Settings** > **Secrets and variables** > **Actions** >
**New repository secret**.

---

## Part A: Instagram (about 45 minutes, once)

### 1. Make the Instagram account a Business account
In the Instagram app, signed in as Chai Weekly: Profile > menu (☰) > **Account type and tools** > **Switch to
professional account** > **Business**. Pick a category such as "News & Media Website". It's free.

### 2. Connect it to a Facebook Page
Instagram posting by our own poster goes through a Facebook Page.
1. If Chai Weekly has no Facebook Page yet: facebook.com/pages/create, name it "Chai Weekly", use the green logo
   from the project's `chai-weekly-social/logo/` folder.
2. On the Page: **Settings** > **Linked accounts** > **Instagram** > **Connect account**, and sign in to the
   Chai Weekly Instagram.

### 3. Make a Meta developer app
1. Go to developers.facebook.com, sign in with the Facebook account that runs the Page, and click **Get started**
   (accept the terms and confirm your phone or email).
2. **My Apps** > **Create app**. Name: `Chai Weekly Poster`. Contact email: yours.
3. When asked for a use case, pick **Other**, then app type **Business**. (If Meta's screens look different,
   send a screenshot in the thread and I'll tell you which button to press.)
4. Leave the app in **Development** mode. That's enough for posting to your own account; no App Review is needed.

### 4. Get the permanent key
1. Open developers.facebook.com/tools/explorer.
2. Top right: **Meta App** = Chai Weekly Poster. **User or Page** = **Get User Access Token**.
3. Under **Permissions**, add: `instagram_basic`, `instagram_content_publish`, `pages_show_list`,
   `pages_read_engagement`, `business_management`.
4. Click **Generate Access Token**. In the Facebook window, choose the Chai Weekly Page and the Chai Weekly
   Instagram account, and allow everything.
5. Make it long-lasting: click the blue **ⓘ** beside the token > **Open in Access Token Tool** > **Extend Access
   Token** (at the bottom) > copy the new token it shows.
6. Back in the Explorer, paste that new token into **Access Token**, put this in the query box and press **Submit**:
   `me/accounts?fields=name,access_token,instagram_business_account`
7. In the answer, find Chai Weekly. Copy two things:
   - the long `access_token` (this Page key never expires),
   - the `id` inside `instagram_business_account` (a number starting 178...).
8. Check: paste the Page key into developers.facebook.com/tools/debug/accesstoken. It should say **Expires: Never**.

### 5. Save them in GitHub
Two secrets (see "Where to put a secret" above):
- `IG_ACCESS_TOKEN` = the Page key from step 4.7
- `IG_USER_ID` = the Instagram account number from step 4.7

If you change your Facebook password, the key stops working: repeat step 4 and replace `IG_ACCESS_TOKEN`.

---

## Part B: LinkedIn through Buffer (about 15 minutes, once)

Buffer's free plan lets our poster send to LinkedIn through Buffer's API, until LinkedIn approves our own app (part C).
1. Sign up free at buffer.com.
2. **Connect a channel** > **LinkedIn** > choose **Page** (not your personal profile) > Chai Weekly.
   You must be an admin of the LinkedIn page.
3. Open publish.buffer.com/settings/api and **create an API key**. Copy it.
4. Save it as GitHub secret `BUFFER_API_KEY`.

The free plan allows 3 channels, so Instagram or Facebook can be added later if ever needed.

---

## Part C: Apply for LinkedIn's own posting access (optional, slow)

LinkedIn lets apps post to company pages only after it approves them for its **Community Management API**. It
asks for a registered business, a business email and a privacy policy page, and often turns down small pages.
If it refuses, Buffer (part B) simply carries on. If you want to try:
1. linkedin.com/developers/apps/new. App name `Chai Weekly Poster`; LinkedIn Page: Chai Weekly; privacy policy
   URL: chaiweekly.co.ke/privacy/ (ask me to add that page first: the site doesn't have one yet); logo: the green logo.
2. On the app's **Settings** tab, click **Verify** next to the company and open the link as the page's super admin.
3. On the **Products** tab, request **Community Management API** and fill in the form. Use
   newsletter@chaiweekly.co.ke as the email (LinkedIn rejects Gmail addresses). Use case: "We post our own
   newsletter's weekly video and link to our own company page, once a week."
4. Important: if LinkedIn says no, you can't apply again with the same app; a new app is needed.
5. When it's approved, tell me: I'll finish the straight-to-LinkedIn part and set `social_linkedin: "direct"` in
   `_config.yml`.

---

## Settings (in `_config.yml`)
- `social_autopost_minutes`: wait after a merge (`"15"`). Empty = never post on merge, only by hand.
- `social_instagram`: `"direct"` or `"off"`.
- `social_linkedin`: `"buffer"`, `"direct"` (after LinkedIn approval) or `"off"`.
