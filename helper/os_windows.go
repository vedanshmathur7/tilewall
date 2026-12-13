package main

import (
	"os/exec"
	"syscall"
)

const exeName = "tilewall-helper.exe"
const runKey = `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`

func hidden(name string, args ...string) *exec.Cmd {
	c := exec.Command(name, args...)
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000} // CREATE_NO_WINDOW
	return c
}

// the per-user Run key: starts at login, no admin rights
func addAutostart(path string) error {
	return hidden("reg", "add", runKey, "/v", "TilewallHelper", "/t", "REG_SZ", "/d", `"`+path+`" --serve`, "/f").Run()
}

func removeAutostart() error {
	hidden("reg", "delete", runKey, "/v", "TilewallHelper", "/f").Run()
	return nil
}

func openBrowser(u string) { hidden("rundll32", "url.dll,FileProtocolHandler", u).Start() }

func startDetached(path string) error {
	c := exec.Command(path, "--serve")
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000 | 0x00000008 | 0x00000200} // no window, detached, new group
	return c.Start()
}
