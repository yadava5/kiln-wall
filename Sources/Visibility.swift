import Foundation

// Where the wallpaper can be seen, for other local apps (docs/visibility.md). A distributed
// notification carries the displays (CGDirectDisplayID) on which it is visible: posted at
// launch, whenever that set changes and, empty, at quit. The coverage check that drives the
// covered pause decides it every 2 s; this posts only when its answer differs from the last post.
enum Visibility {
    static let name = Notification.Name("io.github.yadava5.kilnwall.visibility")
    static let key = "visible"

    // The userInfo of a post: ascending display ids, as numbers.
    static func userInfo(_ displays: Set<UInt32>) -> [String: Any] {
        [key: displays.sorted().map { NSNumber(value: $0) }]
    }
}

// The pure half: remembers the last set posted and says whether a new one is a change. Nothing
// posted yet counts as a change, so the first answer (at launch) is always posted.
struct VisibilityTracker {
    private(set) var posted: Set<UInt32>?

    // True (and remembered) when `displays` differs from the last set posted.
    mutating func update(_ displays: Set<UInt32>) -> Bool {
        guard displays != posted else { return false }
        posted = displays
        return true
    }
}
