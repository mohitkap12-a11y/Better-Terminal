import Foundation

/// Export / import of app data (Settings ▸ Data). The export is a folder of JSON files that the app zips:
///
///     manifest.json        format version, app version, date, categories inside
///     settings.json        appearance, font, terminal and quick-terminal options
///     themes.json          imported colour themes
///     templates.json       workspace templates
///     saved-commands.json  saved commands
///     shortcuts.json       command shortcuts (aliases)
///     ssh-profiles.json    SSH profiles
///     workspaces.json      workspaces, tabs, layouts (no history, no terminal text)
///
/// Command history and terminal text are never exported: they can contain secrets.
public enum ExportCategory: String, Codable, CaseIterable, Sendable, Identifiable {
    case settings, themes, templates, savedCommands, shortcuts, sshProfiles, workspaces

    public var id: String { rawValue }

    public var title: String {
        switch self {
        case .settings: return "Settings"
        case .themes: return "Imported themes"
        case .templates: return "Workspace templates"
        case .savedCommands: return "Saved commands"
        case .shortcuts: return "Command shortcuts"
        case .sshProfiles: return "SSH profiles"
        case .workspaces: return "Workspaces and tabs"
        }
    }

    public var detail: String {
        switch self {
        case .settings: return "Appearance, font, terminal options and the quick terminal key"
        case .themes: return "Colour themes imported from iTerm2, Ghostty or kitty"
        case .templates: return "Layouts, folders and startup commands"
        case .savedCommands: return "Commands from ⌘K ▸ Saved"
        case .shortcuts: return "Short names that expand to long commands, like gpush"
        case .sshProfiles: return "Saved hosts. No passwords or key contents"
        case .workspaces: return "Names, colours, layouts, tabs and their folders. Not history or terminal text"
        }
    }

    var fileName: String {
        switch self {
        case .settings: return "settings.json"
        case .themes: return "themes.json"
        case .templates: return "templates.json"
        case .savedCommands: return "saved-commands.json"
        case .shortcuts: return "shortcuts.json"
        case .sshProfiles: return "ssh-profiles.json"
        case .workspaces: return "workspaces.json"
        }
    }
}

public enum ImportMode: String, CaseIterable, Sendable, Identifiable {
    /// Items from the file are added next to the current ones; duplicates are skipped.
    case merge
    /// Selected categories are replaced by the file's content.
    case replace
    public var id: String { rawValue }
}

public enum DataTransferError: Error, LocalizedError, Equatable {
    case notAnExport
    case newerFormat(Int)
    case unreadable(String)

    public var errorDescription: String? {
        switch self {
        case .notAnExport: return "This file is not a Better Terminal export."
        case .newerFormat(let v): return "This export was made by a newer version of Better Terminal (format \(v)). Update the app and try again."
        case .unreadable(let f): return "Part of the export could not be read (\(f))."
        }
    }
}

public struct ExportManifest: Codable, Sendable, Equatable {
    public static let currentFormat = 1
    public static let fileName = "manifest.json"
    public var app: String = "Better Terminal"
    public var formatVersion: Int
    public var appVersion: String
    public var exportedAt: Date
    public var categories: [ExportCategory]

    public init(formatVersion: Int = ExportManifest.currentFormat, appVersion: String, exportedAt: Date = Date(),
                categories: [ExportCategory]) {
        self.formatVersion = formatVersion; self.appVersion = appVersion
        self.exportedAt = exportedAt; self.categories = categories
    }

    public init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        app = try c.decodeIfPresent(String.self, forKey: .app) ?? "Better Terminal"
        formatVersion = try c.decode(Int.self, forKey: .formatVersion)
        appVersion = try c.decodeIfPresent(String.self, forKey: .appVersion) ?? "?"
        exportedAt = try c.decodeIfPresent(Date.self, forKey: .exportedAt) ?? Date(timeIntervalSince1970: 0)
        // Unknown categories (from a newer app) are dropped instead of failing the whole import.
        let raw = try c.decodeIfPresent([String].self, forKey: .categories) ?? []
        categories = raw.compactMap(ExportCategory.init(rawValue:))
    }
}

/// The scalar options of `AppState`. Tolerant decoding: missing keys keep the current value when applied.
public struct ExportSettings: Codable, Sendable, Equatable {
    public var themeMode: ThemeMode?
    public var themeID: String?
    public var terminalFontSize: Double?
    public var terminalFontFamily: String?
    public var restoreTerminalText: Bool?
    public var confirmCloseRunning: Bool?
    public var notifyLongCommands: Bool?
    public var quickTerminalEnabled: Bool?
    public var quickTerminalHotkey: String?
    public var rightClickCopies: Bool?
    public var sshReconnect: Bool?

    public init(_ s: AppState) {
        themeMode = s.themeMode; themeID = s.themeID
        terminalFontSize = s.terminalFontSize; terminalFontFamily = s.terminalFontFamily
        restoreTerminalText = s.restoreTerminalText; confirmCloseRunning = s.confirmCloseRunning
        notifyLongCommands = s.notifyLongCommands; quickTerminalEnabled = s.quickTerminalEnabled
        quickTerminalHotkey = s.quickTerminalHotkey; rightClickCopies = s.rightClickCopies
        sshReconnect = s.sshReconnect
    }

    public init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        themeMode = try? c.decodeIfPresent(ThemeMode.self, forKey: .themeMode)
        themeID = try? c.decodeIfPresent(String.self, forKey: .themeID)
        terminalFontSize = try? c.decodeIfPresent(Double.self, forKey: .terminalFontSize)
        terminalFontFamily = try? c.decodeIfPresent(String.self, forKey: .terminalFontFamily)
        restoreTerminalText = try? c.decodeIfPresent(Bool.self, forKey: .restoreTerminalText)
        confirmCloseRunning = try? c.decodeIfPresent(Bool.self, forKey: .confirmCloseRunning)
        notifyLongCommands = try? c.decodeIfPresent(Bool.self, forKey: .notifyLongCommands)
        quickTerminalEnabled = try? c.decodeIfPresent(Bool.self, forKey: .quickTerminalEnabled)
        quickTerminalHotkey = try? c.decodeIfPresent(String.self, forKey: .quickTerminalHotkey)
        rightClickCopies = try? c.decodeIfPresent(Bool.self, forKey: .rightClickCopies)
        sshReconnect = try? c.decodeIfPresent(Bool.self, forKey: .sshReconnect)
    }

    public func apply(to s: inout AppState) {
        if let v = themeMode { s.themeMode = v }
        if let v = themeID { s.themeID = v }
        if let v = terminalFontSize, v.isFinite { s.terminalFontSize = min(max(v, 9), 32) }
        if let v = terminalFontFamily { s.terminalFontFamily = v }
        if let v = restoreTerminalText { s.restoreTerminalText = v }
        if let v = confirmCloseRunning { s.confirmCloseRunning = v }
        if let v = notifyLongCommands { s.notifyLongCommands = v }
        if let v = quickTerminalEnabled { s.quickTerminalEnabled = v }
        if let v = quickTerminalHotkey { s.quickTerminalHotkey = v }
        if let v = sshReconnect { s.sshReconnect = v }
        if let v = rightClickCopies { s.rightClickCopies = v }
    }
}

public struct ExportedWorkspaces: Codable, Sendable, Equatable {
    public var workspaces: [Workspace]
    public var activeWorkspaceID: UUID?
}

/// Everything one export holds. Categories that were not exported are nil.
public struct ExportBundle: Sendable {
    public var manifest: ExportManifest
    public var settings: ExportSettings?
    public var themes: [CustomTheme]?
    public var templates: [WorkspaceTemplate]?
    public var savedCommands: [SavedCommand]?
    public var shortcuts: [CommandShortcut]?
    public var sshProfiles: [SSHProfile]?
    public var workspaces: ExportedWorkspaces?

    /// Categories actually present (listed in the manifest and with a readable file).
    public var available: [ExportCategory] {
        ExportCategory.allCases.filter {
            switch $0 {
            case .settings: return settings != nil
            case .themes: return themes != nil
            case .templates: return templates != nil
            case .savedCommands: return savedCommands != nil
            case .shortcuts: return shortcuts != nil
            case .sshProfiles: return sshProfiles != nil
            case .workspaces: return workspaces != nil
            }
        }
    }

    public init(state: AppState, categories: Set<ExportCategory>, appVersion: String, date: Date = Date()) {
        let cats = ExportCategory.allCases.filter(categories.contains)
        manifest = ExportManifest(appVersion: appVersion, exportedAt: date, categories: cats)
        if categories.contains(.settings) { settings = ExportSettings(state) }
        if categories.contains(.themes) { themes = state.customThemes }
        if categories.contains(.templates) { templates = state.templates }
        if categories.contains(.savedCommands) { savedCommands = state.savedCommands }
        if categories.contains(.shortcuts) { shortcuts = state.shortcuts }
        if categories.contains(.sshProfiles) { sshProfiles = state.sshProfiles }
        if categories.contains(.workspaces) {
            workspaces = ExportedWorkspaces(workspaces: state.workspaces, activeWorkspaceID: state.activeWorkspaceID)
        }
    }

    private static let encoder: JSONEncoder = {
        let e = JSONEncoder(); e.dateEncodingStrategy = .iso8601
        e.outputFormatting = [.prettyPrinted, .sortedKeys]; return e
    }()
    private static let decoder: JSONDecoder = {
        let d = JSONDecoder(); d.dateDecodingStrategy = .iso8601; return d
    }()

    /// Writes the export's JSON files into `directory` (created if needed).
    public func write(to directory: URL) throws {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        func put<T: Encodable>(_ value: T?, _ name: String) throws {
            guard let value else { return }
            try Self.encoder.encode(value).write(to: directory.appendingPathComponent(name), options: .atomic)
        }
        try put(manifest, ExportManifest.fileName)
        try put(settings, ExportCategory.settings.fileName)
        try put(themes, ExportCategory.themes.fileName)
        try put(templates, ExportCategory.templates.fileName)
        try put(savedCommands, ExportCategory.savedCommands.fileName)
        try put(shortcuts, ExportCategory.shortcuts.fileName)
        try put(sshProfiles, ExportCategory.sshProfiles.fileName)
        try put(workspaces, ExportCategory.workspaces.fileName)
    }

    /// Reads an export folder. The manifest may sit at the top or inside one sub-folder (zips made by Finder do that).
    public init(contentsOf directory: URL) throws {
        let root = try Self.locateRoot(directory)
        guard let data = try? Data(contentsOf: root.appendingPathComponent(ExportManifest.fileName)),
              let manifest = try? Self.decoder.decode(ExportManifest.self, from: data),
              manifest.app == "Better Terminal" else { throw DataTransferError.notAnExport }
        guard manifest.formatVersion <= ExportManifest.currentFormat else {
            throw DataTransferError.newerFormat(manifest.formatVersion)
        }
        self.manifest = manifest
        func get<T: Decodable>(_ type: T.Type, _ category: ExportCategory) throws -> T? {
            guard manifest.categories.contains(category) else { return nil }
            let url = root.appendingPathComponent(category.fileName)
            guard let data = try? Data(contentsOf: url) else { return nil }
            do { return try Self.decoder.decode(T.self, from: data) }
            catch { throw DataTransferError.unreadable(category.fileName) }
        }
        settings = try get(ExportSettings.self, .settings)
        themes = try get([CustomTheme].self, .themes)
        templates = try get([WorkspaceTemplate].self, .templates)
        savedCommands = try get([SavedCommand].self, .savedCommands)
        shortcuts = try get([CommandShortcut].self, .shortcuts)
        sshProfiles = try get([SSHProfile].self, .sshProfiles)
        workspaces = try get(ExportedWorkspaces.self, .workspaces)
    }

    private static func locateRoot(_ directory: URL) throws -> URL {
        let fm = FileManager.default
        if fm.fileExists(atPath: directory.appendingPathComponent(ExportManifest.fileName).path) { return directory }
        let children = (try? fm.contentsOfDirectory(at: directory, includingPropertiesForKeys: [.isDirectoryKey])) ?? []
        for child in children where child.lastPathComponent != "__MACOSX" {
            if fm.fileExists(atPath: child.appendingPathComponent(ExportManifest.fileName).path) { return child }
        }
        throw DataTransferError.notAnExport
    }
}

/// What an import changed, for the confirmation message and for the app to clean up closed tabs.
public struct ImportOutcome: Sendable {
    public var state: AppState
    /// Tabs that no longer exist (Replace on workspaces): their shells, history and text should go.
    public var removedTabIDs: [UUID] = []
    public var addedWorkspaces = 0
    public var addedThemes = 0
    public var addedTemplates = 0
    public var addedSavedCommands = 0
    public var addedShortcuts = 0
    public var addedSSHProfiles = 0
    public var settingsApplied = false

    public var summary: String {
        var parts: [String] = []
        if settingsApplied { parts.append("settings") }
        func count(_ n: Int, _ one: String, _ many: String) { if n > 0 { parts.append("\(n) \(n == 1 ? one : many)") } }
        count(addedWorkspaces, "workspace", "workspaces")
        count(addedThemes, "theme", "themes")
        count(addedTemplates, "template", "templates")
        count(addedSavedCommands, "saved command", "saved commands")
        count(addedShortcuts, "shortcut", "shortcuts")
        count(addedSSHProfiles, "SSH profile", "SSH profiles")
        return parts.isEmpty ? "Nothing new to import." : "Imported " + parts.joined(separator: ", ") + "."
    }
}

extension AppState {
    /// The state after importing `categories` of `bundle`. Pure: the caller applies it and cleans up removed tabs.
    public func importing(_ bundle: ExportBundle, categories: Set<ExportCategory>, mode: ImportMode) -> ImportOutcome {
        var s = self
        var out = ImportOutcome(state: s)
        let homeFallback = NSHomeDirectory()

        if categories.contains(.themes), let themes = bundle.themes {
            if mode == .replace {
                s.customThemes = themes
                out.addedThemes = themes.count
            } else {
                for t in themes where !s.customThemes.contains(where: { $0.id == t.id || $0.sameColours(as: t) }) {
                    s.customThemes.append(t); out.addedThemes += 1
                }
            }
        }

        if categories.contains(.templates), let templates = bundle.templates {
            if mode == .replace {
                s.templates = templates
                out.addedTemplates = templates.count
            } else {
                for t in templates where !s.templates.contains(where: { $0.id == t.id || $0 == t }) {
                    s.templates.append(t); out.addedTemplates += 1
                }
            }
        }

        if categories.contains(.savedCommands), let saved = bundle.savedCommands {
            if mode == .replace { s.savedCommands = [] }
            for c in saved {
                if s.saveCommand(c.command, name: c.name) { out.addedSavedCommands += 1 }
            }
        }

        if categories.contains(.shortcuts), let list = bundle.shortcuts {
            if mode == .replace { s.shortcuts = [] }
            for x in list where x.isValid {
                if s.addShortcut(name: x.name, command: x.command) { out.addedShortcuts += 1 }
            }
        }

        if categories.contains(.sshProfiles), let list = bundle.sshProfiles {
            if mode == .replace { s.sshProfiles = [] }
            for p in list where p.command != nil {
                guard !s.sshProfiles.contains(where: { $0.id == p.id || ($0.command == p.command && $0.displayName == p.displayName) }) else { continue }
                s.sshProfiles.append(p); out.addedSSHProfiles += 1
            }
        }

        if categories.contains(.workspaces), let exported = bundle.workspaces, !exported.workspaces.isEmpty {
            // Fresh IDs: history and terminal text files are keyed by tab ID and must not attach to imported tabs.
            var activeID: UUID?
            let fresh: [Workspace] = exported.workspaces.map { ws in
                var copy = ws
                copy.id = UUID()
                if ws.id == exported.activeWorkspaceID { activeID = copy.id }
                var activeTab: UUID?
                copy.tabs = ws.tabs.map { tab in
                    var t = tab
                    t.id = UUID()
                    // Never run commands from a file on open: an export from someone else could hold anything.
                    t.startupCommand = nil
                    if tab.id == ws.activeTabID { activeTab = t.id }
                    var isDir: ObjCBool = false
                    if !FileManager.default.fileExists(atPath: t.cwd, isDirectory: &isDir) || !isDir.boolValue {
                        t.cwd = homeFallback       // the folder does not exist on this Mac
                    }
                    return t
                }
                if copy.tabs.isEmpty { copy.addTab() }
                copy.activeTabID = activeTab ?? copy.tabs.first?.id
                return copy
            }
            if mode == .replace {
                out.removedTabIDs = s.workspaces.flatMap { $0.tabs.map(\.id) }
                s.workspaces = fresh
                s.activeWorkspaceID = activeID ?? fresh.first?.id
            } else {
                s.workspaces.append(contentsOf: fresh)
            }
            out.addedWorkspaces = fresh.count
        }

        // Settings last, so a theme ID can be checked against the themes now present.
        if categories.contains(.settings), let settings = bundle.settings {
            settings.apply(to: &s)
            out.settingsApplied = true
        }
        if s.themeID.hasPrefix("custom-"), !s.customThemes.contains(where: { "custom-" + $0.id == s.themeID }) {
            // The same theme may already be installed under another ID (imported separately on each Mac).
            let source = bundle.themes?.first { "custom-" + $0.id == s.themeID }
            let local = source.flatMap { src in s.customThemes.first { $0.sameColours(as: src) } }
            s.themeID = local.map { "custom-" + $0.id } ?? "default"
        }

        out.state = s
        return out
    }
}

extension CustomTheme {
    /// Same name and colours (an import of a theme already imported under another ID).
    func sameColours(as o: CustomTheme) -> Bool {
        name == o.name && background.lowercased() == o.background.lowercased()
            && foreground.lowercased() == o.foreground.lowercased() && accent.lowercased() == o.accent.lowercased()
            && ansi.map { $0.lowercased() } == o.ansi.map { $0.lowercased() }
    }
}
