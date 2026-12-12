import SwiftUI

@MainActor
final class AppState: ObservableObject {
    let store = DaylightStore.shared
    let settings = DaylightSettings.shared
    let pasteBack = PasteBackStack()
    @Published var query = ""
    @Published var revealedID: ClipItem.ID?

    init() { ClipboardMonitor.shared.start() }

    var visible: [ClipItem] {
        var list = store.items
        if !query.isEmpty {
            let q = query.lowercased()
            list = list.filter {
                $0.text.lowercased().contains(q)
                    || ($0.host?.lowercased().contains(q) ?? false)
                    || $0.source.lowercased().contains(q)
            }
        }
        return list
    }

    func pasteAgain() {
        guard let item = pasteBack.next(in: store.items) else { return }
        ClipboardMonitor.shared.writeToPasteboard(item.text)
    }
    func copy(_ item: ClipItem) {
        ClipboardMonitor.shared.writeToPasteboard(item.text)
        pasteBack.reset()
    }
    func isBlurred(_ item: ClipItem) -> Bool {
        settings.blurSensitive && item.sensitive && revealedID != item.id && !item.isExpired
    }
}

@main
struct DaylightApp: App {
    @StateObject private var state = AppState()

    var body: some Scene {
        MenuBarExtra("Daylight", systemImage: "sun.max.fill") {
            HistoryView().environmentObject(state)
                .frame(width: 420, height: 520)
        }
        .menuBarExtraStyle(.window)

        Window("Daylight", id: "main") {
            HistoryView().environmentObject(state)
                .frame(minWidth: 760, minHeight: 480)
        }
        .windowResizability(.contentMinSize)
    }

    init() { ClipboardMonitor.shared.start() }
}

struct HistoryView: View {
    @EnvironmentObject var state: AppState
    @ObservedObject var store = DaylightStore.shared
    @ObservedObject var settings = DaylightSettings.shared
    @State private var filter: ClipKind? = nil
    @State private var pinnedOnly = false
    @State private var confirmForget = false

    private var shown: [ClipItem] {
        var list = state.visible
        if pinnedOnly { list = list.filter(\.pinned) }
        if let filter { list = list.filter { $0.kind == filter || ($0.sensitive && filter == .sensitive) } }
        return list
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Image(systemName: "sun.max.fill").foregroundStyle(.orange)
                Text("Daylight").font(.headline)
                Spacer()
                Text("\(store.items.count) memor\(store.items.count == 1 ? "y" : "ies") · 0 bytes uploaded")
                    .font(.caption).foregroundStyle(.secondary)
            }
            .padding()

            HStack {
                Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
                TextField("Search everything you ever copied…", text: $state.query)
                    .textFieldStyle(.plain)
            }
            .padding(8)
            .background(RoundedRectangle(cornerRadius: 10).fill(Color(nsColor: .controlBackgroundColor)))
            .padding(.horizontal)

            Picker("Filter", selection: $filter) {
                Text("Everything").tag(ClipKind?.none)
                ForEach(ClipKind.allCases, id: \.self) { kind in
                    Text(kind.label).tag(ClipKind?.some(kind))
                }
            }
            .pickerStyle(.segmented)
            .labelsHidden()
            .padding()

            if shown.isEmpty {
                // Hand-built empty state so the app still builds on macOS 13
                // (ContentUnavailableView needs macOS 14).
                VStack(spacing: 8) {
                    Image(systemName: "sun.max")
                        .font(.system(size: 44))
                        .foregroundStyle(.orange)
                    Text("Nothing in daylight yet").font(.headline)
                    Text("Copy something anywhere on your Mac and it will be remembered here — privately.")
                        .font(.subheadline).foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: 320)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .padding()
            } else {
                List(shown) { item in
                    RowView(item: item)
                }
                .listStyle(.inset)
            }

            Divider()
            HStack {
                Toggle("Blur sensitive", isOn: $settings.blurSensitive).toggleStyle(.switch)
                Toggle("Auto-expire codes", isOn: $settings.autoExpire).toggleStyle(.switch)
                Spacer()
                Button("⌘V again") { state.pasteAgain() }
                    .help("Step back through your copies, one press at a time")
                Button("Forget everything", role: .destructive) { confirmForget = true }
            }
            .font(.caption)
            .padding()
        }
        .confirmationDialog("Forget every copied item?", isPresented: $confirmForget) {
            Button("Forget everything", role: .destructive) { store.forgetEverything() }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("This erases your local history on this Mac. There is no copy anywhere else to recover it from — by design.")
        }
        .onAppear { ClipboardMonitor.shared.start() }
    }
}

private struct RowView: View {
    @EnvironmentObject var state: AppState
    @ObservedObject var store = DaylightStore.shared
    let item: ClipItem

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: icon)
                .foregroundStyle(color)
                .frame(width: 28, height: 28)
                .background(color.opacity(0.15), in: RoundedRectangle(cornerRadius: 8))
            VStack(alignment: .leading, spacing: 3) {
                Text(item.isExpired ? "Expired" : preview)
                    .lineLimit(2)
                    .blur(radius: state.isBlurred(item) || item.isExpired ? 5 : 0)
                    .strikethrough(item.isExpired)
                HStack(spacing: 6) {
                    Text(item.kind.label).font(.caption2.weight(.semibold))
                        .padding(.horizontal, 6).padding(.vertical, 2)
                        .background(.orange.opacity(0.18), in: Capsule())
                    if item.sensitive && !item.isExpired { Text("Sensitive").font(.caption2).foregroundStyle(.orange) }
                    if item.isExpired { Text("Expired").font(.caption2).foregroundStyle(.red) }
                    Text("\(item.capturedAt, style: .relative) · \(item.source)")
                        .font(.caption2).foregroundStyle(.secondary)
                }
            }
            Spacer()
            if item.sensitive && !item.isExpired {
                Button { state.revealedID = state.revealedID == item.id ? nil : item.id } label: {
                    Image(systemName: state.revealedID == item.id ? "eye.slash" : "eye")
                }.buttonStyle(.borderless)
            }
            Button { store.togglePin(item) } label: {
                Image(systemName: item.pinned ? "bookmark.fill" : "bookmark")
            }.buttonStyle(.borderless)
            Button("Copy again") { state.copy(item) }.buttonStyle(.borderless)
            Button(role: .destructive) { store.delete(item) } label: {
                Image(systemName: "trash")
            }.buttonStyle(.borderless)
        }
        .padding(.vertical, 4)
    }

    private var preview: String {
        if item.kind == .link, let host = item.host { return host }
        let line = item.text.components(separatedBy: "\n").first ?? item.text
        return line.count > 90 ? String(line.prefix(90)) + "…" : line
    }
    private var icon: String {
        switch item.kind {
        case .link: return "link"
        case .code: return "chevron.left.forwardslash.chevron.right"
        case .address: return "mappin.and.ellipse"
        case .sensitive: return "lock.fill"
        case .text: return item.sensitive ? "lock.fill" : "doc.text"
        }
    }
    private var color: Color {
        switch item.kind {
        case .link: return .blue
        case .code: return .teal
        case .address: return .pink
        case .sensitive: return .gray
        case .text: return item.sensitive ? .gray : .orange
        }
    }
}
