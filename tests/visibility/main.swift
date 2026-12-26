// The visibility notification's change detection (Sources/Visibility.swift): a post at the first
// answer, then only when the set of displays changes, never per coverage tick.
//
//   xcrun swiftc -swift-version 5 Sources/Visibility.swift tests/visibility/main.swift -o /tmp/visibility-test
//   /tmp/visibility-test          exit 0 = pass, 1 = a check failed
import Foundation

var failures = 0
func check(_ ok: Bool, _ what: String) {
    print("\(ok ? "ok" : "FAIL"): \(what)")
    if !ok { failures += 1 }
}

var tracker = VisibilityTracker()
check(tracker.posted == nil, "nothing posted before the first check")
check(tracker.update([]), "first answer is posted, even empty (launch)")
check(!tracker.update([]), "same empty set again: no post")
check(tracker.update([1]), "display 1 uncovered: post")
check(!tracker.update([1]), "display 1 still visible on the next tick: no post")
check(tracker.update([1, 2]), "display 2 joins: post")
check(!tracker.update([2, 1]), "same set in another order: no post")
check(tracker.update([2]), "display 1 covered: post")
check(tracker.update([3]), "one display swapped for another, same count: post")
check(tracker.update([]), "all covered (or quit): post")
check(tracker.posted == [], "remembers the empty set it posted")

// A run of 2 s coverage ticks: 30 checks, the set changing twice, so three posts.
var ticks = VisibilityTracker()
let answers: [Set<UInt32>] = Array(repeating: [1], count: 10) + Array(repeating: [], count: 10)
    + Array(repeating: [1], count: 10)
let posts = answers.filter { ticks.update($0) }.count
check(posts == 3, "30 ticks with two changes post 3 times (got \(posts))")

// The userInfo other apps read: "visible" = ascending display ids as numbers.
let info = Visibility.userInfo([69734662, 1, 4128835])
let visible = info["visible"] as? [NSNumber]
check(visible?.map(\.uint32Value) == [1, 4128835, 69734662], "userInfo visible = sorted display ids as numbers")
check((Visibility.userInfo([])["visible"] as? [NSNumber])?.isEmpty == true, "an empty set posts an empty array")
check(Visibility.name.rawValue == "io.github.yadava5.kilnwall.visibility", "notification name")
// Distributed notifications carry only property-list values.
check(PropertyListSerialization.propertyList(info, isValidFor: .binary), "userInfo is a property list")

print(failures == 0 ? "visibility: all passed" : "visibility: \(failures) failed")
exit(failures == 0 ? 0 : 1)
