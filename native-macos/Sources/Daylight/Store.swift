import Foundation

struct ClipItem: Identifiable, Codable, Equatable {
    var id: UUID = UUID()
    var text: String
    var kind: ClipKind
    var sensitive: Bool
    var isOneTimeCode: Bool
    var host: String?
    var source: String          // best-effort app name at capture time
    var capturedAt: Date
    var expiresAt: Date?        // OTPs only: capturedAt + 10 minutes
    var pinned: Bool = false

    var isExpired: Bool {
        guard let expiresAt, DaylightSettings.shared.autoExpire else { return false }
        return Date() > expiresAt
    }
}

/// Local-only store. JSON in Application Support — no account, no network,
/// no analytics. Delete the folder and Daylight has forgotten everything.
final class DaylightStore: ObservableObject {
    static let shared = DaylightStore()
    @Published private(set) var items: [ClipItem] = []

    private let queue = DispatchQueue(label: "daylight.store")
    private var fileURL: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Daylight", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("history.json")
    }

    init() { load() }

    func add(_ rawText: String, source: String) {
        let text = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        queue.async { [self] in
            var working = items
            if let i = working.firstIndex(where: { $0.text == text }) {
                working[i].capturedAt = Date()               // re-copy = fresh again
                if working[i].isOneTimeCode { working[i].expiresAt = Date().addingTimeInterval(600) }
            } else {
                let c = Classifier.classify(text)
                working.append(ClipItem(
                    text: text, kind: c.kind, sensitive: c.sensitive,
                    isOneTimeCode: c.isOneTimeCode, host: c.host, source: source,
                    capturedAt: Date(),
                    expiresAt: c.isOneTimeCode ? Date().addingTimeInterval(600) : nil))
            }
            working = Self.pruned(working)
            DispatchQueue.main.async { self.items = working.sorted { $0.capturedAt > $1.capturedAt }; self.save(working) }
        }
    }

    func togglePin(_ item: ClipItem) {
        update(item.id) { $0.pinned.toggle() }
    }
    func delete(_ item: ClipItem) {
        queue.async { [self] in
            let working = items.filter { $0.id != item.id }
            DispatchQueue.main.async { self.items = working; self.save(working) }
        }
    }
    func forgetEverything() {
        queue.async { [self] in
            DispatchQueue.main.async { self.items = []; self.save([]) }
        }
    }
    private func update(_ id: UUID, _ mutate: @escaping (inout ClipItem) -> Void) {
        queue.async { [self] in
            var working = items
            if let i = working.firstIndex(where: { $0.id == id }) { mutate(&working[i]) }
            DispatchQueue.main.async { self.items = working; self.save(working) }
        }
    }

    static func pruned(_ items: [ClipItem]) -> [ClipItem] {
        let days = DaylightSettings.shared.retentionDays
        guard days < 36_500 else { return items }
        let cutoff = Date().addingTimeInterval(-Double(days) * 86_400)
        return items.filter { $0.pinned || $0.capturedAt >= cutoff }
    }

    private func load() {
        guard let data = try? Data(contentsOf: fileURL),
              let decoded = try? DaylightJSON.decoder.decode([ClipItem].self, from: data) else { return }
        items = Self.pruned(decoded).sorted { $0.capturedAt > $1.capturedAt }
    }
    private func save(_ items: [ClipItem]) {
        guard let data = try? DaylightJSON.encoder.encode(items) else { return }
        try? data.write(to: fileURL, options: .atomic)
    }
}

final class DaylightSettings: ObservableObject {
    static let shared = DaylightSettings()
    @Published var blurSensitive = true { didSet { persist() } }
    @Published var autoExpire = true { didSet { persist() } }
    @Published var retentionDays = 30 { didSet { persist() } }
    private init() {
        let d = UserDefaults.standard
        blurSensitive = d.object(forKey: "blur") as? Bool ?? true
        autoExpire = d.object(forKey: "expire") as? Bool ?? true
        retentionDays = d.integer(forKey: "retentionDays").nonZero ?? 30
    }
    private func persist() {
        let d = UserDefaults.standard
        d.set(blurSensitive, forKey: "blur"); d.set(autoExpire, forKey: "expire"); d.set(retentionDays, forKey: "retentionDays")
    }
}

private extension Int { var nonZero: Int? { self == 0 ? nil : self } }

/// Shared coders. Dates are stored as ISO-8601 strings so `history.json`
/// stays human-readable and diffable.
enum DaylightJSON {
    static var decoder: JSONDecoder {
        let d = JSONDecoder()
        d.dateDecodingStrategy = .iso8601
        return d
    }
    static var encoder: JSONEncoder {
        let e = JSONEncoder()
        e.dateEncodingStrategy = .iso8601
        e.outputFormatting = [.sortedKeys]
        return e
    }
}
