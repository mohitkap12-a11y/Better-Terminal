import Foundation
import BetterTerminalCore

/// Keeps `settings.json` and the app in step: edits to the file are picked up while the app runs,
/// changes made in the app are written back, and a file with a mistake is never overwritten.
@MainActor
final class SettingsFileSync {
    let url: URL
    /// What the file held when last read or written, so our own writes are not read back as edits.
    private var lastText: String?
    private(set) var errors: [String] = []
    private var timer: Timer?

    init(url: URL) { self.url = url }

    static func defaultURL() -> URL {
        FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".config/better-terminal/settings.json")
    }

    private var hotkeys: Set<String> { Set(QuickHotkey.allCases.map(\.rawValue)) }

    private func current() -> String? { try? String(contentsOf: url, encoding: .utf8) }

    /// The state with the file's edits applied, or nil when the file has not changed. Creates a missing file.
    func read(into state: AppState) -> AppState? {
        guard let text = current() else {
            lastText = nil; errors = []
            write(state)
            return nil
        }
        guard text != lastText else { return nil }
        lastText = text
        let r = SettingsFile.apply(text, to: state, hotkeys: hotkeys)
        errors = r.errors
        if !errors.isEmpty { Diagnostics.log("settings file: \(errors.count) invalid value(s)") }
        return r.state
    }

    func write(_ state: AppState) {
        let onDisk = current()
        // Leave mistakes for the user to fix, and never overwrite an edit that has not been read yet.
        guard errors.isEmpty, onDisk == nil || onDisk == lastText else { return }
        let text = SettingsFile.serialize(state, preserving: onDisk)
        guard text != onDisk else { return }
        do {
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            // Write through a symlink (dotfiles repositories) instead of replacing it.
            try Data(text.utf8).write(to: url.resolvingSymlinksInPath(), options: .atomic)
            lastText = text
        } catch { Diagnostics.log("settings file: \(error.localizedDescription)") }
    }

    /// Polls once a second: editors save by writing in place or by replacing the file, and this catches both.
    func watch(_ onChange: @escaping @MainActor () -> Void) {
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { _ in
            MainActor.assumeIsolated { onChange() }
        }
    }
}
