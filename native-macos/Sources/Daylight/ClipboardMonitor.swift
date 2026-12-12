import AppKit

/// Watches NSPasteboard.changeCount every 0.5s — the standard macOS menu-bar
/// clipboard pattern. Ignores our own writes (paste-again) by remembering
/// the last text we put on the pasteboard ourselves.
final class ClipboardMonitor {
    static let shared = ClipboardMonitor()
    private var timer: Timer?
    private var lastChangeCount = NSPasteboard.general.changeCount
    private(set) var lastWrittenByUs: String?

    func start() {
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in
            self?.poll()
        }
    }
    func stop() { timer?.invalidate(); timer = nil }

    private func poll() {
        let pb = NSPasteboard.general
        guard pb.changeCount != lastChangeCount else { return }
        lastChangeCount = pb.changeCount
        guard let text = pb.string(forType: .string), !text.isEmpty else { return }
        if text == lastWrittenByUs { return }                 // our own paste-back, not a new copy
        let source = NSWorkspace.shared.frontmostApplication?.localizedName ?? "Clipboard"
        DaylightStore.shared.add(text, source: source)
    }

    /// Puts an older copy back on the pasteboard — the heart of "⌘V again".
    func writeToPasteboard(_ text: String) {
        lastWrittenByUs = text
        let pb = NSPasteboard.general
        pb.clearContents()
        pb.setString(text, forType: .string)
        lastChangeCount = pb.changeCount
    }
}

/// Time-travel stack: each press of "Paste again" steps one copy further
/// back through history, wrapping to the most recent (see HistoryView).
final class PasteBackStack {
    private(set) var index = -1
    func reset() { index = -1 }
    func next(in items: [ClipItem]) -> ClipItem? {
        let stack = items.filter { !$0.isExpired }
        guard !stack.isEmpty else { return nil }
        index = (index + 1) % stack.count
        return stack[index]
    }
}
