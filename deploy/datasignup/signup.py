"""Sign-up helper on the VPS: the detailed auction statistics (/data-signup) and the newsletter (/news-signup).

The site form posts to https://list.chaiweekly.co.ke/data-signup. listmonk's own public form only takes
an email and a name, so this small helper adds the reader to the "Auction data" list through the listmonk
API with their company and role saved on their record (attributes data_company, data_role), then sends them
back to the site. Readers count straight away (Maxwell, 2026-12-22): no confirmation email, the sign-up is
saved as confirmed even though the lists in listmonk are still set to double opt-in.
/news-signup does the same for the free newsletter, with one question, "What do you do in tea?" (attribute
role), so the launch can count how many new readers come from the tea trade.
Standard library only. Settings come from the environment (see docker-compose.yml and SETUP.md):
  LISTMONK_URL        http://chai-listmonk:9000 (inside Docker)
  LISTMONK_API_USER   API user with subscribers get+manage (the "drafts" user works)
  LISTMONK_API_TOKEN  its token
  DATA_LIST_ID        number of the "Auction data" list
  NEWS_LIST_ID        number of the weekly newsletter list (for the "also send me the newsletter" box)
  SITE_URL            https://chaiweekly.co.ke (where readers may be sent back to)
"""
import http.server, json, os, re, sys, urllib.error, urllib.parse, urllib.request

ROLES = {"grower", "factory", "broker", "buyer", "warehouse", "researcher", "other"}
NEWS_ROLES = ROLES | {"reader"}
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def env(name, default=""):
    return os.environ.get(name, default).strip()


def api(method, path, body=None):
    req = urllib.request.Request(env("LISTMONK_URL").rstrip("/") + path, method=method,
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": f"token {env('LISTMONK_API_USER')}:{env('LISTMONK_API_TOKEN')}", "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read() or b"{}")


def clean(value, limit):
    return re.sub(r"\s+", " ", value or "").strip()[:limit]


def sign_up(form):
    """Adds the reader. Returns "ok", "bad" (form not filled in properly) or "error" (listmonk failed)."""
    if form.get("nonce"):  # hidden spam trap
        return "ok"
    email = clean(form.get("email"), 200).lower()
    name, company = clean(form.get("name"), 120), clean(form.get("company"), 160)
    role = form.get("role", "") if form.get("role", "") in ROLES else "other"
    if not EMAIL.match(email) or not name or not company:
        return "bad"
    lists = [int(env("DATA_LIST_ID"))]
    if form.get("newsletter") and env("NEWS_LIST_ID"):
        lists.append(int(env("NEWS_LIST_ID")))
    return add(email, name, lists, {"data_company": company, "data_role": role, "data_signup": "auction-stats"})


def news_sign_up(form):
    """Adds a newsletter reader with their answer to "What do you do in tea?". Same results as sign_up."""
    if form.get("nonce"):  # hidden spam trap
        return "ok"
    email = clean(form.get("email"), 200).lower()
    role = form.get("role", "")
    if not EMAIL.match(email) or not env("NEWS_LIST_ID"):
        return "bad" if env("NEWS_LIST_ID") else "error"
    # Left blank: no role saved, so a reader who answered before keeps their answer.
    name = clean(form.get("name"), 60)
    if not name:
        return "bad"
    return add(email, name, [int(env("NEWS_LIST_ID"))], {"role": role} if role in NEWS_ROLES else {})


def find(email):
    """The subscriber with this email, or None. Uses listmonk's plain search (name or email), not the SQL
    "query" filter: since listmonk v5 that filter needs the extra subscribers:sql_query permission, which the
    drafts API user doesn't have (listmonk answered 403 and returning readers got the error page)."""
    q = urllib.parse.urlencode({"search": "^" + re.escape(email) + "$", "per_page": 50})
    found = api("GET", f"/api/subscribers?{q}")["data"]["results"]
    return next((s for s in found if (s.get("email") or "").lower() == email), None)


def add(email, name, lists, attribs):
    """Puts the reader on the lists, already confirmed (no confirmation email), with the attributes. Keeps an
    existing reader's other lists. A reader who left a list before and signs up again is put back on it."""
    name = name or email.split("@")[0]
    try:
        try:
            api("POST", "/api/subscribers", {"email": email, "name": name, "status": "enabled", "lists": lists,
                                             "attribs": attribs, "preconfirm_subscriptions": True})
            return "ok"
        except urllib.error.HTTPError as e:
            if e.code != 409:  # 409: already on a list (e.g. the newsletter); add them to this one too
                raise
        s = find(email)
        if not s:
            print("listmonk failed: said the email exists but the search did not find it", file=sys.stderr, flush=True)
            return "error"
        have = [l["id"] for l in s.get("lists", []) if l.get("subscription_status") != "unsubscribed"]
        api("PUT", f"/api/subscribers/{s['id']}", {
            "email": s["email"], "name": given if (given := clean(name, 120)) and given != email.split("@")[0] else (s.get("name") or name), "status": s.get("status", "enabled"),
            "lists": sorted(set(have + lists)), "attribs": {**(s.get("attribs") or {}), **attribs},
            "preconfirm_subscriptions": True})
        # The update above can't change a list the reader once unsubscribed from (or, on older listmonk, one
        # still waiting for confirmation), so mark this form's lists confirmed directly.
        api("PUT", "/api/subscribers/lists", {"ids": [s["id"]], "action": "add", "target_list_ids": lists,
                                               "status": "confirmed"})
        return "ok"
    except Exception as e:  # never show the reader a server error page; log and send them back
        print("listmonk failed:", repr(e), file=sys.stderr, flush=True)
        return "error"


def back_to(next_url, result):
    site = env("SITE_URL", "https://chaiweekly.co.ke").rstrip("/") + "/"
    if not next_url.startswith(site):
        next_url = site
    return next_url + ("&" if "?" in next_url else "?") + "signup=" + result


class Handler(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path.rstrip("/")
        handler = {"/data-signup": sign_up, "/news-signup": news_sign_up}.get(path)
        if not handler:
            return self.send_error(404)
        size = min(int(self.headers.get("Content-Length") or 0), 8192)
        form = {k: v[0] for k, v in urllib.parse.parse_qs(self.rfile.read(size).decode("utf-8", "replace")).items()}
        result = handler(form)
        print(path.strip("/") + ":", result, flush=True)  # no names or emails in the log
        self.send_response(303)
        self.send_header("Location", back_to(form.get("next", ""), result))
        self.end_headers()

    def do_GET(self):
        self.send_response(303)
        self.send_header("Location", env("SITE_URL", "https://chaiweekly.co.ke"))
        self.end_headers()

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    http.server.ThreadingHTTPServer(("0.0.0.0", 8080), Handler).serve_forever()
