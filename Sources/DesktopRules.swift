import Foundation

// The pure half of the desktop picture (Desktop.swift): which file a look is shown from, and when
// macOS has stopped taking the pictures it is given. Foundation only: tests/desktop runs it.

// The part of the day a sky shows, from sunrise and sunset alone. Three, because each is one more
// file per look for macOS's cache (Desktop.swift, the cost). The designs' skies follow the sun's
// height, so sunrise and sunset have the same colours and share a part.
enum DayPart: String, CaseIterable {
    case night, twilight, day

    // Twilight is this long before and after sunrise and sunset: glass's sky (designs/glass/sky.js)
    // is dark 90 min outside them, and at its full day blue about an hour inside.
    private static let around: TimeInterval = 3600
    private static let dayLength: TimeInterval = 86400

    // `t`, `sunrise` and `sunset` in epoch seconds. The feed's sunrise and sunset are one day's;
    // any other day takes the same clock times. Nil: they are not a day's (a polar day or night).
    static func at(_ t: TimeInterval, sunrise: TimeInterval, sunset: TimeInterval) -> DayPart? {
        let length = sunset - sunrise
        guard t.isFinite, length.isFinite, length > 0, length < dayLength else { return nil }
        let toSunrise = (t - sunrise).remainder(dividingBy: dayLength)
        let toSunset = (t - sunset).remainder(dividingBy: dayLength)
        if min(abs(toSunrise), abs(toSunset)) <= around { return .twilight }
        let sinceSunrise = toSunrise < 0 ? toSunrise + dayLength : toSunrise
        return sinceSunrise < length ? .day : .night
    }
}

enum LookFile {
    // look-<display>@<design>@<light|dark>[@<part of day>][@solid].jpg. Not a DesktopPicture name,
    // so pictures() and prune() never see it.
    static func name(display: UInt32, design: String, appearance: String, part: DayPart?, solid: Bool) -> String {
        let design = design.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "_"
        return "look-\(display)@\(design)@\(appearance)" + (part.map { "@\($0.rawValue)" } ?? "") + (solid ? "@solid" : "") + ".jpg"
    }

    // Which part's file to set. `now`: the part it is (nil: sunrise and sunset are unknown, or the
    // design has no sky, and the look has its one file). `pictured`: the part the picture at hand
    // shows (nil: unknown, an older picture). `nowReady`: the file for `now` exists and may be set
    // as it is. A picture only ever goes into the file of the part it shows, or the partless one:
    // last night's sky in the day's file would stay there for lookRefresh.
    static func part(now: DayPart?, pictured: DayPart?, nowReady: Bool) -> DayPart? {
        guard let now else { return nil }
        return pictured == now || nowReady ? now : pictured
    }
}

// Notices that macOS no longer takes the pictures it is given. For two days in December 2026 its
// WallpaperAgent had lost its image extension: every setDesktopImageURL returned without an error,
// Space switches showed black, and only the picture reported back gave it away: the last one that
// had worked. DesktopMatcher reads that back a few seconds after a set and feeds it in here.
//
// It must not cry wolf, so it takes `sets` failed ones over at least `span`, and what proves
// nothing is not counted (the caller drops a set after which the Space changed or the desktop was
// covered; here, another app's or the user's own picture).
//
// What it cannot see: a broken service whose last good picture is the very file being set. The
// day's parts change the file a few times a day, so for a design with a sky that ends by itself.
struct StuckTracker {
    static let sets = 3
    static let span: TimeInterval = 300

    enum Change { case stuck, works }

    private(set) var stuck = false
    private var failed = 0
    private var since = Date.distantPast
    // The files macOS kept showing instead. One of them "taken" again proves nothing.
    private var held: Set<String> = []
    private var service: Int32?

    // The wallpaper service's process id (nil: not seen now). A new process starts from nothing.
    mutating func service(_ pid: Int32?) -> Change? {
        guard let pid else { return nil }
        defer { service = pid }
        return service != nil && service != pid ? clear() : nil
    }

    // `set` was given to macOS a moment ago at `at`; it reports `shown` (nil: nothing, or a picture
    // that is not one of ours).
    mutating func read(set: String, shown: String?, at: Date) -> Change? {
        guard let shown else { return nil }
        if shown == set { return held.contains(set) ? nil : clear() }
        if failed == 0 { since = at }
        failed += 1
        held.insert(shown)
        guard !stuck, failed >= Self.sets, at.timeIntervalSince(since) >= Self.span else { return nil }
        stuck = true
        return .stuck
    }

    private mutating func clear() -> Change? {
        defer { (stuck, failed, held) = (false, 0, []) }
        return stuck ? .works : nil
    }
}
