cask "better-terminal" do
  version "0.6.0"
  sha256 "cd1562c50e34c9259a8d98a41b3158c8de56ebbe02c7e28522e3a1255c8707b5"

  url "https://github.com/mohitkap12-a11y/Better-Terminal/releases/download/v#{version}/BetterTerminal-#{version}.dmg"
  name "Better Terminal"
  desc "Modern native terminal with workspaces, pane layouts and per-tab history"
  homepage "https://github.com/mohitkap12-a11y/Better-Terminal"

  auto_updates true
  depends_on macos: ">= :sonoma"

  app "Better Terminal.app"

  zap trash: [
    "~/Library/Application Support/BetterTerminal",
    "~/Library/Preferences/com.better.terminal.plist",
  ]
end
