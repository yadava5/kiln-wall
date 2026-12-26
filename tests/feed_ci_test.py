#!/usr/bin/env python3
"""The ci block: kiln-feed's CI watch after a push or merge, against a fake GitHub.

    python3 tests/feed_ci_test.py

The fake GitHub is an HTTP server on 127.0.0.1 (stopped after each test) answering the
REST paths the watch uses, with ETags, 304s and rate-limit answers the way api.github.com
gives them. CITest drives the CI class in process on a made-up clock; ServeCITest runs
`--serve` in a scratch HOME (KILN_GITHUB_API pointed at the stub) to check that a ci state
change is pushed between periods. Every repo, login and sha here is invented.
"""
import hashlib
import http.server
import json
import os
import sys
import tempfile
import threading
import time
import unittest
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
FEED = os.path.join(HERE, "..", "feed", "kiln-feed.py")
REPO = "octo/demo"


def iso(t):
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))


def sha(n):
    return hashlib.sha1(str(n).encode()).hexdigest()


def run(rid, name, status, conclusion=None, created=0.0, updated=None):
    return {"id": rid, "name": name, "status": status, "conclusion": conclusion, "run_attempt": 1,
            "created_at": iso(created), "updated_at": iso(updated if updated is not None else created),
            "html_url": "https://example.test/%s/actions/runs/%d" % (REPO, rid)}


def push(eid, t, head, branch="main", repo=REPO):
    return {"id": str(eid), "type": "PushEvent", "created_at": iso(t), "repo": {"name": repo},
            "payload": {"ref": "refs/heads/" + branch, "head": head, "before": sha("b")}}


class Hub:
    """What the fake GitHub knows, and every request it answered."""

    def __init__(self):
        self.lk = threading.Lock()
        self.workflows = {REPO: [{"name": "ci", "state": "active", "path": ".github/workflows/ci.yml"}]}
        self.runs = {}                   # sha -> [run]
        self.jobs = {}                   # run id -> [job]
        self.refs = {}                   # (repo, branch) -> sha
        self.events = []
        self.fail = []                   # (status, headers) answered next, one per request
        self.log = []                    # (time, path, if-none-match, status)

    def answer(self, method, path, inm):
        u = urllib.parse.urlparse(path)
        q = dict(urllib.parse.parse_qsl(u.query))
        p = u.path.strip("/").split("/")
        with self.lk:
            if self.fail and p[0] == "repos":
                st, hd = self.fail.pop(0)
                return st, hd, {"message": "no"}
            if method == "POST" and p == ["graphql"]:
                return 200, {}, {"data": {"viewer": {"login": "octo", "contributionsCollection": {
                    "contributionCalendar": {"totalContributions": 0, "weeks": []},
                    "totalCommitContributions": 0, "totalPullRequestContributions": 0,
                    "totalIssueContributions": 0, "commitContributionsByRepository": []}}}}
            if p[:1] == ["users"] and p[2:] == ["events"]:
                return 200, {"X-Poll-Interval": "60"}, list(self.events)
            if p[:1] != ["repos"] or len(p) < 4:
                return 404, {}, {"message": "Not Found"}
            repo = "/".join(p[1:3])
            rest = p[3:]
            if rest == ["actions", "workflows"]:
                if repo not in self.workflows:
                    return 404, {}, {"message": "Not Found"}
                wf = self.workflows[repo]
                return 200, {}, {"total_count": len(wf), "workflows": wf}
            if rest[:2] == ["git", "ref"]:
                s = self.refs.get((repo, "/".join(rest[3:])))
                return (200, {}, {"object": {"sha": s}}) if s else (404, {}, {"message": "Not Found"})
            if rest == ["actions", "runs"]:
                rs = self.runs.get(q.get("head_sha"), [])
                return 200, {}, {"total_count": len(rs), "workflow_runs": rs}
            if rest[:2] == ["actions", "runs"] and rest[3:] == ["jobs"]:
                js = self.jobs.get(int(rest[2]), [])
                return 200, {}, {"total_count": len(js), "jobs": js}
        return 404, {}, {"message": "Not Found"}


class Stub:
    def __init__(self, hub):
        self.hub = hub

        class H(http.server.BaseHTTPRequestHandler):
            def _go(self, method):
                if method == "POST":
                    self.rfile.read(int(self.headers.get("Content-Length") or 0))
                inm = self.headers.get("If-None-Match")
                st, hd, body = hub.answer(method, self.path, inm)
                data = json.dumps(body).encode()
                etag = '"%s"' % hashlib.sha256(data).hexdigest()[:20]
                if st == 200 and inm == etag:
                    st, data = 304, b""
                with hub.lk:                 # before the answer: the caller may count at once
                    hub.log.append((time.time(), self.path, inm, st))
                self.send_response(st)
                for k, v in hd.items():
                    self.send_header(k, v)
                if st in (200, 304):
                    self.send_header("ETag", etag)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def do_GET(self):
                self._go("GET")

            def do_POST(self):
                self._go("POST")

            def log_message(self, *a):
                pass

        self.srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.url = "http://127.0.0.1:%d" % self.srv.server_address[1]
        self.t = threading.Thread(target=self.srv.serve_forever, daemon=True)
        self.t.start()

    def close(self):
        self.srv.shutdown()
        self.srv.server_close()
        self.t.join(5)


def feed_module(home):
    """kiln-feed.py as a module whose paths derive from a scratch HOME (its main() is not run)."""
    import importlib.util
    old = os.environ.get("HOME")
    os.environ["HOME"] = home
    try:
        spec = importlib.util.spec_from_file_location("kiln_feed_ci_test", FEED)
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
    finally:
        os.environ["HOME"] = old
    return m


class CITest(unittest.TestCase):
    """The CI class on a made-up clock: every poll runs inline (get(now, wait=True))."""

    @classmethod
    def setUpClass(cls):
        cls.home = tempfile.mkdtemp(prefix="kfci")
        os.makedirs(os.path.join(cls.home, ".claude", "cache"))
        os.environ["no_proxy"] = "*"     # urllib: straight to 127.0.0.1, no system proxy
        cls.F = feed_module(cls.home)

    def setUp(self):
        os.environ.pop("KILN_GITHUB", None)
        self.hub = Hub()
        self.stub = Stub(self.hub)
        self.addCleanup(self.stub.close)
        gh = self.F.GitHub()
        gh.API, gh.token = self.stub.url, "test-token"
        self.ci = self.F.CI(gh)
        self.T = 1.8e9                    # the push, on the made-up clock
        self.sha = sha(1)

    def open(self, at=None, t=None):
        """The first events read after start sees one push of self.sha at T."""
        self.ci.saw([push(7, self.T if t is None else t, self.sha)], self.T + 1 if at is None else at)

    def at(self, dt):
        """The ci list at T + dt (polling inline when a poll is due)."""
        return self.ci.get(self.T + dt, wait=True)

    def requests(self, part="/actions/runs?"):
        return [x for x in self.hub.log if part in x[1]]

    def one(self, dt):
        got = self.at(dt)
        self.assertEqual(len(got), 1, got)
        return got[0]

    def test_push_waiting_then_running_then_passed(self):
        self.open()
        e = self.one(2)
        self.assertEqual((e["state"], e["done"], e["total"]), ("waiting", 0, 0))
        self.assertEqual((e["repo"], e["sha"], e["branch"], e["trigger"]),
                         (REPO, self.sha[:7], "main", "push"))
        self.assertEqual(e["started"], round(self.T))
        self.assertIsNone(e["finished"])
        self.assertEqual(e["url"], self.stub.url + "/" + REPO + "/actions")
        T = self.T
        self.hub.runs[self.sha] = [run(1, "ci", "completed", "success", T + 5, T + 20),
                                   run(2, "lint", "in_progress", None, T + 5),
                                   run(3, "docs", "queued", None, T + 6)]
        e = self.one(25)
        self.assertEqual((e["state"], e["done"], e["total"]), ("running", 1, 3))
        self.hub.runs[self.sha] = [run(1, "ci", "completed", "success", T + 5, T + 20),
                                   run(2, "lint", "completed", "success", T + 5, T + 40),
                                   run(3, "docs", "completed", "skipped", T + 6, T + 41)]
        e = self.one(50)
        # every run done, but the push is under LATE_S old: a late run may yet be created
        self.assertEqual((e["state"], e["done"], e["total"]), ("running", 3, 3))
        e = self.one(75)
        self.assertEqual((e["state"], e["done"], e["total"]), ("passed", 3, 3))
        self.assertEqual(e["finished"], round(T + 41))
        self.assertEqual(e["failing"], [])
        self.assertTrue(e["url"].endswith("/runs/3"), e["url"])

    def test_a_failure_names_the_job(self):
        self.open()
        T = self.T
        self.hub.runs[self.sha] = [run(11, "ci", "completed", "failure", T + 5, T + 70),
                                   run(12, "lint", "completed", "success", T + 5, T + 30)]
        self.hub.jobs[11] = [{"name": "scrub", "conclusion": "success"},
                             {"name": "build (macos)", "conclusion": "failure"},
                             {"name": "designs", "conclusion": "cancelled"}]
        e = self.one(80)
        self.assertEqual(e["state"], "failed")
        self.assertEqual(e["failing"], ["build (macos)"])
        self.assertTrue(e["url"].endswith("/runs/11"), e["url"])
        self.assertEqual(len(self.requests("/runs/11/jobs")), 1)
        self.at(200)
        self.assertEqual(len(self.requests("/jobs")), 1, "jobs asked again after the watch closed")

    def test_a_late_run_is_counted(self):
        self.open()
        T = self.T
        self.hub.runs[self.sha] = [run(21, "ci", "completed", "success", T + 3, T + 15)]
        e = self.one(20)
        self.assertEqual((e["state"], e["done"], e["total"]), ("running", 1, 1))
        # created 50 s after the push (a workflow GitHub got to late)
        self.hub.runs[self.sha].append(run(22, "release", "in_progress", None, T + 50))
        e = self.one(45)
        self.assertEqual((e["state"], e["done"], e["total"]), ("running", 1, 2))
        self.hub.runs[self.sha][1] = run(22, "release", "completed", "failure", T + 50, T + 80)
        e = self.one(90)
        self.assertEqual((e["state"], e["done"], e["total"]), ("failed", 2, 2))
        self.assertEqual(e["failing"], ["release"], "a failed run with no jobs listed is named by itself")

    def test_an_unchanged_answer_is_a_304(self):
        self.open()
        self.hub.runs[self.sha] = [run(31, "ci", "in_progress", None, self.T + 5)]
        self.at(10)
        self.at(30)
        self.at(50)
        got = self.requests()
        self.assertEqual(len(got), 3)
        self.assertIsNone(got[0][2], "the first ask carried an ETag it could not have")
        self.assertEqual([x[3] for x in got], [200, 304, 304])
        self.assertTrue(got[1][2] and got[2][2], "If-None-Match not sent")
        self.assertEqual(self.one(55)["state"], "running")

    def test_a_rate_limit_holds_every_request_until_reset(self):
        self.open()
        T = self.T
        self.hub.fail = [(403, {"X-RateLimit-Remaining": "0", "X-RateLimit-Reset": str(int(T + 300))})]
        self.at(2)                         # the workflows check is answered 403, limit 0
        n = len(self.hub.log)
        for dt in range(25, 300, 20):
            self.at(dt)
        self.assertEqual(len(self.hub.log), n, "asked again before X-RateLimit-Reset")
        self.hub.runs[self.sha] = [run(41, "ci", "in_progress", None, T + 5)]
        self.assertEqual(self.one(302)["state"], "running")
        self.assertGreater(len(self.hub.log), n)
        # A secondary limit: Retry-After, then the asks resume.
        self.hub.fail = [(429, {"Retry-After": "90"})]
        self.at(330)
        n = len(self.hub.log)
        for dt in (360, 400):
            self.at(dt)
        self.assertEqual(len(self.hub.log), n, "asked again before Retry-After")
        self.at(421)
        self.assertEqual(len(self.hub.log), n + 1)

    def test_errors_back_off_doubling(self):
        self.open()
        self.ci.wf[REPO] = (self.T, True)          # workflows already known
        self.hub.fail = [(502, {}), (502, {}), (502, {})]
        times = []
        for dt in range(2, 200):
            n = len(self.hub.log)
            self.at(dt)
            if len(self.hub.log) > n:
                times.append(dt)
        # 502 at 2 (hold 20 s), 502 at 22 (40 s), 502 at 62 (80 s), then an answer at 142
        self.assertEqual(times[:4], [2, 22, 62, 142])
        self.assertEqual([x[3] for x in self.hub.log[:4]], [502, 502, 502, 200])

    def test_the_watch_closes_and_polling_stops(self):
        self.open()
        T = self.T
        self.hub.runs[self.sha] = [run(51, "ci", "completed", "cancelled", T + 5, T + 30)]
        self.assertEqual(self.one(70)["state"], "cancelled")
        n = len(self.hub.log)
        for dt in range(90, 600, 20):
            self.assertEqual(self.one(dt)["state"], "cancelled")
        self.assertEqual(len(self.hub.log), n, "requests after the watch closed")
        self.assertEqual(self.at(30 + self.ci.KEEP_S + 1), [], "kept past KEEP_S")
        self.assertEqual(len(self.hub.log), n)

    def test_no_requests_without_an_open_watch(self):
        for dt in range(0, 300, 7):
            self.assertEqual(self.at(dt), [])
        # Events that open nothing: a tag, a deleted branch, a comment, a push older than the
        # first read's window, a push to a repo without workflows.
        T = self.T
        self.ci.saw([dict(push(1, T, sha(2)), payload={"ref": "refs/tags/v1", "head": sha(2)}),
                     push(2, T, "0" * 40),
                     {"id": "3", "type": "IssueCommentEvent", "created_at": iso(T), "repo": {"name": REPO}},
                     push(4, T - self.ci.START_S - 5, sha(3))], T + 1)
        for dt in range(2, 300, 7):
            self.assertEqual(self.at(dt), [])
        self.assertEqual(self.hub.log, [], "a request with no watch open")
        self.ci.saw([push(5, T + 300, sha(4), repo="octo/nothing")], T + 301)
        for dt in range(302, 500, 7):
            self.assertEqual(self.at(dt), [], "a repo with no workflow listed")
        self.assertEqual([x[1].split("?")[0] for x in self.hub.log],
                         ["/repos/octo/nothing/actions/workflows"])

    def test_nothing_is_asked_while_nobody_wants_ci(self):
        self.open()                       # a watch is open, but get() is never called
        time.sleep(0.05)
        self.assertEqual(self.hub.log, [])

    def test_a_merge_watches_its_base_branch_head(self):
        T = self.T
        m = sha(9)
        self.hub.refs[(REPO, "main")] = m
        self.hub.runs[m] = [run(61, "ci", "in_progress", None, T + 4)]
        ev = {"id": "8", "type": "PullRequestEvent", "created_at": iso(T), "repo": {"name": REPO},
              "payload": {"action": "merged", "number": 4,
                          "pull_request": {"number": 4, "base": {"ref": "main", "sha": sha(8)},
                                           "head": {"ref": "fix/x", "sha": sha(7)}}}}
        self.ci.saw([ev], T + 1)
        e = self.one(2)
        self.assertEqual((e["sha"], e["branch"], e["trigger"], e["state"]), (m[:7], "main", "merge", "running"))
        self.assertEqual(len(self.requests("/git/ref/heads/main")), 1)
        # the same commit's PushEvent read later is the same watch, still a merge
        self.ci.saw([push(9, T, m)], T + 3)
        self.assertEqual([(x["sha"], x["trigger"]) for x in self.at(4)], [(m[:7], "merge")])

    def test_a_newer_push_replaces_the_older_on_its_branch(self):
        self.open()
        self.at(2)
        self.ci.saw([push(70, self.T + 30, sha(5))], self.T + 31)
        self.assertEqual([x["sha"] for x in self.at(32)], [sha(5)[:7]])

    def test_only_a_state_change_is_urgent(self):
        csig = self.F._csig
        a = [{"repo": REPO, "sha": "abc1234", "state": "running", "done": 1, "total": 3,
              "failing": [], "url": "u"}]
        b = [dict(a[0], done=2, failing=["x"], url="v")]
        c = [dict(a[0], state="passed")]
        self.assertEqual(csig(a), csig(b), "a done count pushed between periods")
        self.assertNotEqual(csig(a), csig(c))
        self.assertNotEqual(csig(a), csig([]))


sys.path.insert(0, HERE)
import feed_serve_test as fst  # noqa: E402  (the scratch HOME, the client)


class ServeCITest(unittest.TestCase):
    """--serve with the fake GitHub: ci is opt-in, and a state change is pushed."""

    def setUp(self):
        self.hub = Hub()
        self.stub = Stub(self.hub)
        self.home = fst.Home()
        self.home.env.pop("KILN_GITHUB", None)
        self.home.env.update(GH_TOKEN="test-token", KILN_GITHUB_API=self.stub.url, no_proxy="*")
        self.clients = []
        try:
            self.home.serve()
        except BaseException:
            self.home.close()
            self.stub.close()
            raise

    def tearDown(self):
        for c in self.clients:
            c.close()
        self.home.close()
        self.stub.close()

    def client(self, commands):
        c = fst.Client(self.home, commands)
        self.clients.append(c)
        return c

    def test_ci_is_opt_in_and_a_state_change_is_pushed(self):
        h = sha(1)
        now = time.time()
        self.hub.events = [push(1, now - 5, h)]
        self.hub.runs[h] = [run(1, "ci", "in_progress", None, now - 3)]
        wall = self.client("hello wall\nwant all\nperiod 1000\n")
        wall.until(lambda d: True, 3.0)
        time.sleep(1.5)
        # `all` polls the github block (the events list holding the push is read, so the
        # watch opens), but no CI request is made for a subscriber that did not ask for ci.
        self.assertTrue([x for x in self.hub.log if x[1].startswith("/users/octo/events")],
                        "the events poll never ran: the stub is not being read")
        self.assertEqual([x[1] for x in self.hub.log if x[1].startswith("/repos/")], [],
                         "CI polled for a subscriber of `all`")
        self.assertFalse([d for _, d in wall.lines(0.1) if "ci" in d], "ci sent to `all`")
        isl = self.client("hello island\nwant claude ci\nperiod 1000\n")
        t, d = isl.until(lambda d: any(c["state"] == "running" for c in d.get("ci") or ()), 5.0)
        self.assertIsNotNone(t, "no running ci entry")
        served = [x[0] for x in self.hub.log if "/actions/runs?" in x[1]]
        self.assertTrue(served)
        self.assertLess(t - served[0], 0.25, "ci state reached the subscriber %.0f ms after GitHub "
                        "answered: not pushed" % ((t - served[0]) * 1000))
        c = d["ci"][0]
        self.assertEqual((c["repo"], c["sha"], c["branch"], c["trigger"], c["done"], c["total"]),
                         (REPO, h[:7], "main", "push", 0, 1))
        st = fst.status(self.home)
        self.assertEqual(st["ci"]["open"], 1)
        self.assertGreater(st["pushes"], 0)
        self.assertFalse([d for _, d in wall.lines(0.1) if "ci" in d], "ci sent to `all`")


if __name__ == "__main__":
    unittest.main(verbosity=2)
