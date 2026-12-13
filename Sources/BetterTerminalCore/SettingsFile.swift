import Foundation

/// The hand-editable `settings.json`: the part of `AppState` a user can reasonably change in an editor.
/// Keys this app does not know are kept, so one file can be shared with the Windows and Linux app.
public enum SettingsFile {
    public struct Result {
        public var state: AppState
        /// Problems found. While there are any, the app leaves the file alone.
        public var errors: [String]
    }

    private static let encoder: JSONEncoder = {
        let e = JSONEncoder(); e.dateEncodingStrategy = .iso8601; return e
    }()
    private static let decoder: JSONDecoder = {
        let d = JSONDecoder(); d.dateDecodingStrategy = .iso8601; return d
    }()

    private static func object(_ text: String?) -> [String: Any]? {
        guard let data = text?.data(using: .utf8) else { return nil }
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }

    private static func json<T: Encodable>(_ value: T) -> Any? {
        guard let data = try? encoder.encode(value) else { return nil }
        return try? JSONSerialization.jsonObject(with: data, options: .fragmentsAllowed)
    }

    private static func values(of s: AppState) -> [String: Any] {
        var o: [String: Any] = [
            "themeMode": s.themeMode.rawValue, "themeID": s.themeID,
            "terminalFontSize": s.terminalFontSize, "terminalFontFamily": s.terminalFontFamily,
            "restoreTerminalText": s.restoreTerminalText, "confirmCloseRunning": s.confirmCloseRunning,
            "rightClickCopies": s.rightClickCopies, "notifyLongCommands": s.notifyLongCommands,
            "quickTerminalEnabled": s.quickTerminalEnabled, "quickTerminalHotkey": s.quickTerminalHotkey,
            "sshReconnect": s.sshReconnect
        ]
        o["sshProfiles"] = json(s.sshProfiles)
        o["savedCommands"] = json(s.savedCommands)
        o["shortcuts"] = json(s.shortcuts)
        return o
    }

    /// The file's text for `state`. Unknown keys of `existing` are carried over.
    public static func serialize(_ state: AppState, preserving existing: String? = nil) -> String {
        var o = object(existing) ?? [:]
        o.merge(values(of: state)) { _, new in new }
        let data = (try? JSONSerialization.data(withJSONObject: o, options: [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]))
            ?? Data("{}".utf8)
        return String(decoding: data, as: UTF8.self) + "\n"
    }

    /// Applies the file's text to `state`. A bad value is reported and skipped; the rest still applies.
    public static func apply(_ text: String, to state: AppState, hotkeys: Set<String>) -> Result {
        guard let o = object(text) else {
            return Result(state: state, errors: ["The file is not a valid JSON object."])
        }
        var s = state
        var errors: [String] = []
        func bad(_ key: String) { errors.append("“\(key)” has an invalid value") }
        func bool(_ key: String, _ set: (Bool) -> Void) {
            guard let v = o[key] else { return }
            // JSONSerialization reports true/false and 0/1 as NSNumber; accept real booleans only.
            if let n = v as? NSNumber, CFGetTypeID(n) == CFBooleanGetTypeID() { set(n.boolValue) } else { bad(key) }
        }
        func string(_ key: String, where ok: (String) -> Bool = { _ in true }, _ set: (String) -> Void) {
            guard let v = o[key] else { return }
            if let x = v as? String, ok(x) { set(x) } else { bad(key) }
        }
        /// `match` finds the current entry a hand-written one without an id stands for, so its id is kept.
        func list<T: Codable & Identifiable>(_ key: String, _ current: [T], match: (T, T) -> Bool,
                                             complete: (inout [String: Any]) -> Void = { _ in },
                                             _ set: ([T]) -> Void) where T.ID == UUID {
            guard let v = o[key] else { return }
            guard let raw = v as? [[String: Any]] else { bad(key); return }
            var out: [T] = []
            var used = Set<UUID>()
            for var entry in raw {
                let hadID = entry["id"] != nil
                if !hadID { entry["id"] = UUID().uuidString }
                complete(&entry)
                guard let data = try? JSONSerialization.data(withJSONObject: entry),
                      var item = try? decoder.decode(T.self, from: data) else { bad(key); return }
                if !hadID, let old = current.first(where: { !used.contains($0.id) && match($0, item) }) {
                    entry["id"] = old.id.uuidString
                    if let d = try? JSONSerialization.data(withJSONObject: entry), let same = try? decoder.decode(T.self, from: d) { item = same }
                }
                used.insert(item.id)
                out.append(item)
            }
            set(out)
        }

        string("themeMode", where: { ThemeMode(rawValue: $0) != nil }) { s.themeMode = ThemeMode(rawValue: $0)! }
        string("themeID") { s.themeID = $0 }
        if let v = o["terminalFontSize"] {
            if let n = v as? NSNumber, CFGetTypeID(n) != CFBooleanGetTypeID(), (9...32).contains(n.doubleValue) {
                s.terminalFontSize = n.doubleValue
            } else { bad("terminalFontSize") }
        }
        string("terminalFontFamily") { s.terminalFontFamily = $0 }
        bool("restoreTerminalText") { s.restoreTerminalText = $0 }
        bool("confirmCloseRunning") { s.confirmCloseRunning = $0 }
        bool("rightClickCopies") { s.rightClickCopies = $0 }
        bool("notifyLongCommands") { s.notifyLongCommands = $0 }
        bool("quickTerminalEnabled") { s.quickTerminalEnabled = $0 }
        string("quickTerminalHotkey", where: hotkeys.contains) { s.quickTerminalHotkey = $0 }
        bool("sshReconnect") { s.sshReconnect = $0 }
        list("sshProfiles", s.sshProfiles, match: { $0.host == $1.host && $0.name == $1.name }) { s.sshProfiles = $0 }
        list("savedCommands", s.savedCommands, match: { $0.command == $1.command }, complete: { e in
            if e["name"] == nil { e["name"] = "" }
            if e["createdAt"] == nil { e["createdAt"] = ISO8601DateFormatter().string(from: Date()) }
        }) { new in
            // A hand-written entry has no date: keep the one it already had.
            s.savedCommands = new.map { n in
                var n = n
                if let old = state.savedCommands.first(where: { $0.id == n.id }) { n.createdAt = old.createdAt }
                return n
            }
        }
        list("shortcuts", s.shortcuts, match: { $0.name == $1.name }) { new in
            if new.allSatisfy(\.isValid), Set(new.map(\.name)).count == new.count { s.shortcuts = new } else { bad("shortcuts") }
        }
        return Result(state: s, errors: errors)
    }
}
