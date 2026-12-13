package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
)

const exeName = "tilewall-helper"

func autostartFile() string {
	d, _ := os.UserConfigDir()
	return filepath.Join(d, "autostart", "tilewall-helper.desktop")
}

// an XDG autostart entry: GNOME, Cinnamon, MATE, KDE, XFCE all read it
func addAutostart(path string) error {
	os.MkdirAll(filepath.Dir(autostartFile()), 0o755)
	return os.WriteFile(autostartFile(), []byte(fmt.Sprintf(`[Desktop Entry]
Type=Application
Name=Tilewall helper
Comment=Private mode for the Tilewall wallpaper (127.0.0.1:47811)
Exec="%s" --serve
X-GNOME-Autostart-enabled=true
NoDisplay=true
`, path)), 0o644)
}

func removeAutostart() error {
	if err := os.Remove(autostartFile()); err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}

func openBrowser(u string) { exec.Command("xdg-open", u).Start() }

// startDetached runs the installed copy in its own session, so it outlives this process and the terminal
func startDetached(path string) error {
	c := exec.Command(path, "--serve")
	c.SysProcAttr = &syscall.SysProcAttr{Setsid: true}
	return c.Start()
}
