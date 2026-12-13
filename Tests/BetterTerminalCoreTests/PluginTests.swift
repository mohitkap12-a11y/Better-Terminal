import XCTest
@testable import BetterTerminalCore

final class PluginTests: XCTestCase {
    private let bundled = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
        .appendingPathComponent("../../plugins").standardizedFileURL

    private func tempFolder() throws -> URL {
        let d = FileManager.default.temporaryDirectory.appendingPathComponent("bt-plugins-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        addTeardownBlock { try? FileManager.default.removeItem(at: d) }
        return d
    }

    func testBundledPluginsLoad() throws {
        let all = Plugins.discover(bundled: bundled, user: try tempFolder())
        XCTAssertEqual(all.map(\.id), ["project-commands", "git-actions", "docker", "ports", "notify"])
        XCTAssertNotNil(all.first { $0.id == "notify" }?.finishedScript)
    }

    func testUserPluginCannotReplaceABundledOneOrEscapeItsFolder() throws {
        let user = try tempFolder()
        for (id, script) in [("docker", "x.sh"), ("evil", "../x.sh"), ("mine", "x.sh")] {
            let f = user.appendingPathComponent(id)
            try FileManager.default.createDirectory(at: f, withIntermediateDirectories: true)
            try #"{"id":"\#(id)","name":"N","list":{"unix":"\#(script)"}}"#.write(to: f.appendingPathComponent("plugin.json"), atomically: true, encoding: .utf8)
            try "".write(to: f.appendingPathComponent("x.sh"), atomically: true, encoding: .utf8)
        }
        let all = Plugins.discover(bundled: bundled, user: user)
        XCTAssertEqual(all.first { $0.id == "docker" }?.bundled, true)
        XCTAssertNil(all.first { $0.id == "evil" })
        XCTAssertEqual(all.first { $0.id == "mine" }?.bundled, false)
    }

    func testParseDropsUnsafeCommands() {
        let out = "a\td\tls\nb\td\tls\u{1B}[0m\nc\td\tx\ry\nbad line\nd\td\t \ne\t\tmake\r\n"
        XCTAssertEqual(Plugins.parse(out).map(\.command), ["ls", "make"])
    }

    func testProjectCommandsIgnoresHostileNames() throws {
        let dir = try tempFolder()
        try #"{"scripts":{"dev":"x","a;rm -rf ~":"y","$(boom)":"z"}}"#.write(to: dir.appendingPathComponent("package.json"), atomically: true, encoding: .utf8)
        let out = Plugins.run(bundled.appendingPathComponent("project-commands/list.sh"), folder: dir.path)
        XCTAssertEqual(Plugins.parse(out).map(\.command), ["npm run dev"])
    }

    func testRunStopsASlowScript() throws {
        let f = try tempFolder().appendingPathComponent("slow.sh")
        try "echo start\nsleep 20\n".write(to: f, atomically: true, encoding: .utf8)
        let t = Date()
        XCTAssertEqual(Plugins.run(f, folder: "/", timeout: 1), "start\n")
        XCTAssertLessThan(Date().timeIntervalSince(t), 10)
    }

    func testCommandEnvironmentEscapesJSON() {
        let e = Plugins.environment(for: HistoryEntry(command: "echo \"a\\b\"", cwd: "/tmp", exitCode: 2, duration: 41.9))
        XCTAssertEqual(e["BT_COMMAND_JSON"], #""echo \"a\\b\"""#)
        XCTAssertEqual(e["BT_DURATION"], "41")
        XCTAssertEqual(e["BT_EXIT_CODE"], "2")
    }
}
