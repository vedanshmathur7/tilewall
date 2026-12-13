// Tilewall helper: private mode. Runs the wallpaper and the setup page on this computer
// (http://127.0.0.1:47811) and fetches your calendar and Todoist tasks from here, so your
// calendar links and token never pass through tilewall's server. Standard library only.
//
//	tilewall-helper              install for this user (start at login), start, open the setup page
//	tilewall-helper --serve      just run the server (what the login item runs)
//	tilewall-helper --uninstall  remove the login item and stop
package main

import (
	"bytes"
	"embed"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
)

//go:embed all:web
var webFS embed.FS

const (
	Addr    = "127.0.0.1:47811"
	Origin  = "http://" + Addr
	Version = "1.0.0"
)

var calHosts = []*regexp.Regexp{
	regexp.MustCompile(`^calendar\.google\.com$`), regexp.MustCompile(`^outlook\.(office365|office|live)\.com$`),
	regexp.MustCompile(`^([a-z0-9-]+\.)*icloud\.com$`), regexp.MustCompile(`^calendar\.proton\.me$`),
	regexp.MustCompile(`^calendar\.zoho\.(com|in|eu)$`), regexp.MustCompile(`^([a-z0-9-]+\.)*fastmail\.com$`),
	regexp.MustCompile(`^export\.calendar\.yandex\.ru$`), regexp.MustCompile(`^calendar\.yahoo\.com$`),
}

func calAllowed(u *url.URL) bool {
	if u.Scheme != "https" {
		return false
	}
	for _, h := range calHosts {
		if h.MatchString(strings.ToLower(u.Hostname())) {
			return true
		}
	}
	return false
}
func todoistAllowed(u *url.URL) bool { return u.Scheme == "https" && u.Hostname() == "api.todoist.com" }

type httpError struct{ status int }

func (e httpError) Error() string { return fmt.Sprintf("upstream %d", e.status) }

var client = &http.Client{
	Timeout: 12 * time.Second,
	CheckRedirect: func(req *http.Request, via []*http.Request) error {
		return http.ErrUseLastResponse // redirects are followed by hand, each hop checked
	},
}

// fetch GETs a URL, following up to 4 redirects that stay on allowed hosts, reading at most max bytes.
func fetch(raw string, allow func(*url.URL) bool, header http.Header, max int64) ([]byte, error) {
	u, err := url.Parse(raw)
	if err != nil {
		return nil, errors.New("not a link")
	}
	for hop := 0; hop < 5; hop++ {
		if !allow(u) {
			return nil, errors.New("host not allowed")
		}
		req, _ := http.NewRequest("GET", u.String(), nil)
		for k, v := range header {
			req.Header[k] = v
		}
		req.Header.Set("User-Agent", "tilewall-helper/"+Version)
		res, err := client.Do(req)
		if err != nil {
			return nil, errors.New("unreachable")
		}
		if res.StatusCode >= 300 && res.StatusCode < 400 && res.Header.Get("Location") != "" {
			next, err := u.Parse(res.Header.Get("Location"))
			res.Body.Close()
			if err != nil {
				return nil, errors.New("bad redirect")
			}
			u = next
			continue
		}
		defer res.Body.Close()
		if res.StatusCode != 200 {
			return nil, httpError{res.StatusCode}
		}
		b, err := io.ReadAll(io.LimitReader(res.Body, max+1))
		if err != nil {
			return nil, errors.New("read failed")
		}
		if int64(len(b)) > max {
			return nil, errors.New("too large")
		}
		return b, nil
	}
	return nil, errors.New("too many redirects")
}

func send(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	if v != nil {
		json.NewEncoder(w).Encode(v)
	}
}

func readBody(r *http.Request, v any) error {
	b, err := io.ReadAll(io.LimitReader(r.Body, 20000))
	if err != nil {
		return err
	}
	return json.Unmarshal(b, v)
}

// POST {"urls": [...]} -> {"raw": ["BEGIN:VCALENDAR..."], "errors": [{index, error}]}
// The page expands recurring events itself (wall/ical-local.js).
func handleICS(w http.ResponseWriter, r *http.Request) {
	var body struct{ URLs []string }
	if readBody(r, &body) != nil {
		send(w, 400, map[string]string{"error": "bad body"})
		return
	}
	type ferr struct {
		Index int    `json:"index"`
		Error string `json:"error"`
	}
	raw, errs := []string{}, []ferr{}
	if len(body.URLs) > 4 {
		body.URLs = body.URLs[:4]
	}
	if len(body.URLs) == 0 {
		send(w, 400, map[string]string{"error": "no urls"})
		return
	}
	type result struct {
		i    int
		text string
		err  error
	}
	ch := make(chan result, len(body.URLs))
	for i, u := range body.URLs {
		go func(i int, u string) {
			u = strings.TrimSpace(u)
			if strings.HasPrefix(strings.ToLower(u), "webcal://") {
				u = "https://" + u[9:]
			}
			pu, err := url.Parse(u)
			if err != nil || !calAllowed(pu) {
				ch <- result{i, "", errors.New("only Google, Outlook, iCloud, Proton, Zoho, Fastmail, Yahoo calendar links")}
				return
			}
			b, err := fetch(u, calAllowed, nil, 8<<20)
			if err == nil && !bytes.Contains(b[:min(len(b), 2000)], []byte("BEGIN:VCALENDAR")) {
				err = errors.New("not an iCal file")
			}
			ch <- result{i, string(b), err}
		}(i, u)
	}
	res := make([]result, 0, len(body.URLs))
	for range body.URLs {
		res = append(res, <-ch)
	}
	sort.Slice(res, func(a, b int) bool { return res[a].i < res[b].i })
	for _, x := range res {
		if x.err != nil {
			msg := x.err.Error()
			var he httpError
			if errors.As(x.err, &he) && he.status == 404 {
				msg = "link not found (reset?)"
			}
			errs = append(errs, ferr{x.i, msg})
		} else {
			raw = append(raw, x.text)
		}
	}
	send(w, 200, map[string]any{"raw": raw, "errors": errs})
}

var tokenRe = regexp.MustCompile(`^[A-Za-z0-9_-]{20,100}$`)

// POST {"token", "today"} -> {"tasks": [{content, priority, due, overdue}]}, today + overdue, overdue first
func handleTodoist(w http.ResponseWriter, r *http.Request) {
	var body struct{ Token, Today string }
	if readBody(r, &body) != nil {
		send(w, 400, map[string]string{"error": "bad body"})
		return
	}
	token := strings.TrimSpace(body.Token)
	if !tokenRe.MatchString(token) {
		send(w, 400, map[string]string{"error": "token looks wrong"})
		return
	}
	today := body.Today
	if ok, _ := regexp.MatchString(`^\d{4}-\d{2}-\d{2}$`, today); !ok {
		today = time.Now().Format("2006-01-02")
	}
	h := http.Header{"Authorization": {"Bearer " + token}}
	q := url.QueryEscape("today | overdue")
	type task struct {
		Content     string `json:"content"`
		Priority    int    `json:"priority"`
		Checked     bool   `json:"checked"`
		IsCompleted bool   `json:"is_completed"`
		Due         *struct {
			Date string `json:"date"`
		} `json:"due"`
	}
	var list []task
	b, err := fetch("https://api.todoist.com/api/v1/tasks/filter?query="+q+"&limit=50", todoistAllowed, h, 2<<20)
	if err == nil {
		var page struct{ Results []task }
		if json.Unmarshal(b, &page) != nil || page.Results == nil {
			json.Unmarshal(b, &list)
		} else {
			list = page.Results
		}
	} else {
		var he httpError
		if errors.As(err, &he) && (he.status == 401 || he.status == 403) {
			send(w, 401, map[string]string{"error": "token rejected"})
			return
		}
		if !(errors.As(err, &he) && (he.status == 404 || he.status == 410)) {
			send(w, 502, map[string]string{"error": "todoist unreachable"})
			return
		}
		b, err = fetch("https://api.todoist.com/rest/v2/tasks?filter="+q, todoistAllowed, h, 2<<20)
		if err != nil || json.Unmarshal(b, &list) != nil {
			send(w, 502, map[string]string{"error": "todoist unreachable"})
			return
		}
	}
	type out struct {
		Content  string  `json:"content"`
		Priority int     `json:"priority"`
		Due      *string `json:"due"`
		Overdue  bool    `json:"overdue"`
	}
	tasks := []out{}
	for _, t := range list {
		if t.Checked || t.IsCompleted {
			continue
		}
		o := out{Content: t.Content, Priority: max(t.Priority, 1)}
		if len([]rune(o.Content)) > 200 {
			o.Content = string([]rune(o.Content)[:200])
		}
		if t.Due != nil && len(t.Due.Date) >= 10 {
			d := t.Due.Date[:10]
			o.Due, o.Overdue = &d, d < today
		}
		tasks = append(tasks, o)
	}
	sort.SliceStable(tasks, func(a, b int) bool {
		if tasks[a].Overdue != tasks[b].Overdue {
			return tasks[a].Overdue
		}
		return tasks[a].Priority > tasks[b].Priority
	})
	send(w, 200, map[string]any{"tasks": tasks})
}

var stop = make(chan struct{}, 1)

func handler() http.Handler {
	sub, _ := fs.Sub(webFS, "web")
	files := http.FileServer(http.FS(sub))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// only this machine, by this name: blocks DNS-rebinding pages from reaching the helper
		if r.Host != Addr && r.Host != "localhost:47811" {
			http.Error(w, "forbidden", 403)
			return
		}
		if strings.HasPrefix(r.URL.Path, "/api/") {
			// the wallpaper may run from file:// (Lively zip) or another origin: allow it, like the site does
			w.Header().Set("Access-Control-Allow-Origin", "*")
			w.Header().Set("Access-Control-Allow-Headers", "content-type")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
			if r.Header.Get("Access-Control-Request-Private-Network") != "" {
				w.Header().Set("Access-Control-Allow-Private-Network", "true")
			}
			if r.Method == "OPTIONS" {
				w.WriteHeader(204)
				return
			}
			switch {
			case r.URL.Path == "/api/ping":
				send(w, 200, map[string]string{"app": "tilewall-helper", "version": Version})
			case r.URL.Path == "/api/ics" && r.Method == "POST":
				handleICS(w, r)
			case r.URL.Path == "/api/todoist" && r.Method == "POST":
				handleTodoist(w, r)
			case r.URL.Path == "/api/uninstall" && r.Method == "POST":
				// only the helper's own setup page may ask (a form on another site can't set this origin)
				if r.Header.Get("Origin") != Origin && r.Header.Get("Origin") != "http://localhost:47811" {
					send(w, 403, map[string]string{"error": "forbidden"})
					return
				}
				err := removeAutostart()
				if err != nil {
					send(w, 500, map[string]string{"error": err.Error()})
					return
				}
				send(w, 200, map[string]string{"ok": "removed; the helper stops now"})
				stop <- struct{}{}
			default:
				send(w, 404, map[string]string{"error": "no such api"})
			}
			return
		}
		if r.URL.Path == "/" {
			http.Redirect(w, r, "/setup/", http.StatusFound)
			return
		}
		w.Header().Set("Cache-Control", "no-cache")
		files.ServeHTTP(w, r)
	})
}

func running() bool {
	c := http.Client{Timeout: 800 * time.Millisecond}
	r, err := c.Get(Origin + "/api/ping")
	if err != nil {
		return false
	}
	defer r.Body.Close()
	var j map[string]string
	return json.NewDecoder(r.Body).Decode(&j) == nil && j["app"] == "tilewall-helper"
}

func appDir() string {
	d, _ := os.UserConfigDir() // %AppData%, ~/Library/Application Support, ~/.config
	return filepath.Join(d, "tilewall")
}

// install copies this program into the app folder and registers it to start at login.
func install() (string, error) {
	self, err := os.Executable()
	if err != nil {
		return "", err
	}
	self, _ = filepath.EvalSymlinks(self)
	dst := filepath.Join(appDir(), exeName)
	if err := os.MkdirAll(appDir(), 0o755); err != nil {
		return "", err
	}
	if !samePath(self, dst) {
		b, err := os.ReadFile(self)
		if err != nil {
			return "", err
		}
		tmp := dst + ".new"
		if err := os.WriteFile(tmp, b, 0o755); err != nil {
			return "", err
		}
		if err := os.Rename(tmp, dst); err != nil {
			os.Remove(tmp) // an older copy is running (Windows locks it): keep it, it serves the same thing
		}
	}
	return dst, addAutostart(dst)
}

func samePath(a, b string) bool {
	x, _ := filepath.Abs(a)
	y, _ := filepath.Abs(b)
	return strings.EqualFold(x, y)
}

func main() {
	serve := flag.Bool("serve", false, "only run the server (used at login)")
	noOpen := flag.Bool("no-open", false, "don't open the setup page")
	uninstall := flag.Bool("uninstall", false, "remove the login item and stop")
	ver := flag.Bool("version", false, "print the version")
	flag.Parse()
	if *ver {
		fmt.Println("tilewall-helper", Version)
		return
	}
	os.MkdirAll(appDir(), 0o755)
	if lf, err := os.OpenFile(filepath.Join(appDir(), "helper.log"), os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644); err == nil {
		log.SetOutput(io.MultiWriter(os.Stderr, lf))
	}
	if *uninstall {
		if err := removeAutostart(); err != nil {
			log.Fatal(err)
		}
		if running() { // ask the running one to stop too
			req, _ := http.NewRequest("POST", Origin+"/api/uninstall", nil)
			req.Header.Set("Origin", Origin)
			http.DefaultClient.Do(req)
		}
		fmt.Println("tilewall helper removed. Your wallpaper app keeps its link; point it back to the website or remove it.")
		return
	}
	if !*serve {
		path, err := install()
		if err != nil {
			log.Println("could not install:", err)
			path, _ = os.Executable()
		} else {
			log.Println("installed:", path)
		}
		if !running() { // start the installed copy in the background, then this one is done
			if err := startDetached(path); err != nil {
				log.Println("could not start in the background, serving from here:", err)
				goto serveHere
			}
			for i := 0; i < 40 && !running(); i++ {
				time.Sleep(100 * time.Millisecond)
			}
		}
		if !*noOpen {
			openBrowser(Origin + "/setup/")
		}
		fmt.Println("Tilewall helper is running at " + Origin + " and starts at login. Setup: " + Origin + "/setup/")
		return
	}
serveHere:
	if running() {
		return
	}
	ln, err := net.Listen("tcp", Addr)
	if err != nil {
		log.Fatal("port 47811 is taken: ", err)
	}
	log.Println("tilewall helper", Version, "on", Origin)
	if !*serve && !*noOpen {
		go openBrowser(Origin + "/setup/")
	}
	srv := &http.Server{Handler: handler(), ReadHeaderTimeout: 10 * time.Second}
	go func() { <-stop; time.Sleep(300 * time.Millisecond); srv.Close() }()
	if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}
