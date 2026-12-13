import Foundation

/// A saved SSH host. Passwords and keys stay with the user's ssh setup; only the host details are kept.
public struct SSHProfile: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var name: String
    public var host: String
    public var user: String
    public var port: Int?
    public var identityFile: String
    public var extraArgs: String

    public init(id: UUID = UUID(), name: String = "", host: String = "", user: String = "", port: Int? = nil,
                identityFile: String = "", extraArgs: String = "") {
        self.id = id; self.name = name; self.host = host; self.user = user; self.port = port
        self.identityFile = identityFile; self.extraArgs = extraArgs
    }

    /// Tolerant: entries typed by hand in settings.json may leave fields out or write the port as text.
    public init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        id = (try? c.decode(UUID.self, forKey: .id)) ?? UUID()
        host = try c.decode(String.self, forKey: .host)
        name = try c.decodeIfPresent(String.self, forKey: .name) ?? ""
        user = try c.decodeIfPresent(String.self, forKey: .user) ?? ""
        port = (try? c.decode(Int.self, forKey: .port)) ?? (try? c.decode(String.self, forKey: .port)).flatMap { Int($0) }
        identityFile = try c.decodeIfPresent(String.self, forKey: .identityFile) ?? ""
        extraArgs = try c.decodeIfPresent(String.self, forKey: .extraArgs) ?? ""
    }

    private static func trim(_ s: String) -> String { s.trimmingCharacters(in: .whitespacesAndNewlines) }

    private static func matches(_ s: String, _ pattern: String) -> Bool {
        s.range(of: "^(?:\(pattern))$", options: .regularExpression) != nil
    }

    public var displayName: String {
        let n = Self.trim(name)
        if !n.isEmpty { return n }
        return Self.trim(user).isEmpty ? Self.trim(host) : "\(Self.trim(user))@\(Self.trim(host))"
    }

    /// The line typed in a new tab, or nil when the profile cannot be turned into a safe command.
    /// A profile may come from a shared settings file and its text goes into a shell, so only characters that
    /// no shell treats specially are allowed, and no options that run local commands.
    public var command: String? {
        let host = Self.trim(host), user = Self.trim(user), key = Self.trim(identityFile)
        let extra = Self.trim(extraArgs.replacingOccurrences(of: "\r", with: " ").replacingOccurrences(of: "\n", with: " "))
        guard Self.matches(host, #"[A-Za-z0-9._:%\-\[\]]+"#), !host.hasPrefix("-") else { return nil }
        if !user.isEmpty, !Self.matches(user, #"[A-Za-z0-9._\-]+"#) || user.hasPrefix("-") { return nil }
        if !key.isEmpty, !Self.matches(key, #"[A-Za-z0-9_@+=:,./~\\ \-]+"#) { return nil }
        if !extra.isEmpty {
            guard Self.matches(extra, #"[A-Za-z0-9_@+=:,./~ \-]+"#),
                  extra.range(of: "proxycommand|localcommand|permitlocalcommand|knownhostscommand",
                              options: [.regularExpression, .caseInsensitive]) == nil else { return nil }
        }
        var parts = ["ssh"]
        if let port, (1...65535).contains(port) { parts += ["-p", String(port)] }
        if !key.isEmpty {
            parts += ["-i", Self.matches(key, #"[A-Za-z0-9_@%+=:,./~\-]+"#) ? key : "'\(key)'"]
        }
        if !extra.isEmpty { parts.append(extra) }
        parts.append(user.isEmpty ? host : "\(user)@\(host)")
        return parts.joined(separator: " ")
    }
}

public enum SSHConfig {
    /// The concrete `Host` names of an ssh_config file (wildcards and `Match` blocks skipped).
    /// Only the name is needed: ssh reads the rest of that host's settings itself.
    public static func hosts(in text: String) -> [String] {
        var out: [String] = []
        for raw in text.split(whereSeparator: \.isNewline) {
            let line = raw.prefix { $0 != "#" }.trimmingCharacters(in: .whitespaces)
            let words = line.split { $0 == " " || $0 == "\t" || $0 == "=" || $0 == "\"" }.map(String.init)
            guard words.first?.lowercased() == "host" else { continue }
            for name in words.dropFirst() where !name.contains(where: { "*?!".contains($0) }) && !out.contains(name) {
                out.append(name)
            }
        }
        return out
    }
}

extension AppState {
    /// Adds a profile for every config host that does not have one yet. Returns how many were added.
    @discardableResult
    public mutating func importSSHHosts(_ names: [String]) -> Int {
        var added = 0
        for n in names where !sshProfiles.contains(where: { $0.host == n }) {
            let p = SSHProfile(name: n, host: n)
            guard p.command != nil else { continue }
            sshProfiles.append(p)
            added += 1
        }
        return added
    }
}
