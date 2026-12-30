"""Posts an issue's weekly clip to Instagram and LinkedIn (our own poster).

    python3 tools/social_post.py _posts/2027-01-06-issue-001.md            # post it
    python3 tools/social_post.py _posts/2027-01-06-issue-001.md --dry-run  # show what would be posted

Run by .github/workflows/social-post.yml when an issue is merged. The clips live in
assets/social/<issue file name>/ (story.mp4 = 9:16 for Instagram Reels, square.mp4 = 1:1 for LinkedIn); the draft
session puts them in the draft pull request (tools/AUTODRAFT.md step 8). Captions come from tools/social_text.py,
so they match what was published.

Where each network goes is set in _config.yml (social_instagram, social_linkedin):
  direct  = straight to the network from here
  buffer  = through Buffer's API (free plan; LinkedIn only for now)
  off     = don't post there
Secrets (GitHub repo secrets, never in the repo; set-up in deploy/social/SETUP.md):
  IG_USER_ID, IG_ACCESS_TOKEN   Instagram professional account id and its Facebook Page token (never expires)
  BUFFER_API_KEY                Buffer API key (publish.buffer.com/settings/api)
A network whose secrets are missing is skipped with a note, so nothing breaks before set-up is finished.
"""
import base64
import json
import os
import pathlib
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
GRAPH = "https://graph.facebook.com/" + os.environ.get("META_GRAPH_VERSION", "v26.0")
BUFFER = "https://api.buffer.com"
BUFFER_UPLOAD = "https://uploads.buffer.com/uploads"


class Skip(Exception):
    """Not an error: this network isn't set up (yet)."""


def cfg(key):
    m = re.search(rf'^{key}:\s*"?([^"\n#]*)', (ROOT / "_config.yml").read_text(), re.M)
    return m[1].strip() if m else ""


def http(url, data=None, headers=None, method=None, timeout=120):
    """Returns (status, headers, parsed JSON or text). Never raises on HTTP errors."""
    if isinstance(data, dict):
        data = urllib.parse.urlencode(data).encode()
    req = urllib.request.Request(url, data=data, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            status, hdrs, body = r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        status, hdrs, body = e.code, dict(e.headers), e.read()
    try:
        return status, hdrs, json.loads(body or b"null")
    except ValueError:
        return status, hdrs, body.decode("utf-8", "replace")


def sections(post):
    """The posts.md text from social_text.py, split by '## Heading'."""
    out = subprocess.run([sys.executable, str(ROOT / "tools/social_text.py"), str(post)],
                         check=True, capture_output=True, text=True).stdout
    parts = re.split(r"^## (.+)$", out, flags=re.M)
    return {parts[i].strip(): parts[i + 1].strip() for i in range(1, len(parts), 2)}


def wait_until_live(url, path, minutes=20):
    """The site rebuilds a minute or two after a merge; Instagram fetches the clip from it."""
    size = path.stat().st_size
    for _ in range(minutes * 2):
        status, hdrs, _ = http(url, method="HEAD", timeout=30)
        if status == 200 and int(hdrs.get("Content-Length", hdrs.get("content-length", size))) == size:
            return
        time.sleep(30)
    raise RuntimeError(f"{url} is not on the site after {minutes} minutes")


# ---- Instagram, straight (Instagram Graph API through the Facebook Page) ----

def instagram_direct(caption, clip, clip_url, dry):
    uid, token = os.environ.get("IG_USER_ID"), os.environ.get("IG_ACCESS_TOKEN")
    if not (uid and token):
        raise Skip("IG_USER_ID / IG_ACCESS_TOKEN secrets are not set yet (deploy/social/SETUP.md part A)")
    if dry:
        return f"would post {clip_url} as a Reel to Instagram account {uid}"
    wait_until_live(clip_url, clip)
    st, _, r = http(f"{GRAPH}/{uid}/media", {"media_type": "REELS", "video_url": clip_url, "caption": caption,
                                              "share_to_feed": "true", "access_token": token})
    if st != 200 or "id" not in r:
        raise RuntimeError(f"Instagram refused the clip (HTTP {st}): {r}")
    container = r["id"]
    for _ in range(40):                      # Instagram processes the video; usually under 2 minutes
        time.sleep(15)
        st, _, r = http(f"{GRAPH}/{container}?fields=status_code,status&access_token={token}")
        code = (r or {}).get("status_code") if isinstance(r, dict) else None
        if code == "FINISHED":
            break
        if code in ("ERROR", "EXPIRED"):
            raise RuntimeError(f"Instagram could not process the clip: {r}")
    else:
        raise RuntimeError("Instagram was still processing the clip after 10 minutes")
    st, _, r = http(f"{GRAPH}/{uid}/media_publish", {"creation_id": container, "access_token": token})
    if st != 200 or "id" not in r:
        raise RuntimeError(f"Instagram did not publish (HTTP {st}): {r}")
    return f"posted to Instagram (media {r['id']})"


# ---- Buffer (free plan API) ----

def buffer_gql(key, query, variables=None):
    st, _, r = http(BUFFER, json.dumps({"query": query, "variables": variables or {}}).encode(),
                    {"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    if st == 401:
        raise RuntimeError("Buffer rejected the API key: make a new one (deploy/social/SETUP.md part B)")
    if st != 200 or not isinstance(r, dict) or r.get("errors"):
        raise RuntimeError(f"Buffer error (HTTP {st}): {r}")
    return r["data"]


def buffer_post(service, caption, clip, dry):
    key = os.environ.get("BUFFER_API_KEY")
    if not key:
        raise Skip("BUFFER_API_KEY secret is not set yet (deploy/social/SETUP.md part B)")
    org = buffer_gql(key, "query { account { organizations { id } } }")["account"]["organizations"][0]["id"]
    lit = lambda v: json.dumps(v, ensure_ascii=False)  # values go in as GraphQL string literals
    chans = buffer_gql(key, f"query {{ channels(input: {{organizationId: {lit(org)}}}) {{ id service name }} }}")["channels"]
    chan = next((c for c in chans if c["service"].lower() == service), None)
    if not chan:
        raise Skip(f"no {service} channel is connected in Buffer yet")
    if dry:
        return f"would post {clip.name} to Buffer channel '{chan['name']}' ({service})"
    meta = ",".join(f"{k} {base64.b64encode(v.encode()).decode()}"
                    for k, v in (("filename", clip.name), ("organizationId", org)))
    st, hdrs, r = http(BUFFER_UPLOAD, clip.read_bytes(), {
        "Authorization": f"Bearer {key}", "Tus-Resumable": "1.0.0", "Content-Type": "application/offset+octet-stream",
        "Upload-Length": str(clip.stat().st_size), "Upload-Metadata": meta}, timeout=600)
    if st not in (200, 201):
        raise RuntimeError(f"Buffer refused the clip upload (HTTP {st}): {r}")
    asset = (r.get("id") or (r.get("asset") or {}).get("id")) if isinstance(r, dict) else None
    asset = asset or (hdrs.get("Location") or hdrs.get("location") or "").rstrip("/").rsplit("/", 1)[-1]
    if not asset:
        raise RuntimeError(f"Buffer gave no asset id for the upload: {r}")
    wait = 5
    for _ in range(15):
        time.sleep(wait); wait = min(wait * 2, 60)
        edges = buffer_gql(key, f"query {{ assets(input: {{organizationId: {lit(org)}, ids: [{lit(asset)}]}})"
                                " { edges { node { id status } } } }")["assets"]["edges"]
        status = edges[0]["node"]["status"] if edges else ""
        if status == "ready":
            break
        if status == "failed":
            raise RuntimeError("Buffer could not process the clip")
    else:
        raise RuntimeError("Buffer was still processing the clip after 10 minutes")
    q = (f"mutation {{ createPost(input: {{channelId: {lit(chan['id'])}, text: {lit(caption)}, "
         f"schedulingType: automatic, mode: shareNow, assets: [{{video: {{id: {lit(asset)}}}}}]}}) {{ "
         "... on PostActionSuccess { post { id } } ... on MutationError { message } } }")
    res = buffer_gql(key, q)["createPost"]
    if "post" not in res:
        raise RuntimeError(f"Buffer did not accept the post: {res.get('message')}")
    return f"sent to {service} through Buffer (post {res['post']['id']})"


def linkedin_direct(caption, clip, dry):
    # Ready for when LinkedIn approves our app for its Community Management API (deploy/social/SETUP.md part C).
    raise Skip("straight-to-LinkedIn posting waits for LinkedIn's approval; set social_linkedin: buffer meanwhile")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    dry = "--dry-run" in sys.argv
    post = pathlib.Path(args[0])
    folder = ROOT / "assets/social" / post.stem
    story, square = folder / "story.mp4", folder / "square.mp4"
    if not story.exists() and not square.exists():
        print(f"{post.name}: no clip in assets/social/{post.stem}/, nothing to post.")
        return 0
    text = sections(post)
    site = (cfg("canonical_url") or cfg("url")).rstrip("/")
    failed = False
    jobs = [("Instagram", cfg("social_instagram") or "off", story, text.get("Facebook and Instagram", "")),
            ("LinkedIn", cfg("social_linkedin") or "off", square, text.get("LinkedIn", ""))]
    for name, route, clip, caption in jobs:
        try:
            if route == "off":
                raise Skip("turned off in _config.yml")
            if not clip.exists():
                raise Skip(f"no {clip.name} in assets/social/{post.stem}/")
            if dry:
                print(f"--- {name} caption ---\n{caption}\n")
            url = f"{site}/assets/social/{post.stem}/{clip.name}"
            if name == "Instagram":
                msg = instagram_direct(caption, clip, url, dry) if route == "direct" else \
                      buffer_post("instagram", caption, clip, dry)
            else:
                msg = linkedin_direct(caption, clip, dry) if route == "direct" else \
                      buffer_post("linkedin", caption, clip, dry)
            print(f"{name}: {msg}")
        except Skip as e:
            print(f"{name}: skipped, {e}")
        except Exception as e:                     # one network failing doesn't stop the other
            print(f"{name}: FAILED, {e}")
            failed = True
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
