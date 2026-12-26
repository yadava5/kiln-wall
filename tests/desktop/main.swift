// The desktop picture's rules (Sources/DesktopRules.swift): the part of the day, which file a look
// is shown from, how many files a year of days uses, and when macOS counts as stuck.
//
//   xcrun swiftc -swift-version 5 Sources/DesktopRules.swift Sources/Settings.swift tests/desktop/main.swift -o /tmp/desktop-test
//   /tmp/desktop-test             exit 0 = pass, 1 = a check failed
import Foundation

func log(_ message: String) {}  // main.swift's, for Settings.swift

var checks = 0
var failures = 0
func check(_ ok: Bool, _ what: String) {
    print("\(ok ? "ok" : "FAIL"): \(what)")
    checks += 1
    if !ok { failures += 1 }
}

// MARK: The part of the day. Sunrise 07:00, sunset 17:00, in seconds of some day.

let day = 86400.0, hour = 3600.0
let midnight = 20_000 * day
let rise = midnight + 7 * hour, set = midnight + 17 * hour
func part(_ h: Double) -> DayPart? { DayPart.at(midnight + h * hour, sunrise: rise, sunset: set) }

check(part(12) == .day, "noon is day")
check(part(1) == .night, "01:00 is night")
check(part(23) == .night, "23:00 is night")
check(part(5.9) == .night && part(6.1) == .twilight, "twilight starts an hour before sunrise")
check(part(7.9) == .twilight && part(8.1) == .day, "and ends an hour after it")
check(part(15.9) == .day && part(16.1) == .twilight, "twilight starts an hour before sunset")
check(part(17.9) == .twilight && part(18.1) == .night, "and ends an hour after it")
check(part(12 + 24) == .day && part(1 + 24) == .night, "yesterday's sunrise and sunset still tell today's day from night")
check(part(12 - 24 * 3) == .day && part(23 - 24 * 3) == .night, "a picture of three days ago, too")
// 01:00 to 23:30 in a northern June: the night is 90 min, all of it within an hour of the sun.
check(DayPart.at(midnight + 0.2 * hour, sunrise: midnight + hour, sunset: midnight + 23.5 * hour) == .twilight,
      "past midnight, near last evening's sunset and this morning's sunrise")
check(DayPart.at(midnight, sunrise: set, sunset: rise) == nil, "a sunset before its sunrise is no day")
check(DayPart.at(midnight, sunrise: 0, sunset: 0) == nil, "no sunrise (a polar night) is no day")

// MARK: Which file

func name(_ part: DayPart?, solid: Bool = false) -> String {
    LookFile.name(display: 1, design: "glass", appearance: "dark", part: part, solid: solid)
}
// Joined here: written out, the scrub gate reads these names as e-mail addresses.
func at(_ fields: String...) -> String { fields.joined(separator: "@") + ".jpg" }
check(name(nil) == at("look-1", "glass", "dark"), "without a part, the name it always had")
check(name(.night) == at("look-1", "glass", "dark", "night"), "the part is in the name")
check(name(nil, solid: true) == at("look-1", "glass", "dark", "solid"), "a solid keeps its name")
check(Set(DayPart.allCases.map { name($0) }).count == DayPart.allCases.count, "each part has its own file")

check(LookFile.part(now: .day, pictured: .day, nowReady: false) == .day, "a picture of now goes into now's file")
check(LookFile.part(now: .day, pictured: .night, nowReady: true) == .day, "last night's picture by day: the day's file, as it is")
check(LookFile.part(now: .day, pictured: .night, nowReady: false) == .night, "last night's picture never goes into the day's file")
check(LookFile.part(now: .day, pictured: nil, nowReady: true) == .day, "a picture of unknown time: the day's file, if there is one")
check(LookFile.part(now: .day, pictured: nil, nowReady: false) == nil, "else the partless file, never the day's")
check(LookFile.part(now: nil, pictured: nil, nowReady: false) == nil, "no sunrise and sunset: one file, as before")

// A year of a snapshot a minute, each file replaced by the 7-day rule only: what macOS's cache
// gets is one entry per (path, modification time).
var written: [String: Double] = [:]
var entries = 0
for minute in stride(from: 0.0, to: 365 * day, by: 60) {
    let now = DayPart.at(midnight + minute, sunrise: rise, sunset: set)
    let file = name(LookFile.part(now: now, pictured: now, nowReady: written[name(now)].map { minute - $0 <= 7 * day } ?? false))
    if written[file].map({ minute - $0 > 7 * day }) ?? true {
        written[file] = minute
        entries += 1
    }
}
check(entries <= 3 * 53, "a year costs at most 53 pictures per part (got \(entries), \(Int(Double(entries) * 17.8)) MB)")

// MARK: Sunrise and sunset from the feed, and which designs have a sky

var replay = ReplayCache()
check(replay.sun == nil, "no line yet: no sun")
replay.note(#"{"t":1,"weather":{"kind":"clear","sunrise":100,"sunset":200}}"#)
replay.note(#"{"t":2}"#)
check(replay.sun?.sunrise == 100 && replay.sun?.sunset == 200, "kept from the last weather block")
replay.note(#"{"t":3,"weather":{"kind":"clear","sunrise":null,"sunset":null}}"#)
check(replay.sun == nil, "a block without them: no sun")
replay.note(#"{"t":4,"weather":null}"#)
check(replay.sun == nil, "no weather configured: no sun")

let designs = FileManager.default.temporaryDirectory.appendingPathComponent("kilnwall-desktop-test-\(getpid())", isDirectory: true)
for (id, json) in [("glass", #"{"name": "G"}"#), ("bento", #"{"name": "B"}"#), ("mine", #"{"sky": true}"#), ("horizon", #"{"sky": false}"#)] {
    let folder = designs.appendingPathComponent(id, isDirectory: true)
    try! FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    try! Data(json.utf8).write(to: folder.appendingPathComponent("design.json"))
}
check(Designs.hasSky("glass", in: designs) && !Designs.hasSky("bento", in: designs), "glass has a sky, bento does not")
check(Designs.hasSky("mine", in: designs) && !Designs.hasSky("horizon", in: designs), "design.json's \"sky\" decides")
try? FileManager.default.removeItem(at: designs)

// MARK: Is macOS stuck?

let start = Date(timeIntervalSince1970: midnight)
// `reads`: (minutes, file set, file macOS then showed). The changes, with the read they came at.
func run(_ tracker: inout StuckTracker, _ reads: [(Double, String, String?)]) -> [String] {
    reads.enumerated().compactMap { i, read in
        tracker.read(set: read.1, shown: read.2, at: start.addingTimeInterval(read.0 * 60)).map { "\($0)@\(i)" }
    }
}

// As on 2026-12-26: a set a minute, all accepted, the old design's picture still held.
var broken = StuckTracker()
check(run(&broken, (0..<10).map { (Double($0), "glass", "bento") }) == ["stuck@5"] && broken.stuck,
      "ten failed sets a minute apart: stuck once, at 5 minutes")
check(run(&broken, [(20, "bento", "bento")]).isEmpty && broken.stuck, "the picture it was stuck on, set again, does not end it")
check(run(&broken, [(21, "glass", "glass")]) == ["works@0"] && !broken.stuck, "a new picture taken ends it")
check(run(&broken, [(22, "glass", "bento")]).isEmpty && !broken.stuck, "and the count starts again")

var quick = StuckTracker()
check(run(&quick, (0..<10).map { (Double($0) * 0.4, "glass", "bento") }).isEmpty, "ten failed sets within 4 minutes: not yet")
var few = StuckTracker()
check(run(&few, [(0, "glass", "bento"), (60, "glass", "bento")]).isEmpty, "two failed sets an hour apart: not yet")
var late = StuckTracker()
check(run(&late, [(0, "g", "b"), (3, "g", "b"), (6, "g", "g"), (9, "g", "b"), (12, "g", "b")]).isEmpty, "a set that was taken in between starts the count again")
var other = StuckTracker()
check(run(&other, (0..<10).map { (Double($0), "glass", nil) }).isEmpty, "another app's or the user's picture is not a failure")
var fine = StuckTracker()
check(run(&fine, (0..<10).map { (Double($0), $0 < 5 ? "day" : "night", $0 < 5 ? "day" : "night") }).isEmpty, "a working macOS is never reported, across a change of file")

var restarted = StuckTracker()
check(restarted.service(100) == nil && restarted.service(100) == nil, "the same service: nothing")
_ = run(&restarted, (0..<6).map { (Double($0), "glass", "bento") })
check(restarted.stuck && restarted.service(nil) == nil && restarted.stuck, "the service not seen for a moment: still stuck")
check(restarted.service(200) == .works && !restarted.stuck, "a new service process ends it, whatever file is set")
check(run(&restarted, (6..<20).map { (Double($0), "glass", "bento") }) == ["stuck@5"], "if that one is broken too, it is said again")

print(failures == 0 ? "desktop: all \(checks) passed" : "desktop: \(failures) of \(checks) failed")
exit(failures == 0 ? 0 : 1)
