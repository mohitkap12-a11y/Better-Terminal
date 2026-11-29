import SwiftUI
import AppKit
import BetterTerminalCore

extension Color {
    /// Fixed sRGB colour from "#RRGGBB" / "#RGB".
    init(hex: String) {
        var s = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        if s.count == 3 { s = s.map { "\($0)\($0)" }.joined() }
        var v: UInt64 = 0
        Scanner(string: s).scanHexInt64(&v)
        self.init(.sRGB,
                  red: Double((v >> 16) & 0xFF) / 255,
                  green: Double((v >> 8) & 0xFF) / 255,
                  blue: Double(v & 0xFF) / 255)
    }

    /// Colour that follows the appearance of the view it is drawn in.
    static func adaptive(light: String, dark: String) -> Color {
        Color(nsColor: NSColor(name: nil) { appearance in
            let isDark = appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
            return NSColor(Color(hex: isDark ? dark : light))
        })
    }
}

/// A colour theme: a few base colours per appearance; everything else (cards, borders, hover, selection,
/// muted text) is derived from them, so every theme stays consistent and light on the eyes.
struct Theme: Identifiable, Hashable {
    let id: String
    let name: String
    let ground: (light: String, dark: String)
    let sidebarBase: (light: String, dark: String)
    let termBg: (light: String, dark: String)
    let termFg: (light: String, dark: String)
    let accentBase: (light: String, dark: String)
    /// 16 ANSI colours per appearance; nil keeps SwiftTerm's defaults.
    var ansiLight: [String]? = nil
    var ansiDark: [String]? = nil

    func ansi(_ s: ColorScheme) -> [String]? { s == .dark ? ansiDark : ansiLight }

    /// Terminal background hex for `scheme` (used to detect changes).
    func background(_ s: ColorScheme) -> String { s == .dark ? termBg.dark : termBg.light }

    static func == (l: Theme, r: Theme) -> Bool { l.id == r.id }
    func hash(into h: inout Hasher) { h.combine(id) }

    // Base surfaces
    var groundColor: Color { .adaptive(light: ground.light, dark: ground.dark) }
    var sidebar: Color { .adaptive(light: sidebarBase.light, dark: sidebarBase.dark) }
    var accent: Color { .adaptive(light: accentBase.light, dark: accentBase.dark) }
    var onAccent: Color { .white }

    // Derived tokens (overlays of the primary text colour, so they work on any ground)
    var card: Color { Color.primary.opacity(0.045) }
    var cardRaised: Color { Color.primary.opacity(0.08) }
    var hover: Color { Color.primary.opacity(0.06) }
    var border: Color { Color.primary.opacity(0.10) }
    var hairline: Color { Color.primary.opacity(0.07) }
    var track: Color { Color.primary.opacity(0.08) }
    var selection: Color { accent.opacity(0.16) }
    var muted: Color { Color.primary.opacity(0.62) }
    var faint: Color { Color.primary.opacity(0.40) }

    // Terminal surface
    func terminalBackground(_ s: ColorScheme) -> Color { Color(hex: s == .dark ? termBg.dark : termBg.light) }
    func terminalForeground(_ s: ColorScheme) -> Color { Color(hex: s == .dark ? termFg.dark : termFg.light) }

    static let all: [Theme] = [
        Theme(id: "default", name: "Default",
              ground: ("#FBFBFC", "#161618"), sidebarBase: ("#F1F1F3", "#1D1D20"),
              termBg: ("#FFFFFF", "#131315"), termFg: ("#1D1D1F", "#E8E8EA"), accentBase: ("#0A84FF", "#4DA3FF")),
        Theme(id: "mist", name: "Mist",
              ground: ("#F5F7FA", "#1A1D21"), sidebarBase: ("#EBEFF4", "#20242A"),
              termBg: ("#FAFBFD", "#16191D"), termFg: ("#243040", "#D5DCE5"), accentBase: ("#3B7DD8", "#6AA6F0")),
        Theme(id: "sage", name: "Sage",
              ground: ("#F4F7F3", "#1B1F1C"), sidebarBase: ("#E9EFE8", "#212622"),
              termBg: ("#FAFCF9", "#171B18"), termFg: ("#26332A", "#D4DDD5"), accentBase: ("#3F9B6B", "#6CC495")),
        Theme(id: "rose", name: "Rose",
              ground: ("#FAF4F5", "#1F1B1C"), sidebarBase: ("#F3E8EA", "#262122"),
              termBg: ("#FDF9FA", "#1A1617"), termFg: ("#3A2A2E", "#E3D6D8"), accentBase: ("#D2577A", "#F08AA6")),
        Theme(id: "lavender", name: "Lavender",
              ground: ("#F6F4FB", "#1D1C23"), sidebarBase: ("#EDEAF6", "#24232C"),
              termBg: ("#FBFAFE", "#18171E"), termFg: ("#2E2A44", "#DAD7EA"), accentBase: ("#7A64D8", "#A793F5")),
        Theme(id: "sand", name: "Sand",
              ground: ("#F8F5EF", "#1F1D19"), sidebarBase: ("#EFEADF", "#26231E"),
              termBg: ("#FCFAF6", "#1B1915"), termFg: ("#3A342A", "#E2DDD2"), accentBase: ("#C98A2B", "#E5AE55")),
        // Well-known schemes (as shipped for iTerm2, Ghostty and kitty), each as a light + dark pair.
        .pair(id: "solarized", name: "Solarized",
              light: .init(bg: "#FDF6E3", fg: "#657B83", accent: "#268BD2", ansi: solarizedANSI),
              dark: .init(bg: "#002B36", fg: "#839496", accent: "#268BD2", ansi: solarizedANSI)),
        .pair(id: "gruvbox", name: "Gruvbox",
              light: .init(bg: "#FBF1C7", fg: "#3C3836", accent: "#076678", ansi: [
                "#FBF1C7", "#CC241D", "#98971A", "#D79921", "#458588", "#B16286", "#689D6A", "#7C6F64",
                "#928374", "#9D0006", "#79740E", "#B57614", "#076678", "#8F3F71", "#427B58", "#3C3836"]),
              dark: .init(bg: "#282828", fg: "#EBDBB2", accent: "#83A598", ansi: [
                "#282828", "#CC241D", "#98971A", "#D79921", "#458588", "#B16286", "#689D6A", "#A89984",
                "#928374", "#FB4934", "#B8BB26", "#FABD2F", "#83A598", "#D3869B", "#8EC07C", "#EBDBB2"])),
        .pair(id: "catppuccin", name: "Catppuccin",
              light: .init(bg: "#EFF1F5", fg: "#4C4F69", accent: "#8839EF", ansi: [   // Latte
                "#5C5F77", "#D20F39", "#40A02B", "#DF8E1D", "#1E66F5", "#EA76CB", "#179299", "#ACB0BE",
                "#6C6F85", "#D20F39", "#40A02B", "#DF8E1D", "#1E66F5", "#EA76CB", "#179299", "#BCC0CC"]),
              dark: .init(bg: "#1E1E2E", fg: "#CDD6F4", accent: "#CBA6F7", ansi: [    // Mocha
                "#45475A", "#F38BA8", "#A6E3A1", "#F9E2AF", "#89B4FA", "#F5C2E7", "#94E2D5", "#BAC2DE",
                "#585B70", "#F38BA8", "#A6E3A1", "#F9E2AF", "#89B4FA", "#F5C2E7", "#94E2D5", "#A6ADC8"])),
        .pair(id: "tokyonight", name: "Tokyo Night",
              light: .init(bg: "#E1E2E7", fg: "#3760BF", accent: "#2E7DE9", ansi: [   // Day
                "#E9E9ED", "#F52A65", "#587539", "#8C6C3E", "#2E7DE9", "#9854F1", "#007197", "#6172B0",
                "#A1A6C5", "#F52A65", "#587539", "#8C6C3E", "#2E7DE9", "#9854F1", "#007197", "#3760BF"]),
              dark: .init(bg: "#1A1B26", fg: "#C0CAF5", accent: "#7AA2F7", ansi: [    // Night
                "#15161E", "#F7768E", "#9ECE6A", "#E0AF68", "#7AA2F7", "#BB9AF7", "#7DCFFF", "#A9B1D6",
                "#414868", "#F7768E", "#9ECE6A", "#E0AF68", "#7AA2F7", "#BB9AF7", "#7DCFFF", "#C0CAF5"])),
        .pair(id: "rosepine", name: "Rosé Pine",
              light: .init(bg: "#FAF4ED", fg: "#575279", accent: "#907AA9", ansi: [   // Dawn
                "#F2E9E1", "#B4637A", "#286983", "#EA9D34", "#56949F", "#907AA9", "#D7827E", "#575279",
                "#9893A5", "#B4637A", "#286983", "#EA9D34", "#56949F", "#907AA9", "#D7827E", "#575279"]),
              dark: .init(bg: "#191724", fg: "#E0DEF4", accent: "#C4A7E7", ansi: [
                "#26233A", "#EB6F92", "#31748F", "#F6C177", "#9CCFD8", "#C4A7E7", "#EBBCBA", "#E0DEF4",
                "#6E6A86", "#EB6F92", "#31748F", "#F6C177", "#9CCFD8", "#C4A7E7", "#EBBCBA", "#E0DEF4"])),
        .pair(id: "one", name: "One",
              light: .init(bg: "#FAFAFA", fg: "#383A42", accent: "#4078F2", ansi: [   // One Light
                "#383A42", "#E45649", "#50A14F", "#C18401", "#4078F2", "#A626A4", "#0184BC", "#A0A1A7",
                "#696C77", "#E45649", "#50A14F", "#C18401", "#4078F2", "#A626A4", "#0184BC", "#FAFAFA"]),
              dark: .init(bg: "#282C34", fg: "#ABB2BF", accent: "#61AFEF", ansi: [    // One Dark
                "#282C34", "#E06C75", "#98C379", "#E5C07B", "#61AFEF", "#C678DD", "#56B6C2", "#ABB2BF",
                "#5C6370", "#E06C75", "#98C379", "#E5C07B", "#61AFEF", "#C678DD", "#56B6C2", "#FFFFFF"])),
        .pair(id: "github", name: "GitHub",
              light: .init(bg: "#FFFFFF", fg: "#1F2328", accent: "#0969DA", ansi: [
                "#24292F", "#CF222E", "#116329", "#4D2D00", "#0969DA", "#8250DF", "#1B7C83", "#6E7781",
                "#57606A", "#A40E26", "#1A7F37", "#633C01", "#218BFF", "#A475F9", "#3192AA", "#8C959F"]),
              dark: .init(bg: "#0D1117", fg: "#E6EDF3", accent: "#58A6FF", ansi: [
                "#484F58", "#FF7B72", "#3FB950", "#D29922", "#58A6FF", "#BC8CFF", "#39C5CF", "#B1BAC4",
                "#6E7681", "#FFA198", "#56D364", "#E3B341", "#79C0FF", "#D2A8FF", "#56D4DD", "#FFFFFF"])),
        .pair(id: "dracula", name: "Dracula",
              light: .init(bg: "#FFFBEB", fg: "#1F1F1F", accent: "#644AC9", ansi: [   // Alucard
                "#1F1F1F", "#CB3A2A", "#14710A", "#846E15", "#644AC9", "#A3144D", "#036A96", "#CFCFDE",
                "#6C664B", "#D74C3D", "#198D0C", "#9E841A", "#7862D0", "#BF185A", "#047FB4", "#FFFFFF"]),
              dark: .init(bg: "#282A36", fg: "#F8F8F2", accent: "#BD93F9", ansi: [
                "#21222C", "#FF5555", "#50FA7B", "#F1FA8C", "#BD93F9", "#FF79C6", "#8BE9FD", "#F8F8F2",
                "#6272A4", "#FF6E6E", "#69FF94", "#FFFFA5", "#D6ACFF", "#FF92DF", "#A4FFFF", "#FFFFFF"])),
        // Nord is a dark scheme; its light side keeps the default ANSI colours (Nord's are too pale on white).
        .pair(id: "nord", name: "Nord",
              light: .init(bg: "#ECEFF4", fg: "#2E3440", accent: "#5E81AC", ansi: nil),
              dark: .init(bg: "#2E3440", fg: "#D8DEE9", accent: "#88C0D0", ansi: [
                "#3B4252", "#BF616A", "#A3BE8C", "#EBCB8B", "#81A1C1", "#B48EAD", "#88C0D0", "#E5E9F0",
                "#4C566A", "#BF616A", "#A3BE8C", "#EBCB8B", "#81A1C1", "#B48EAD", "#8FBCBB", "#ECEFF4"])),
        Theme(id: "mono", name: "Black",
              ground: ("#F4F4F4", "#0E0E0E"), sidebarBase: ("#EAEAEA", "#151515"),
              termBg: ("#FFFFFF", "#0A0A0A"), termFg: ("#111111", "#E5E5E5"), accentBase: ("#6B6B70", "#9A9AA0"))
    ]

    private static let solarizedANSI = [
        "#073642", "#DC322F", "#859900", "#B58900", "#268BD2", "#D33682", "#2AA198", "#EEE8D5",
        "#002B36", "#CB4B16", "#586E75", "#657B83", "#839496", "#6C71C4", "#93A1A1", "#FDF6E3"]

    /// One appearance of a scheme.
    struct Side { let bg: String, fg: String, accent: String, ansi: [String]? }

    /// A light + dark theme; window and sidebar are derived from the terminal background, like imported themes.
    static func pair(id: String, name: String, light: Side, dark: Side) -> Theme {
        Theme(id: id, name: name,
              ground: (ThemeImport.shifted(light.bg, by: -0.015), ThemeImport.shifted(dark.bg, by: 0.015)),
              sidebarBase: (ThemeImport.shifted(light.bg, by: -0.04), ThemeImport.shifted(dark.bg, by: 0.04)),
              termBg: (light.bg, dark.bg), termFg: (light.fg, dark.fg), accentBase: (light.accent, dark.accent),
              ansiLight: light.ansi, ansiDark: dark.ansi)
    }

    /// Themes the user imported. Set by the app model whenever they change.
    static var custom: [Theme] = []

    /// Built in themes followed by imported ones.
    static var everything: [Theme] { all + custom }

    static func named(_ id: String) -> Theme {
        // Themes from earlier versions fall back to the default.
        everything.first { $0.id == id } ?? all[0]
    }
}

private struct ThemeKey: EnvironmentKey { static let defaultValue = Theme.all[0] }
extension EnvironmentValues {
    var theme: Theme {
        get { self[ThemeKey.self] }
        set { self[ThemeKey.self] = newValue }
    }
}

/// Spacing/radius tokens (4pt grid).
enum Metrics {
    static let s1: CGFloat = 4, s2: CGFloat = 8, s3: CGFloat = 12, s4: CGFloat = 16, s6: CGFloat = 24
    static let radiusControl: CGFloat = 8, radiusCard: CGFloat = 12
}

extension Theme {
    /// An imported scheme as a theme. It has one look for both appearances, so the app switches to
    /// light or dark to match (see `AppModel.useTheme`).
    init(custom c: CustomTheme) {
        let bg = c.background, fg = c.foreground
        let dark = c.isDark
        let side = ThemeImport.shifted(bg, by: dark ? 0.04 : -0.04)
        let ground = ThemeImport.shifted(bg, by: dark ? 0.015 : -0.015)
        self.init(id: "custom-" + c.id, name: c.name,
                  ground: (ground, ground), sidebarBase: (side, side),
                  termBg: (bg, bg), termFg: (fg, fg), accentBase: (c.accent, c.accent),
                  ansiLight: c.ansi.count == 16 ? c.ansi : nil, ansiDark: c.ansi.count == 16 ? c.ansi : nil)
    }
}
