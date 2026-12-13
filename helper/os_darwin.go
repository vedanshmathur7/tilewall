package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
)

const exeName = "tilewall-helper"
const label = "app.tilewall.helper"

func plistPath() string {
	h, _ := os.UserHomeDir()
	return filepath.Join(h, "Library", "LaunchAgents", label+".plist")
}

// a per-user LaunchAgent: starts at login, no admin rights
func addAutostart(path string) error {
	os.MkdirAll(filepath.Dir(plistPath()), 0o755)
	return os.WriteFile(plistPath(), []byte(fmt.Sprintf(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>%s</string>
  <key>ProgramArguments</key><array><string>%s</string><string>--serve</string></array>
  <key>RunAtLoad</key><true/>
  <key>ProcessType</key><string>Background</string>
</dict>
</plist>
`, label, path)), 0o644)
}

func removeAutostart() error {
	exec.Command("launchctl", "unload", plistPath()).Run()
	if err := os.Remove(plistPath()); err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}

func openBrowser(u string) { exec.Command("open", u).Start() }

// startDetached runs the installed copy in its own session, so it outlives this process and the terminal
func startDetached(path string) error {
	c := exec.Command(path, "--serve")
	c.SysProcAttr = &syscall.SysProcAttr{Setsid: true}
	return c.Start()
}
