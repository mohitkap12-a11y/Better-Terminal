import XCTest
@testable import BetterTerminalCore

final class SSHSettingsTests: XCTestCase {
    private let hotkeys: Set<String> = ["ctrlGrave", "f12"]

    func testSSHCommand() {
        XCTAssertEqual(SSHProfile(host: "example.com").command, "ssh example.com")
        XCTAssertEqual(SSHProfile(host: "h", user: "me", port: 2222, identityFile: "~/.ssh/id ed").command,
                       "ssh -p 2222 -i '~/.ssh/id ed' me@h")
        XCTAssertEqual(SSHProfile(host: "h", extraArgs: "-J jump\n").command, "ssh -J jump h")
        for host in ["a;rm -rf /", "-oProxyCommand=x", "a b", "$(x)", ""] {
            XCTAssertNil(SSHProfile(host: host).command, host)
        }
        for extra in ["-J a;calc", "-o ProxyCommand=calc", "-oLocalCommand=x", "$(x)", "`x`", "a && b"] {
            XCTAssertNil(SSHProfile(host: "h", extraArgs: extra).command, extra)
        }
        for key in ["a'b", "$(x)", "a;b"] { XCTAssertNil(SSHProfile(host: "h", identityFile: key).command, key) }
        XCTAssertNil(SSHProfile(host: "h", user: "a;b").command)
    }

    func testSSHConfigHosts() {
        let text = "# c\nHost web db\n  HostName 10.0.0.1\nHost *\nHost git.example !bad *.x # tail\nMatch host foo\n"
        XCTAssertEqual(SSHConfig.hosts(in: text), ["web", "db", "git.example"])
        var s = AppState.fresh()
        XCTAssertEqual(s.importSSHHosts(["web", "db"]), 2)
        XCTAssertEqual(s.importSSHHosts(["web", "new"]), 1)
    }

    func testStateKeepsSSH() throws {
        var s = AppState.fresh()
        s.sshProfiles = [SSHProfile(host: "h", port: 22)]
        s.workspaces[0].tabs[0].sshProfileID = s.sshProfiles[0].id
        let back = try JSONDecoder().decode(AppState.self, from: JSONEncoder().encode(s))
        XCTAssertEqual(back.sshProfiles, s.sshProfiles)
        XCTAssertEqual(back.workspaces[0].tabs[0].sshProfileID, s.sshProfiles[0].id)
    }

    func testSettingsRoundTripAndUnknownKeys() {
        var s = AppState.fresh()
        s.sshProfiles = [SSHProfile(host: "h")]
        s.saveCommand("ls")
        _ = s.addShortcut(name: "g", command: "git")
        let text = SettingsFile.serialize(s, preserving: #"{"fontLigatures": true}"#)
        XCTAssertTrue(text.contains("fontLigatures"))
        let r = SettingsFile.apply(text, to: s, hotkeys: hotkeys)
        XCTAssertEqual(r.errors, [])
        XCTAssertEqual(SettingsFile.serialize(r.state, preserving: text), text)
    }

    func testSettingsBadValuesAreSkipped() {
        let s = AppState.fresh()
        let r = SettingsFile.apply(#"{"terminalFontSize": 99, "themeID": "nord", "rightClickCopies": 1}"#, to: s, hotkeys: hotkeys)
        XCTAssertEqual(r.errors.count, 2)
        XCTAssertEqual(r.state.terminalFontSize, s.terminalFontSize)
        XCTAssertEqual(r.state.themeID, "nord")
        XCTAssertFalse(SettingsFile.apply("{oops", to: s, hotkeys: hotkeys).errors.isEmpty)
        XCTAssertFalse(SettingsFile.apply(#"{"shortcuts":[{"name":"a b","command":"x"}]}"#, to: s, hotkeys: hotkeys).errors.isEmpty)
    }

    func testHandWrittenEntriesKeepTheirIdentity() {
        let text = #"{"sshProfiles":[{"host":"h","port":"2200"}],"savedCommands":[{"command":"ls"}],"shortcuts":[{"name":"g","command":"git"}]}"#
        let first = SettingsFile.apply(text, to: AppState.fresh(), hotkeys: hotkeys)
        XCTAssertEqual(first.errors, [])
        XCTAssertEqual(first.state.sshProfiles.first?.port, 2200)
        let second = SettingsFile.apply(text, to: first.state, hotkeys: hotkeys).state
        XCTAssertEqual(second.sshProfiles, first.state.sshProfiles)
        XCTAssertEqual(second.savedCommands, first.state.savedCommands)
        XCTAssertEqual(second.shortcuts, first.state.shortcuts)
    }
}
