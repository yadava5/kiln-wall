#!/usr/bin/env python3
"""The weekly limit's readings: what kiln-feed keeps of a week, and what a usage reset does.

    python3 tests/feed_limits_test.py

Drives History and Feed.limits in process on made-up rows and a made-up clock, and --serve with no
subscriber in a scratch HOME. Nothing outside the scratch folder is read or written.
"""
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import unittest

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
FEED = os.path.join(HERE, "..", "feed", "kiln-feed.py")
spec = importlib.util.spec_from_file_location("kiln_feed", FEED)
kf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(kf)

DAY = 86400
RESET = 1800000000                      # the week's reset; it began seven days earlier
START = RESET - 7 * DAY
FIVE = 5 * 3600


class LimitsTest(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp(prefix="kl")
        self.addCleanup(shutil.rmtree, self.root, ignore_errors=True)
        self.rl = os.path.join(self.root, "ratelimits.d")
        os.mkdir(self.rl)
        for name, value in (("HIST_PATH", os.path.join(self.root, "history.jsonl")), ("RL_DIR", self.rl)):
            self.addCleanup(setattr, kf, name, getattr(kf, name))
            setattr(kf, name, value)

    def limits(self, rows, now):
        """Feed.limits at `now`, the file holding `rows` and the statusline the last of them."""
        with open(kf.HIST_PATH, "w") as f:
            f.write("".join(json.dumps(r) + "\n" for r in rows))
        _t, five, five_reset, week, week_reset = rows[-1]
        with open(os.path.join(self.rl, "s"), "w") as f:
            f.write("%d %d %d %d %d\n" % (five, five_reset, week, week_reset, now))
        feed = kf.Feed.__new__(kf.Feed)
        feed.hist = kf.History()
        return feed.limits(now), feed.hist

    @staticmethod
    def row(t, week, five=0):
        return [int(t), five, int(START + ((t - START) // FIVE + 1) * FIVE), week, RESET]

    def used_a_reset(self):
        """0 to 85% over two days, a usage reset (same resets_at), then 2% to 20% in ten hours."""
        rows = [self.row(START + 60 + i * 2 * DAY / 85, i) for i in range(86)]
        self.reset_t = int(START + 2 * DAY + 900)
        return rows + [self.row(self.reset_t + i * 2000, 2 + i) for i in range(19)]

    def test_a_usage_reset_starts_a_new_run(self):
        rows = self.used_a_reset()
        now = rows[-1][0] + 60
        L, _ = self.limits(rows, now)
        wp = L["week_points"]
        i = next(i for i, p in enumerate(wp) if p[0] == self.reset_t)
        self.assertEqual(wp[i - 1][1], 85)
        self.assertEqual(wp[i], [self.reset_t, 2, "reset"])
        self.assertEqual([p[1] for p in wp[i:]], list(range(2, 21)))
        self.assertEqual(sum(1 for p in wp if len(p) > 2), 1)
        self.assertEqual(L["history"][-1][2], 20)
        self.assertEqual(max(h[2] for h in L["history"] if h[0] >= self.reset_t), 20)

    def test_burn_after_a_reset_counts_the_new_run_only(self):
        rows = self.used_a_reset()
        L, _ = self.limits(rows[:-11], rows[-12][0] + 60)      # 4 h after it: inside the 6 h look-back
        self.assertAlmostEqual(L["seven_day"]["burn_per_h"], 1.8, delta=0.1)

    def test_the_forecast_after_a_reset_counts_from_it(self):
        """40% in the day since a usage reset, 85% before it: the week ahead goes on at 40% a day."""
        rows = self.used_a_reset()[:87]                         # up to the reset itself, at 2%
        rows += [self.row(self.reset_t + i * DAY / 38, 2 + i) for i in range(1, 39)]
        now = self.reset_t + DAY
        L, _ = self.limits(rows, now)
        w = L["seven_day"]
        days = (RESET - self.reset_t) / DAY                     # from the usage reset to the week's end
        self.assertEqual(w["pct"], 40)
        self.assertAlmostEqual(w["projected"], 40 * days, delta=0.2)
        self.assertAlmostEqual(w["pace"], 40 * days, delta=1)
        self.assertAlmostEqual(w["runout_at"], now + 1.5 * DAY, delta=2)

    def test_no_forecast_in_the_first_12_hours_after_a_reset(self):
        rows = self.used_a_reset()                              # ends ten hours after it
        L, _ = self.limits(rows, rows[-1][0] + 60)
        w = L["seven_day"]
        self.assertEqual((w["pace"], w["projected"], w["runout_at"]), (None, None, None))

    def test_the_forecast_of_a_plain_week_is_its_own_average(self):
        rows = [self.row(START + 60 + i * 3 * DAY / 30, i) for i in range(31)]
        now = START + 3 * DAY + 60
        L, _ = self.limits(rows, now)
        self.assertAlmostEqual(L["seven_day"]["projected"], 70, delta=0.2)

    def test_a_stale_dip_is_still_not_a_reset(self):
        rows = [self.row(START + 3600 * i, p) for i, p in enumerate((10, 14, 13, 14, 15))]
        L, _ = self.limits(rows, rows[-1][0] + 60)
        self.assertEqual([p[1] for p in L["week_points"]], [10, 14, 15])     # the 13 reads as 14, a repeat
        self.assertTrue(all(len(p) == 2 for p in L["week_points"]))

    def test_trimming_never_cuts_into_the_current_week(self):
        old = [[START - 20 * DAY + i * 600, i % 90, START - 13 * DAY, 50, START - 13 * DAY] for i in range(700)]
        week = [self.row(START + 60 + i * 200, i // 28, five=i % 100) for i in range(2500)]   # ~5.8 days
        now = week[-1][0] + 60
        L, hist = self.limits(old + week, now)
        hist.observe({"five_hour": {"pct": 99, "resets_at": RESET}, "seven_day": {"pct": 90, "resets_at": RESET}}, now)
        with open(kf.HIST_PATH) as f:
            kept = [json.loads(ln) for ln in f]
        self.assertEqual(len([r for r in kept if r[0] >= START]), len(week) + 1)
        self.assertIn(week[0], kept)
        self.assertLess(len(kept), len(old) + len(week))       # still trimmed: the old rows went

    def test_a_file_of_old_rows_is_still_capped(self):
        old = [[START - 40 * DAY + i * 600, i % 90, START - 13 * DAY, 50, START - 13 * DAY] for i in range(3000)]
        L, hist = self.limits(old + [self.row(START + 60, 1)], START + 120)
        hist.observe({"five_hour": {"pct": 3, "resets_at": RESET}, "seven_day": {"pct": 2, "resets_at": RESET}}, START + 180)
        with open(kf.HIST_PATH) as f:
            self.assertEqual(len(f.readlines()), kf.History.CAP)

    def test_serve_records_with_no_subscriber(self):
        """A covered wallpaper unsubscribes; the week's readings must not stop with it."""
        cache = os.path.join(self.root, ".claude", "cache")
        os.makedirs(os.path.join(cache, "ratelimits.d"))
        os.makedirs(os.path.join(self.root, ".claude", "sessions"))
        reset = int(time.time()) + 3 * DAY
        code = ("import importlib.util as u, sys; s = u.spec_from_file_location('kiln_feed', sys.argv[1]);"
                "m = u.module_from_spec(s); s.loader.exec_module(m); m.IDLE_LIMITS_S = 0.2;"
                "sys.argv = sys.argv[1:]; m.main()")
        env = dict(os.environ, HOME=self.root, KILN_GITHUB="0", PYTHONDONTWRITEBYTECODE="1")
        for k in ("KILN_LAT", "KILN_LON", "KILN_FEED_SOCK"):
            env.pop(k, None)
        p = subprocess.Popen([sys.executable, "-c", code, FEED, "--serve"], env=env, stdin=subprocess.DEVNULL,
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            sock = os.path.join(self.root, "Library/Application Support/kiln-feed/feed.sock")
            self.assertTrue(self.until(lambda: os.path.exists(sock)), "the feed did not start")
            time.sleep(1.0)                  # past the one reading it takes as it starts
            for pct in (12, 15):
                tmp = os.path.join(cache, "rl.tmp")
                with open(tmp, "w") as f:
                    f.write("-1 0 %d %d %d\n" % (pct, reset, time.time()))
                os.replace(tmp, os.path.join(cache, "ratelimits.d", "s"))
                self.assertTrue(self.until(lambda: self.last_week(cache) == pct), "%d%% was never recorded" % pct)
        finally:
            p.terminate()
            p.wait(10)

    @staticmethod
    def until(ok, timeout=5.0):
        end = time.time() + timeout
        while time.time() < end:
            if ok():
                return True
            time.sleep(0.05)
        return False

    @staticmethod
    def last_week(cache):
        try:
            with open(os.path.join(cache, "kiln-limits-history.jsonl")) as f:
                return json.loads(f.readlines()[-1])[3]
        except (OSError, IndexError, ValueError):
            return None


if __name__ == "__main__":
    unittest.main(verbosity=2)
