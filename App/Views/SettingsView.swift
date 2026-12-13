import SwiftUI
import UniformTypeIdentifiers
import BetterTerminalCore

/// The settings pages, in the same order as on Windows and Linux.
enum SettingsPane: String, CaseIterable, Identifiable {
    case general = "General", appearance = "Appearance", ssh = "SSH", plugins = "Plugins"
    case quick = "Quick terminal", notifications = "Notifications", templates = "Templates"
    case commands = "Saved commands", aliases = "Command shortcuts", data = "Data"
    case updates = "Updates", shortcuts = "Shortcuts", about = "About"
    var id: String { rawValue }
}

/// Settings, inside the main window: a list of pages on the left, the chosen one on the right.
struct SettingsPage: View {
    @Environment(AppModel.self) private var model
    @Environment(\.theme) private var theme

    var body: some View {
        HStack(spacing: 0) {
            nav
            Rectangle().fill(theme.hairline).frame(width: 1)
            ScrollView {
                VStack(alignment: .leading, spacing: 28) { page }
                    .frame(maxWidth: 820, alignment: .leading)
                    .padding(.horizontal, 28)
                    .padding(.top, 48)
                    .padding(.bottom, 28)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .id(model.settingsPane)   // each page starts at the top
        }
    }

    private var nav: some View {
        VStack(alignment: .leading, spacing: 2) {
            ScrollView {
                VStack(alignment: .leading, spacing: 2) {
                    ForEach(SettingsPane.allCases) { pane in
                        let selected = model.settingsPane == pane
                        Button { model.settingsPane = pane } label: {
                            Text(pane.rawValue)
                                .font(.system(size: 13, weight: selected ? .semibold : .regular))
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(.horizontal, 10).padding(.vertical, 6)
                                .background(selected ? theme.selection : .clear,
                                            in: RoundedRectangle(cornerRadius: 7, style: .continuous))
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(selected ? .isSelected : [])
                    }
                }
            }
            Button { model.route = .terminal } label: {
                Label("Back to terminals", systemImage: "arrow.left")
                    .font(.system(size: 12.5)).foregroundStyle(theme.muted)
                    .padding(.horizontal, 10).padding(.vertical, 6)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
        .padding(.horizontal, 10).padding(.top, 44).padding(.bottom, 12)
        .frame(width: 176)
    }

    @ViewBuilder private var page: some View {
        switch model.settingsPane {
        case .general: GeneralSection()
        case .appearance: AppearanceSection()
        case .ssh: SSHSection()
        case .plugins: PluginsSection()
        case .quick: QuickTerminalSection()
        case .notifications: NotificationsSection()
        case .templates: TemplatesSection()
        case .commands: SavedCommandsSection()
        case .aliases: ShortcutsEditorSection()
        case .data: DataSection()
        case .updates: UpdatesSection()
        case .shortcuts: ShortcutsSection()
        case .about:
            AboutSection()
            SupportSection()
        }
    }
}

private struct AppearanceSection: View {
    @Environment(AppModel.self) private var model

    private func runImport() {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true
        panel.canChooseDirectories = false
        panel.message = "Choose colour scheme files (.itermcolors, Ghostty or kitty theme text)"
        guard panel.runModal() == .OK else { return }
        model.importThemes(panel.urls)
    }

    var body: some View {
        @Bindable var model = model
        SettingsSection(title: "Appearance", subtitle: "Colours, light and dark, and the terminal font") {
            SettingsRow(title: "Mode",
                        subtitle: model.activeCustomTheme.map { "\($0.name) is a \($0.isDark ? "dark" : "light") theme, so the window stays \($0.isDark ? "dark" : "light"). Pick a built-in theme to use System, Light or Dark." }
                            ?? "System follows the macOS appearance",
                        showsDivider: false) {
                ChoiceChips(values: ThemeMode.allCases, selection: $model.state.themeMode) { $0.rawValue.capitalized }
                    .disabled(model.activeCustomTheme != nil)
                    .opacity(model.activeCustomTheme != nil ? 0.45 : 1)
            }
            SettingsRow(title: "Font",
                        subtitle: "Any monospaced font installed on this Mac. Ligatures are not supported by the terminal engine yet.") {
                Picker("", selection: $model.state.terminalFontFamily) {
                    Text("System Mono").tag("")
                    ForEach(monospacedFamilies, id: \.self) { Text($0).tag($0) }
                }
                .labelsHidden().frame(width: 200)
            }
            SettingsRow(title: "Font size", subtitle: "⌘+ and ⌘− change it too") {
                Stepper("\(Int(model.state.terminalFontSize)) pt", value: $model.state.terminalFontSize, in: 9...32, step: 1)
                    .monospacedDigit()
            }
            SettingsRow(title: "Colour theme", subtitle: "Soft palettes for the window and the terminal") { EmptyView() }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: 4), spacing: 12) {
                ForEach(model.allThemes) { t in
                    ThemeSwatch(theme: t, selected: t.id == model.state.themeID)
                        .onTapGesture { withAnimation(.easeOut(duration: 0.15)) { model.useTheme(t.id) } }
                        .contextMenu {
                            if t.id.hasPrefix("custom-") {
                                Button("Remove Theme", role: .destructive) { model.deleteCustomTheme(String(t.id.dropFirst(7))) }
                            }
                        }
                }
            }
            .padding(.bottom, 8)
            SettingsRow(title: "Import a theme",
                        subtitle: "iTerm2 colour presets (.itermcolors) and Ghostty or kitty theme files. Right-click an imported theme to remove it.",
                        showsDivider: false) {
                PillButton(title: "Import…") { runImport() }
            }
        }
    }
}

private struct ThemeSwatch: View {
    @Environment(\.colorScheme) private var scheme
    let theme: Theme
    let selected: Bool

    var body: some View {
        VStack(spacing: 6) {
            HStack(spacing: 0) {
                Rectangle().fill(theme.sidebar).frame(width: 22)
                ZStack(alignment: .topLeading) {
                    theme.terminalBackground(scheme)
                    VStack(alignment: .leading, spacing: 4) {
                        Capsule().fill(theme.accent).frame(width: 18, height: 4)
                        Capsule().fill(theme.terminalForeground(scheme).opacity(0.75)).frame(width: 36, height: 4)
                        Capsule().fill(theme.terminalForeground(scheme).opacity(0.4)).frame(width: 24, height: 4)
                    }
                    .padding(8)
                }
            }
            .frame(height: 54)
            .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .strokeBorder(selected ? theme.accent : Color.primary.opacity(0.12), lineWidth: selected ? 2 : 1)
            }
            Text(theme.name).font(.system(size: 11.5, weight: selected ? .semibold : .regular))
        }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityLabel(theme.name)
        .accessibilityAddTraits(selected ? [.isButton, .isSelected] : .isButton)
    }
}

private let monospacedFamilies: [String] = {
    let fm = NSFontManager.shared
    return fm.availableFontFamilies.filter { family in
        guard let m = fm.availableMembers(ofFontFamily: family)?.first, let name = m[0] as? String,
              let f = NSFont(name: name, size: 12) else { return false }
        return f.isFixedPitch
    }.sorted()
}()

private struct GeneralSection: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        SettingsSection(title: "General", subtitle: "How Better Terminal starts and closes") {
            SettingsRow(title: "Resume on relaunch",
                        subtitle: "Reopen your workspaces and tabs with their text and history. Running programs can't be revived; a fresh shell starts below. The text is stored on this Mac and may contain anything you printed, so turn this off if you handle secrets.",
                        showsDivider: false) {
                Toggle("", isOn: $model.state.restoreTerminalText).labelsHidden().toggleStyle(.switch)
                    .onChange(of: model.state.restoreTerminalText) { _, on in
                        if !on { model.clearSavedTerminalText() }
                    }
            }
            SettingsRow(title: "Confirm before closing a busy tab",
                        subtitle: "Ask first when a command is still running in the tab you close.") {
                Toggle("", isOn: $model.state.confirmCloseRunning).labelsHidden().toggleStyle(.switch)
            }
            SettingsRow(title: "Right-click copies selected text",
                        subtitle: "Off: right-click always shows the menu (copy, paste, find, split…). On: with text selected it copies immediately.") {
                Toggle("", isOn: $model.state.rightClickCopies).labelsHidden().toggleStyle(.switch)
            }
            SettingsRow(title: "Walkthrough", subtitle: "Replay the quick tour") {
                PillButton(title: "Show Walkthrough") { model.route = .terminal; model.walkthroughOpen = true }
            }
        }
    }
}

private struct QuickTerminalSection: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        SettingsSection(title: "Quick terminal", subtitle: "A small terminal in the bottom-right corner, from any app. It opens in the folder of the Finder window or tab you came from") {
            SettingsRow(title: "Quick terminal", subtitle: "Esc or the key hides it.", showsDivider: false) {
                Toggle("", isOn: Binding(get: { model.state.quickTerminalEnabled }, set: { model.setQuickTerminal($0) }))
                    .labelsHidden().toggleStyle(.switch).accessibilityLabel("Quick terminal")
            }
            if model.state.quickTerminalEnabled {
                SettingsRow(title: "Quick terminal key",
                            subtitle: model.quickStatus.isEmpty ? "Choose the key that opens it." : model.quickStatus) {
                    HStack(spacing: 8) {
                        Picker("", selection: Binding(get: { model.state.quickTerminalHotkey }, set: { model.setQuickHotkey($0) })) {
                            ForEach(QuickHotkey.allCases) { Text($0.label).tag($0.rawValue) }
                        }
                        .labelsHidden().frame(width: 190)
                        PillButton(title: "Show now") { QuickTerminal.shared.toggle() }
                    }
                }
            }
        }
    }
}

private struct NotificationsSection: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        SettingsSection(title: "Notifications", subtitle: "Know when a long command finishes in a tab you are not looking at") {
            SettingsRow(title: "Notify when long commands finish",
                        subtitle: "A notification when a command ran 10 seconds or more.", showsDivider: false) {
                Toggle("", isOn: Binding(get: { model.state.notifyLongCommands }, set: { model.setNotifyLongCommands($0) }))
                    .labelsHidden().toggleStyle(.switch)
            }
        }
    }
}

private struct TemplatesSection: View {
    @Environment(AppModel.self) private var model
    @Environment(\.theme) private var theme
    @State private var editing: WorkspaceTemplate?

    var body: some View {
        SettingsSection(title: "Workspace templates", subtitle: "Open a whole setup in one click: layout, folders, startup commands") {
            if model.state.templates.isEmpty {
                Text("No templates yet. Right-click a workspace in the sidebar and choose Save as Template, or save the current one here.")
                    .font(.system(size: 12.5)).foregroundStyle(theme.muted).fixedSize(horizontal: false, vertical: true)
                    .padding(.vertical, 10)
            }
            ForEach(model.state.templates) { t in
                SettingsRow(title: t.name, subtitle: "\(t.layout.label) · \(t.tabs.count) tab\(t.tabs.count == 1 ? "" : "s")",
                            showsDivider: t.id != model.state.templates.first?.id) {
                    HStack(spacing: 8) {
                        PillButton(title: "Open") { model.newWorkspace(from: t) }
                        PillButton(title: "Edit") { editing = t }
                        PillButton(title: "Delete") { model.deleteTemplate(t.id) }
                    }
                }
            }
            SettingsRow(title: "Save current workspace", subtitle: "Captures its layout and each tab's folder.", showsDivider: !model.state.templates.isEmpty) {
                PillButton(title: "Save as Template") { model.saveTemplate() }
            }
        }
        .sheet(item: $editing) { t in TemplateEditor(template: t) }
    }
}

private struct TemplateEditor: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State var template: WorkspaceTemplate

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Edit template").font(.headline)
            HStack {
                TextField("Name", text: $template.name)
                Picker("Layout", selection: $template.layout) {
                    ForEach(PaneLayout.presets) { Text($0.label).tag($0) }
                }
                .frame(width: 150)
            }
            Text("Tabs").font(.subheadline).foregroundStyle(.secondary)
            ScrollView {
                VStack(spacing: 8) {
                    ForEach($template.tabs) { $tab in
                        HStack {
                            TextField("Title", text: $tab.title).frame(width: 110)
                            TextField("Folder", text: $tab.cwd)
                            TextField("Startup command (optional)", text: $tab.command)
                            Button { template.tabs.removeAll { $0.id == tab.id } } label: { Image(systemName: "minus.circle") }
                                .buttonStyle(.borderless).accessibilityLabel("Remove tab")
                        }
                    }
                }
            }
            .frame(minHeight: 120, maxHeight: 260)
            HStack {
                Button("Add Tab") { template.tabs.append(.init()) }
                Spacer()
                Button("Cancel") { dismiss() }
                Button("Save") {
                    if let i = model.state.templates.firstIndex(where: { $0.id == template.id }) { model.state.templates[i] = template }
                    dismiss()
                }
                .keyboardShortcut(.defaultAction)
                .disabled(template.name.trimmingCharacters(in: .whitespaces).isEmpty || template.tabs.isEmpty)
            }
        }
        .padding(20).frame(width: 640)
    }
}

private struct SavedCommandsSection: View {
    @Environment(AppModel.self) private var model
    @Environment(\.theme) private var theme
    @State private var editing: SavedCommand?

    var body: some View {
        let saved = model.state.savedCommands
        SettingsSection(title: "Saved commands", subtitle: "Commands you use often. Open them from ⌘K ▸ Saved in any terminal") {
            if saved.isEmpty {
                Text("No saved commands yet. Star a command in a tab's history (⇧⌘H), press ⌘S on one in ⌘K ▸ Commands, or add one here.")
                    .font(.system(size: 12.5)).foregroundStyle(theme.muted).fixedSize(horizontal: false, vertical: true)
                    .padding(.vertical, 10)
            }
            ForEach(Array(saved.enumerated()), id: \.element.id) { i, c in
                SettingsRow(title: c.title, subtitle: c.hasName ? c.command : "", showsDivider: i > 0) {
                    HStack(spacing: 8) {
                        Button { model.state.moveSavedCommand(c.id, by: -1) } label: { Image(systemName: "chevron.up") }
                            .buttonStyle(.borderless).disabled(i == 0).accessibilityLabel("Move up")
                        Button { model.state.moveSavedCommand(c.id, by: 1) } label: { Image(systemName: "chevron.down") }
                            .buttonStyle(.borderless).disabled(i == saved.count - 1).accessibilityLabel("Move down")
                        PillButton(title: "Edit") { editing = c }
                        PillButton(title: "Delete") { model.state.removeSavedCommand(c.id) }
                    }
                }
            }
            SettingsRow(title: "Add a command", subtitle: "With an optional name, such as “Deploy staging”.", showsDivider: false) {
                PillButton(title: "Add Command") { editing = SavedCommand(command: "") }
            }
        }
        .sheet(item: $editing) { c in SavedCommandEditor(saved: c) }
    }
}

private struct ShortcutsEditorSection: View {
    @Environment(AppModel.self) private var model
    @Environment(\.theme) private var theme
    @State private var name = ""
    @State private var command = ""

    private var nameTaken: Bool { model.state.shortcuts.contains { $0.name == name.trimmingCharacters(in: .whitespaces) } }
    private var canAdd: Bool {
        CommandShortcut(name: name.trimmingCharacters(in: .whitespaces), command: command).isValid && !nameTaken
    }

    var body: some View {
        SettingsSection(title: "Command shortcuts", subtitle: "Type a short name instead of a long command. Works in zsh, bash and fish; applies to terminals you open next. Included in Export") {
            if model.state.shortcuts.isEmpty {
                Text("No shortcuts yet. Add one below, for example gpush for git push origin main.")
                    .font(.system(size: 12.5)).foregroundStyle(theme.muted).padding(.vertical, 10)
            }
            ForEach(model.state.shortcuts) { x in
                SettingsRow(title: x.name, subtitle: x.command, showsDivider: x.id != model.state.shortcuts.first?.id) {
                    PillButton(title: "Delete") { model.state.shortcuts.removeAll { $0.id == x.id } }
                }
            }
            HStack(spacing: 8) {
                TextField("gpush", text: $name).frame(width: 130)
                Text("→").foregroundStyle(theme.muted)
                TextField("git push origin main", text: $command)
                PillButton(title: "Add") {
                    if model.state.addShortcut(name: name, command: command) { name = ""; command = "" }
                }
                .disabled(!canAdd)
            }
            .font(.system(.body, design: .monospaced))
            .padding(.vertical, 10)
        }
    }
}

private struct SSHSection: View {
    @Environment(AppModel.self) private var model
    @Environment(\.theme) private var theme
    @State private var editing: SSHProfile?
    @State private var message = ""

    var body: some View {
        @Bindable var model = model
        SettingsSection(title: "SSH", subtitle: "Saved hosts open in a new tab. Find them in ⌘K by typing “ssh”. Passwords and keys stay with your ssh setup") {
            if model.state.sshProfiles.isEmpty {
                Text("No profiles yet. Add one, or import the hosts in ~/.ssh/config.")
                    .font(.system(size: 12.5)).foregroundStyle(theme.muted).padding(.vertical, 10)
            }
            ForEach(model.state.sshProfiles) { p in
                SettingsRow(title: p.displayName,
                            subtitle: p.command ?? "Needs a valid host; some options are not allowed",
                            showsDivider: p.id != model.state.sshProfiles.first?.id) {
                    HStack(spacing: 8) {
                        PillButton(title: "Connect", disabled: p.command == nil) { model.openSSH(p) }
                        PillButton(title: "Edit") { editing = p }
                        PillButton(title: "Delete") { model.state.sshProfiles.removeAll { $0.id == p.id } }
                    }
                }
            }
            SettingsRow(title: "Add hosts", subtitle: message) {
                HStack(spacing: 8) {
                    PillButton(title: "Add Profile") { editing = SSHProfile() }
                    PillButton(title: "Import from ~/.ssh/config") { message = model.importSSHConfig() }
                }
            }
            SettingsRow(title: "Reconnect after relaunch",
                        subtitle: "A tab opened from a profile connects to the same host again when you reopen the app.") {
                Toggle("", isOn: $model.state.sshReconnect).labelsHidden().toggleStyle(.switch)
            }
        }
        .sheet(item: $editing) { p in SSHProfileEditor(profile: p) }
    }
}

private struct PluginsSection: View {
    @Environment(AppModel.self) private var model
    @Environment(\.theme) private var theme

    private func binding(_ plugin: String, _ key: String) -> Binding<String> {
        Binding(get: { model.state.pluginSettings[plugin]?[key] ?? "" },
                set: { model.state.pluginSettings[plugin, default: [:]][key] = $0 })
    }

    var body: some View {
        SettingsSection(title: "Plugins", subtitle: "Extra commands in ⌘K ▸ Plugins. A plugin runs scripts on your Mac, so each one is off until you turn it on") {
            ForEach(model.plugins) { p in
                SettingsRow(title: p.name, subtitle: p.bundled ? p.description : "\(p.description) Added by you.",
                            showsDivider: p.id != model.plugins.first?.id) {
                    Toggle("", isOn: Binding(get: { model.state.enabledPlugins.contains(p.id) },
                                             set: { model.setPlugin(p.id, enabled: $0) }))
                        .labelsHidden().toggleStyle(.switch).accessibilityLabel(p.name)
                }
                if model.state.enabledPlugins.contains(p.id) {
                    ForEach(p.settings) { s in
                        if s.type == "bool" {
                            Toggle(s.label, isOn: Binding(get: { binding(p.id, s.key).wrappedValue == "true" },
                                                          set: { binding(p.id, s.key).wrappedValue = $0 ? "true" : "false" }))
                                .toggleStyle(.checkbox).padding(.vertical, 4)
                        } else {
                            TextField(s.label, text: binding(p.id, s.key)).textFieldStyle(.roundedBorder).padding(.vertical, 4)
                        }
                    }
                }
            }
            SettingsRow(title: "Your own plugins", subtitle: "Put a plugin folder here, then reload.") {
                HStack(spacing: 8) {
                    PillButton(title: "Open Folder") { NSWorkspace.shared.open(model.userPluginsFolder) }
                    PillButton(title: "Reload") { model.reloadPlugins() }
                }
            }
        }
    }
}

private struct SSHProfileEditor: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State var profile: SSHProfile

    private var isNew: Bool { !model.state.sshProfiles.contains { $0.id == profile.id } }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(isNew ? "Add SSH profile" : "Edit SSH profile").font(.headline)
            TextField("Name (optional)", text: $profile.name)
            TextField("Host", text: $profile.host)
            HStack {
                TextField("User (optional)", text: $profile.user)
                TextField("Port", value: $profile.port, format: .number.grouping(.never)).frame(width: 90)
            }
            TextField("Key file (optional), e.g. ~/.ssh/id_ed25519", text: $profile.identityFile)
            TextField("Extra options (optional), e.g. -J jumphost", text: $profile.extraArgs)
            if !profile.host.isEmpty, profile.command == nil {
                Text("Use plain characters only (no quotes, $, ;, & or |). Options that run commands, such as ProxyCommand, belong in ~/.ssh/config.")
                    .font(.caption).foregroundStyle(.red).fixedSize(horizontal: false, vertical: true)
            }
            HStack {
                Spacer()
                Button("Cancel") { dismiss() }
                Button("Save") {
                    if let i = model.state.sshProfiles.firstIndex(where: { $0.id == profile.id }) {
                        model.state.sshProfiles[i] = profile
                    } else {
                        model.state.sshProfiles.append(profile)
                    }
                    dismiss()
                }
                .keyboardShortcut(.defaultAction)
                .disabled(profile.command == nil)
            }
        }
        .padding(20).frame(width: 520)
    }
}

private struct SavedCommandEditor: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State var saved: SavedCommand

    private var trimmed: String { saved.command.trimmingCharacters(in: .whitespacesAndNewlines) }
    /// Another saved entry already has this command.
    private var duplicate: Bool { model.state.savedCommands.contains { $0.id != saved.id && $0.command == trimmed } }
    private var isNew: Bool { !model.state.savedCommands.contains { $0.id == saved.id } }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(isNew ? "Add saved command" : "Edit saved command").font(.headline)
            TextField("Name (optional)", text: $saved.name)
            TextField("Command", text: $saved.command, axis: .vertical)
                .font(.system(.body, design: .monospaced)).lineLimit(1...6)
            if duplicate {
                Text("This command is already saved.").font(.caption).foregroundStyle(.red)
            }
            HStack {
                Spacer()
                Button("Cancel") { dismiss() }
                Button("Save") {
                    var s = saved
                    s.command = trimmed
                    s.name = s.name.trimmingCharacters(in: .whitespacesAndNewlines)
                    if let i = model.state.savedCommands.firstIndex(where: { $0.id == s.id }) {
                        model.state.savedCommands[i] = s
                    } else {
                        model.state.savedCommands.append(s)
                    }
                    dismiss()
                }
                .keyboardShortcut(.defaultAction)
                .disabled(trimmed.isEmpty || duplicate)
            }
        }
        .padding(20).frame(width: 520)
    }
}

private struct UpdatesSection: View {
    @EnvironmentObject private var updater: UpdaterService
    @Environment(\.theme) private var theme

    private var version: String {
        let v = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "dev"
        let b = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? ""
        return b.isEmpty || b == v ? v : "\(v) (\(b))"
    }

    var body: some View {
        SettingsSection(title: "Updates", subtitle: "Better Terminal can keep itself up to date") {
            SettingsRow(title: "Version", subtitle: version, showsDivider: false) {
                PillButton(title: "Check for Updates", prominent: true,
                           disabled: !updater.isAvailable || !updater.canCheckForUpdates) { updater.checkForUpdates() }
            }
            if !updater.isAvailable {
                Text("Updates are available in the packaged release. This build was run from Xcode.")
                    .font(.system(size: 11.5)).foregroundStyle(theme.muted).padding(.bottom, 6)
            }
            SettingsRow(title: "Check automatically", subtitle: "Look for a new version about once a day") {
                Toggle("", isOn: $updater.automaticallyChecks).labelsHidden().toggleStyle(.switch)
                    .disabled(!updater.isAvailable)
            }
            SettingsRow(title: "Install automatically", subtitle: "Download and install updates in the background") {
                Toggle("", isOn: $updater.automaticallyDownloads).labelsHidden().toggleStyle(.switch)
                    .disabled(!updater.isAvailable || !updater.automaticallyChecks)
            }
            SettingsRow(title: "Update channel",
                        subtitle: updater.channel == .beta
                            ? "Beta gets new features first and may be less stable. Switching back keeps the installed beta until the next stable release."
                            : "Stable gets tested releases only") {
                ChoiceChips(values: UpdateChannel.allCases, selection: $updater.channel) { $0.title }
                    .disabled(!updater.isAvailable)
            }
        }
    }
}

private struct DataSection: View {
    @Environment(AppModel.self) private var model
    @Environment(\.theme) private var theme
    @State private var exporting = false
    @State private var importing: PendingImport?
    @State private var message: TransferMessage?

    private func chooseImport() {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = false
        panel.canChooseDirectories = true
        panel.allowedContentTypes = [.zip, .folder]
        panel.message = "Choose a Better Terminal export (.zip)"
        guard panel.runModal() == .OK, let url = panel.url else { return }
        do { importing = PendingImport(bundle: try model.readExport(url), fileName: url.lastPathComponent) }
        catch { message = TransferMessage(title: "Couldn’t import", text: error.localizedDescription) }
    }

    var body: some View {
        SettingsSection(title: "Data", subtitle: "Workspaces and command history stay on this Mac") {
            SettingsRow(title: "Stored at", subtitle: model.store.directory.path.replacingOccurrences(of: NSHomeDirectory(), with: "~"),
                        showsDivider: false) {
                PillButton(title: "Reveal in Finder") { NSWorkspace.shared.open(model.store.directory) }
            }
            SettingsRow(title: "Settings file",
                        subtitle: model.settingsFileErrors.isEmpty
                            ? "settings.json holds the settings you can change here. Edit it in any editor and the app applies it when you save."
                            : "Fix these, then save: \(model.settingsFileErrors.joined(separator: " ")) Until then the app does not write to the file.") {
                PillButton(title: "Show in Finder") {
                    model.settingsFile.write(model.state)
                    NSWorkspace.shared.activateFileViewerSelecting([model.settingsFile.url])
                }
            }
            SettingsRow(title: "Export",
                        subtitle: "Save settings, themes, templates, commands, shortcuts, SSH profiles and workspaces to a zip file, to back them up or move to another Mac. Command history and terminal text are not included.") {
                PillButton(title: "Export…") { exporting = true }
            }
            SettingsRow(title: "Import", subtitle: "Restore from an export. You choose what to bring in and whether it replaces or adds to what you have.") {
                PillButton(title: "Import…") { chooseImport() }
            }
            SettingsRow(title: "Saved terminal text", subtitle: "Delete the text saved for resuming. History is kept.") {
                PillButton(title: "Clear") { model.clearSavedTerminalText() }
            }
        }
        .sheet(isPresented: $exporting) {
            ExportSheet { message = $0 }
        }
        .sheet(item: $importing) { pending in
            ImportSheet(pending: pending) { message = $0 }
        }
        .alert(item: $message) { m in
            Alert(title: Text(m.title), message: Text(m.text))
        }
    }
}

private struct TransferMessage: Identifiable {
    let id = UUID()
    let title: String
    let text: String
}

private struct PendingImport: Identifiable {
    let id = UUID()
    let bundle: ExportBundle
    let fileName: String
}

/// A checkbox row for one export category.
private struct CategoryToggle: View {
    @Environment(\.theme) private var theme
    let category: ExportCategory
    var note: String?
    @Binding var selected: Set<ExportCategory>

    var body: some View {
        Toggle(isOn: Binding(get: { selected.contains(category) },
                             set: { if $0 { selected.insert(category) } else { selected.remove(category) } })) {
            VStack(alignment: .leading, spacing: 1) {
                Text(category.title).font(.system(size: 13, weight: .medium))
                Text(note ?? category.detail).font(.system(size: 11.5)).foregroundStyle(theme.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .toggleStyle(.checkbox)
    }
}

private struct ExportSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var selected = Set(ExportCategory.allCases)
    let onDone: (TransferMessage) -> Void

    private func count(_ c: ExportCategory) -> String? {
        let s = model.state
        func n(_ k: Int, _ one: String, _ many: String) -> String { "\(k) \(k == 1 ? one : many)" }
        switch c {
        case .settings: return nil
        case .themes: return n(s.customThemes.count, "theme", "themes")
        case .templates: return n(s.templates.count, "template", "templates")
        case .savedCommands: return n(s.savedCommands.count, "command", "commands")
        case .shortcuts: return n(s.shortcuts.count, "shortcut", "shortcuts")
        case .sshProfiles: return n(s.sshProfiles.count, "profile", "profiles")
        case .workspaces: return n(s.workspaces.count, "workspace", "workspaces") + ", " + n(s.workspaces.reduce(0) { $0 + $1.tabs.count }, "tab", "tabs")
        }
    }

    private func save() {
        let panel = NSSavePanel()
        panel.allowedContentTypes = [.zip]
        let day = Date().formatted(.iso8601.year().month().day())
        panel.nameFieldStringValue = "Better Terminal Export \(day).zip"
        panel.message = "Save your Better Terminal data"
        guard panel.runModal() == .OK, let url = panel.url else { return }
        do {
            try model.exportData(selected, to: url)
            dismiss()
            NSWorkspace.shared.activateFileViewerSelecting([url])
        } catch {
            dismiss()
            onDone(TransferMessage(title: "Couldn’t export", text: error.localizedDescription))
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Export data").font(.headline)
            VStack(alignment: .leading, spacing: 10) {
                ForEach(ExportCategory.allCases) { c in
                    CategoryToggle(category: c, note: count(c).map { "\(c.detail). \($0)" }, selected: $selected)
                }
            }
            Text("Command history and saved terminal text are never exported. Startup commands in templates are included, so check them before sharing the file.")
                .font(.caption).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            HStack {
                Spacer()
                Button("Cancel") { dismiss() }
                Button("Export…") { save() }
                    .keyboardShortcut(.defaultAction)
                    .disabled(selected.isEmpty)
            }
        }
        .padding(20).frame(width: 480)
    }
}

private struct ImportSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let pending: PendingImport
    let onDone: (TransferMessage) -> Void
    @State private var selected: Set<ExportCategory> = []
    @State private var mode: ImportMode = .merge
    @State private var confirmReplace = false

    private var bundle: ExportBundle { pending.bundle }

    private func note(_ c: ExportCategory) -> String {
        func n(_ k: Int, _ one: String, _ many: String) -> String { "\(k) \(k == 1 ? one : many)" }
        switch c {
        case .settings: return mode == .replace ? "Replaces your current settings" : "Overwrites your current settings"
        case .themes: return n(bundle.themes?.count ?? 0, "theme", "themes")
        case .templates: return n(bundle.templates?.count ?? 0, "template", "templates")
        case .savedCommands: return n(bundle.savedCommands?.count ?? 0, "command", "commands")
        case .shortcuts: return n(bundle.shortcuts?.count ?? 0, "shortcut", "shortcuts")
        case .sshProfiles: return n(bundle.sshProfiles?.count ?? 0, "profile", "profiles")
        case .workspaces:
            let ws = bundle.workspaces?.workspaces ?? []
            return n(ws.count, "workspace", "workspaces") + ", " + n(ws.reduce(0) { $0 + $1.tabs.count }, "tab", "tabs")
                + (mode == .replace ? ". Closes all your current tabs" : ". Added next to yours")
        }
    }

    private var modeHint: String {
        mode == .replace
            ? "Replace: each selected kind is swapped for the file’s content."
            : "Merge: items from the file are added to yours; ones you already have are skipped."
    }

    private func run() {
        let summary = model.importData(bundle, categories: selected, mode: mode)
        dismiss()
        onDone(TransferMessage(title: "Import finished", text: summary))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Import data").font(.headline)
                Text("\(pending.fileName) · exported \(bundle.manifest.exportedAt.formatted(date: .abbreviated, time: .shortened)) from version \(bundle.manifest.appVersion)")
                    .font(.caption).foregroundStyle(.secondary)
            }
            ChoiceChips(values: ImportMode.allCases, selection: $mode) { $0.rawValue.capitalized }
            Text(modeHint).font(.caption).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            VStack(alignment: .leading, spacing: 10) {
                ForEach(bundle.available) { c in
                    CategoryToggle(category: c, note: note(c), selected: $selected)
                }
            }
            HStack {
                Spacer()
                Button("Cancel") { dismiss() }
                Button("Import") {
                    if mode == .replace && selected.contains(.workspaces) { confirmReplace = true } else { run() }
                }
                .keyboardShortcut(.defaultAction)
                .disabled(selected.isEmpty)
            }
        }
        .padding(20).frame(width: 480)
        .onAppear { selected = Set(bundle.available) }
        .confirmationDialog("Replace your workspaces?", isPresented: $confirmReplace) {
            Button("Replace Workspaces", role: .destructive) { run() }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Every open tab closes and its running programs stop. Their command history and saved text are deleted.")
        }
    }
}

private struct ShortcutsSection: View {
    @Environment(\.theme) private var theme
    @Environment(AppModel.self) private var model

    var body: some View {
        SettingsSection(title: "Shortcuts", subtitle: "Keyboard and mouse shortcuts") {
            SettingsRow(title: "Shortcuts window",
                        subtitle: "A quick, searchable popup with every shortcut. Also in the sidebar below Search, or press ⌘/.",
                        showsDivider: false) {
                PillButton(title: "Open") { model.shortcutsOpen = true }
            }
            VStack(alignment: .leading, spacing: 14) {
                ForEach(ShortcutCatalog.groups) { group in
                    groupView(group)
                }
            }
            .padding(.vertical, 6)
        }
    }

    private func groupView(_ group: ShortcutGroup) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(group.title.uppercased())
                .font(.system(size: 10.5, weight: .semibold))
                .foregroundStyle(theme.faint)
            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], alignment: .leading, spacing: 8) {
                ForEach(group.items) { item in
                    row(item)
                }
            }
        }
    }

    private func row(_ item: ShortcutItem) -> some View {
        HStack {
            Text(item.name).font(.system(size: 12.5))
            Spacer()
            Text(item.keys)
                .font(.system(size: 11.5, design: .rounded))
                .foregroundStyle(theme.muted)
                .padding(.horizontal, 7)
                .padding(.vertical, 2)
                .background(theme.track, in: RoundedRectangle(cornerRadius: 5, style: .continuous))
        }
    }
}

private struct AboutSection: View {
    @Environment(\.theme) private var theme
    @Environment(AppModel.self) private var model

    var body: some View {
        SettingsSection(title: "About", subtitle: "Open source") {
            HStack(spacing: 12) {
                if let icon = NSApp.applicationIconImage {
                    Image(nsImage: icon).resizable().frame(width: 44, height: 44)
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text("Better Terminal").font(.system(size: 13, weight: .semibold))
                    Link("github.com/mohitkap12-a11y/Better-Terminal",
                         destination: URL(string: "https://github.com/mohitkap12-a11y/Better-Terminal")!)
                        .font(.system(size: 12)).foregroundStyle(theme.accent)
                }
            }
            .padding(.vertical, 6)
            SettingsRow(title: "Diagnostics", subtitle: "A small log file (never your commands or terminal text) that helps when reporting a bug.") {
                PillButton(title: "Open Logs Folder") { Diagnostics.revealLogs() }
            }
        }
    }
}

/// Where to send people who want to support Better Terminal. Keep in sync with `site/support.html`.
enum SupportLinks {
    static let github = URL(string: "https://github.com/mohitkap12-a11y/Better-Terminal")!
    static let sponsorGithub = URL(string: "https://github.com/sponsors/mohitkap12-a11y")!
    static let sponsorPaypal = URL(string: "https://paypal.me/mkapoor91")!
    static let issues = URL(string: "https://github.com/mohitkap12-a11y/Better-Terminal/issues/new")!
    static let website = URL(string: "https://mohitkap12-a11y.github.io/Better-Terminal/support.html")!
}

/// A gentle, optional ask: Better Terminal is free and open source, and nothing is gated behind it.
private struct SupportSection: View {
    @Environment(\.theme) private var theme

    var body: some View {
        SettingsSection(title: "Support", subtitle: "Optional. Better Terminal is free and open source") {
            Text("If it saves you time, you can help keep it maintained and growing. Nothing in the app depends on it.")
                .font(.system(size: 12.5)).foregroundStyle(theme.muted)
                .fixedSize(horizontal: false, vertical: true).padding(.vertical, 10)
            SupportLinkRow(symbol: "heart.fill", title: "Sponsor on GitHub",
                           detail: "Recurring or one-time support through GitHub Sponsors.", url: SupportLinks.sponsorGithub)
            SupportLinkRow(symbol: "creditcard", title: "Donate with PayPal",
                           detail: "A one-time contribution of any amount.", url: SupportLinks.sponsorPaypal)
            SupportLinkRow(symbol: "star", title: "Star on GitHub",
                           detail: "A star helps other people find the app.", url: SupportLinks.github)
            SupportLinkRow(symbol: "exclamationmark.bubble", title: "Report an issue",
                           detail: "Found a bug or want a feature? Open an issue.", url: SupportLinks.issues)
        }
    }
}

private struct SupportLinkRow: View {
    @Environment(\.theme) private var theme
    let symbol: String
    let title: String
    let detail: String
    let url: URL
    @State private var hovering = false

    var body: some View {
        Link(destination: url) {
            HStack(spacing: 12) {
                Image(systemName: symbol).font(.system(size: 15)).foregroundStyle(theme.accent).frame(width: 24)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.system(size: 13, weight: .semibold)).foregroundStyle(Color.primary)
                    Text(detail).font(.system(size: 11.5)).foregroundStyle(theme.muted)
                }
                Spacer()
                Image(systemName: "arrow.up.right").font(.system(size: 11)).foregroundStyle(theme.faint)
            }
            .padding(.horizontal, 12).padding(.vertical, 9)
            .background(hovering ? theme.hover : theme.card, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).strokeBorder(theme.border))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .onHover { hovering = $0 }
        .padding(.bottom, 6)
        .accessibilityLabel("\(title). \(detail)")
    }
}
