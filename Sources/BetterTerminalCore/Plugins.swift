import Foundation

/// A plugin is a folder holding `plugin.json` and the scripts it names. It can list commands for ⌘K
/// (each is put at the prompt like a saved command) and react when a long command finishes.
/// The same folder format is read by the Windows and Linux app (desktop/src/core/plugins.js).
public struct Plugin: Sendable, Identifiable, Equatable {
    public struct Setting: Codable, Sendable, Equatable, Identifiable {
        public var key: String
        public var label: String
        /// "text" or "bool".
        public var type: String
        public var id: String { key }
    }

    public var id: String
    public var name: String
    public var description: String
    public var listScript: URL?
    public var finishedScript: URL?
    public var settings: [Setting]
    public var bundled: Bool
    /// Position in Settings and ⌘K; lower comes first.
    public var order: Int
}

/// One ⌘K entry printed by a plugin's list script.
public struct PluginItem: Sendable, Equatable {
    public var title: String
    public var detail: String
    public var command: String
    public init(title: String, detail: String, command: String) {
        self.title = title; self.detail = detail; self.command = command
    }
}

public enum Plugins {
    public static let maxItems = 200

    private struct Manifest: Decodable {
        struct Script: Decodable { var unix: String? }
        var id: String
        var name: String
        var description: String?
        var list: Script?
        var onCommandFinished: Script?
        var settings: [Plugin.Setting]?
        var order: Int?
    }

    private static func matches(_ s: String, _ pattern: String) -> Bool {
        s.range(of: "^(?:\(pattern))$", options: .regularExpression) != nil
    }

    /// Reads one plugin folder, or nil when it is not a usable plugin. The id must be the folder's name, and
    /// scripts must be files inside the folder.
    public static func load(_ folder: URL, bundled: Bool) -> Plugin? {
        guard let data = try? Data(contentsOf: folder.appendingPathComponent("plugin.json")),
              let m = try? JSONDecoder().decode(Manifest.self, from: data),
              m.id == folder.lastPathComponent, matches(m.id, "[a-z0-9-]{1,40}"), !m.name.isEmpty else { return nil }
        func script(_ name: String?) -> URL? {
            guard let name, matches(name, #"[A-Za-z0-9_\-][A-Za-z0-9_.\-]*"#) else { return nil }
            let url = folder.appendingPathComponent(name)
            return FileManager.default.fileExists(atPath: url.path) ? url : nil
        }
        let list = script(m.list?.unix), finished = script(m.onCommandFinished?.unix)
        guard list != nil || finished != nil else { return nil }
        return Plugin(id: m.id, name: m.name, description: m.description ?? "", listScript: list, finishedScript: finished,
                      settings: (m.settings ?? []).filter { matches($0.key, "[a-z0-9_]{1,40}") }, bundled: bundled, order: m.order ?? 100)
    }

    /// Sorted by `order`, then id. A folder the user added cannot replace a bundled plugin of the same id.
    public static func discover(bundled: URL?, user: URL) -> [Plugin] {
        var out: [Plugin] = []
        for (root, isBundled) in [(bundled, true), (Optional(user), false)] {
            guard let root else { continue }
            let folders = (try? FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)) ?? []
            for f in folders.sorted(by: { $0.lastPathComponent < $1.lastPathComponent }) {
                guard let p = load(f, bundled: isBundled), !out.contains(where: { $0.id == p.id }) else { continue }
                out.append(p)
            }
        }
        return out.sorted { ($0.order, $0.id) < ($1.order, $1.id) }
    }

    /// `title <TAB> detail <TAB> command` per line. A command with control characters is dropped: typed into a
    /// terminal, they could run it (or something else) without the user pressing Return.
    public static func parse(_ output: String) -> [PluginItem] {
        var items: [PluginItem] = []
        // Split by scalar: Swift treats "\r\n" as one character. A lone "\r" inside a line stays and is refused.
        for var scalars in output.unicodeScalars.split(separator: "\n") {
            if scalars.last == "\r" { scalars = scalars.dropLast() }
            let line = String(scalars)
            let f = line.components(separatedBy: "\t")
            guard f.count == 3, !f[0].isEmpty, !f[2].trimmingCharacters(in: .whitespaces).isEmpty, f[2].count <= 1000,
                  !f.contains(where: { $0.unicodeScalars.contains { $0.properties.generalCategory == .control } }) else { continue }
            items.append(PluginItem(title: f[0], detail: f[1], command: f[2]))
            if items.count == maxItems { break }
        }
        return items
    }

    /// Variables a script gets for the plugin's settings: `url` becomes `BT_SETTING_URL`.
    public static func environment(for plugin: Plugin, values: [String: String]) -> [String: String] {
        var env: [String: String] = [:]
        for s in plugin.settings { env["BT_SETTING_\(s.key.uppercased())"] = values[s.key] ?? "" }
        return env
    }

    /// Variables describing a finished command.
    public static func environment(for entry: HistoryEntry) -> [String: String] {
        func json(_ s: String) -> String {
            guard let d = try? JSONSerialization.data(withJSONObject: s, options: [.fragmentsAllowed, .withoutEscapingSlashes]) else { return "\"\"" }
            return String(decoding: d, as: UTF8.self)
        }
        return ["BT_COMMAND": entry.command, "BT_COMMAND_JSON": json(entry.command),
                "BT_EXIT_CODE": String(entry.exitCode ?? 0), "BT_DURATION": String(Int(entry.duration ?? 0)),
                "BT_FOLDER": entry.cwd, "BT_FOLDER_JSON": json(entry.cwd)]
    }

    /// A PATH that finds Homebrew and Docker tools: apps started from the Dock get only the system folders.
    static func searchPath(_ base: String?, home: String) -> String {
        var parts = (base ?? "/usr/bin:/bin:/usr/sbin:/sbin").split(separator: ":").map(String.init)
        for extra in ["/opt/homebrew/bin", "/usr/local/bin", "\(home)/.docker/bin"] where !parts.contains(extra) {
            parts.append(extra)
        }
        return parts.joined(separator: ":")
    }

    /// Runs a script with `/bin/sh` and returns what it printed. Stops it after `timeout` seconds.
    /// Blocking: call it off the main thread.
    public static func run(_ script: URL, folder: String, extra: [String: String] = [:], timeout: TimeInterval = 8) -> String {
        let fm = FileManager.default
        // Output goes to a file, so a slow grandchild holding a pipe open can never hang the caller.
        let out = fm.temporaryDirectory.appendingPathComponent("bt-plugin-\(UUID().uuidString)")
        fm.createFile(atPath: out.path, contents: nil, attributes: [.posixPermissions: 0o600])
        defer { try? fm.removeItem(at: out) }
        guard let handle = try? FileHandle(forWritingTo: out) else { return "" }

        let home = fm.homeDirectoryForCurrentUser.path
        var isDir: ObjCBool = false
        let cwd = fm.fileExists(atPath: folder, isDirectory: &isDir) && isDir.boolValue ? folder : home
        var env = ProcessInfo.processInfo.environment
        env["PATH"] = searchPath(env["PATH"], home: home)
        env["BT_CWD"] = cwd
        env.merge(extra) { _, new in new }

        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/bin/sh")
        p.arguments = [script.path]
        p.currentDirectoryURL = URL(fileURLWithPath: cwd)
        p.environment = env
        p.standardOutput = handle
        p.standardError = FileHandle.nullDevice
        p.standardInput = FileHandle.nullDevice
        let done = DispatchSemaphore(value: 0)
        p.terminationHandler = { _ in done.signal() }
        guard (try? p.run()) != nil else { return "" }
        if done.wait(timeout: .now() + timeout) == .timedOut { p.terminate() }
        guard let read = try? FileHandle(forReadingFrom: out) else { return "" }
        defer { try? read.close() }
        return String(decoding: (try? read.read(upToCount: 256 * 1024)) ?? Data(), as: UTF8.self)
    }
}
