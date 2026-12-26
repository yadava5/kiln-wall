# Where the wallpaper is visible

KilnWall tells other local apps on which displays its wallpaper can currently be seen, so an app
can show something only when the wallpaper is out of sight (a notch strip that repeats what the
wallpaper already shows, say). Like [the shared feed](shared-feed.md), it is a contract for apps on
the same Mac; nothing leaves the machine.

## The notification

- **Name:** `io.github.yadava5.kilnwall.visibility`, posted on
  `DistributedNotificationCenter.default()` with `object` nil and `deliverImmediately: true`, so a
  listener in the background gets it at once rather than when it next becomes active.
- **userInfo:** `["visible": [NSNumber]]`, the `CGDirectDisplayID`s (as unsigned 32-bit numbers,
  ascending) of the displays on which the wallpaper is visible. An empty array: visible nowhere.

```swift
DistributedNotificationCenter.default().addObserver(
    forName: Notification.Name("io.github.yadava5.kilnwall.visibility"), object: nil, queue: .main
) { note in
    let visible = Set((note.userInfo?["visible"] as? [NSNumber] ?? []).map(\.uint32Value))
    // e.g. show the strip on display d only while !visible.contains(d)
}
```

## When it is posted

- **At launch**, once, with what the first coverage check found.
- **When the set changes**, and only then. The coverage check (`evaluateCoverage` in
  `Sources/main.swift`) runs on every occlusion change and every 2 s while any window is reported
  visible; each run compares its answer with the last set posted (`VisibilityTracker` in
  `Sources/Visibility.swift`) and posts nothing when they are equal. A steady desktop posts nothing.
- **At quit**, once, with an empty array.

A test instance (`KILNWALL_TEST_HOME`) never posts: its windows are invisible and nobody's wallpaper.

## What counts as visible

A display is in the set when KilnWall has a window on it, the window server reports that window
visible, and normal windows of other apps cover less than 97% of the display's usable area: the
same rule, threshold and check that drive the covered pause, the 1000 ms feed period under a
cover (`coveredPeriodMs`) and its 120 s grace. Paused by you or by Low Power Mode, the wallpaper is
still in view and still counts. Hidden (`pkill -USR1 KilnWall`) or with the screen locked, it is
visible nowhere. A display KilnWall does not draw on is never in the set.

A listener should treat "no notification yet" as unknown and fall back to its own check:
KilnWall may not be running, or may have quit without posting (a crash or `kill -9`).

## Cost

One set comparison per coverage check, which already ran; a post only on a change. No new timer,
no file, nothing in settings.

## Tests

`tests/visibility/main.swift` holds the change detection: the first answer posted, an unchanged
set (also in another order) not posted, a display joining, leaving or swapped for another
posted, 30 ticks with two changes posting 3 times, and the userInfo shape. CI runs it on macOS:

```sh
xcrun swiftc -swift-version 5 Sources/Visibility.swift tests/visibility/main.swift -o /tmp/visibility-test
/tmp/visibility-test
```
