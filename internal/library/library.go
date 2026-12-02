package library

import (
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"unicode"
)

var videoExt = map[string]bool{
	".mp4": true, ".m4v": true, ".webm": true, ".mkv": true,
	".mov": true, ".avi": true, ".ogv": true,
}

type Anime struct {
	ID       string    `json:"id"`
	Title    string    `json:"title"`
	Poster   string    `json:"poster,omitempty"`
	Backdrop string    `json:"backdrop,omitempty"`
	Seasons  []Season  `json:"seasons"`
	Movies   []Media   `json:"movies"`
	OVA      []Media   `json:"ova"`
	Specials []Special `json:"specials"`
}

type Season struct {
	Number   int     `json:"number"`
	Episodes []Media `json:"episodes"`
}

type Media struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Number int    `json:"number"`
	Path   string `json:"path"`
}

// Special is a standalone library item under an anime's Specials directory.
// Example:
//
//	Bleach/Specials/Bleach TYBW Teaser/
//	    poster.jpg
//	    backdrop.jpg
//	    teaser.mp4
type Special struct {
	ID       string  `json:"id"`
	Title    string  `json:"title"`
	Poster   string  `json:"poster,omitempty"`
	Backdrop string  `json:"backdrop,omitempty"`
	Episodes []Media `json:"episodes"`
}

func Scan(animeRoot string) ([]Anime, error) {
	entries, err := os.ReadDir(animeRoot)
	if err != nil {
		return nil, err
	}

	var out []Anime
	for _, e := range entries {
		if !e.IsDir() {
			continue
		}

		a := Anime{
			ID: e.Name(), Title: e.Name(),
			Seasons: []Season{}, Movies: []Media{}, OVA: []Media{}, Specials: []Special{},
		}
		animeDir := filepath.Join(animeRoot, e.Name())
		a.Poster = artwork(animeDir, "poster", animeRoot)
		a.Backdrop = artwork(animeDir, "backdrop", animeRoot)

		children, err := os.ReadDir(animeDir)
		if err != nil {
			return nil, err
		}
		for _, c := range children {
			if !c.IsDir() {
				continue
			}
			dir := filepath.Join(animeDir, c.Name())
			switch strings.ToLower(c.Name()) {
			case "movies":
				a.Movies = scanMedia(dir, animeRoot)
			case "ova":
				a.OVA = scanMedia(dir, animeRoot)
			case "specials":
				a.Specials = scanSpecials(dir, animeRoot)
			default:
				if n, ok := seasonNumber(c.Name()); ok {
					a.Seasons = append(a.Seasons, Season{Number: n, Episodes: scanMedia(dir, animeRoot)})
				}
			}
		}

		sort.Slice(a.Seasons, func(i, j int) bool { return a.Seasons[i].Number < a.Seasons[j].Number })
		out = append(out, a)
	}

	sort.Slice(out, func(i, j int) bool { return strings.ToLower(out[i].Title) < strings.ToLower(out[j].Title) })
	return out, nil
}

func artwork(dir, base, root string) string {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return ""
	}
	want := strings.ToLower(base)
	for _, e := range entries {
		if e.IsDir() {
			continue
		}
		ext := strings.ToLower(filepath.Ext(e.Name()))
		if ext != ".jpg" && ext != ".jpeg" && ext != ".png" && ext != ".webp" {
			continue
		}
		if strings.ToLower(strings.TrimSuffix(e.Name(), filepath.Ext(e.Name()))) != want {
			continue
		}
		path := filepath.Join(dir, e.Name())
		rel, err := filepath.Rel(root, path)
		if err == nil {
			return filepath.ToSlash(rel)
		}
	}
	return ""
}

func seasonNumber(name string) (int, bool) {
	f := strings.Fields(strings.ToLower(name))
	if len(f) != 2 || f[0] != "season" {
		return 0, false
	}
	n, err := strconv.Atoi(f[1])
	return n, err == nil
}

func scanSpecials(dir, root string) []Special {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}

	var out []Special
	for _, e := range entries {
		if !e.IsDir() {
			continue
		}
		specialDir := filepath.Join(dir, e.Name())
		relDir, err := filepath.Rel(root, specialDir)
		if err != nil {
			continue
		}

		out = append(out, Special{
			ID:       filepath.ToSlash(relDir),
			Title:    e.Name(),
			Poster:   artwork(specialDir, "poster", root),
			Backdrop: artwork(specialDir, "backdrop", root),
			Episodes: scanMedia(specialDir, root),
		})
	}

	// Files placed directly in Specials/ form one standalone special.
	// Artwork also belongs to Specials/ in this layout.
	direct := scanMedia(dir, root)
	if len(direct) > 0 {
		title := direct[0].Title
		if len(direct) > 1 {
			title = filepath.Base(dir)
		}
		out = append(out, Special{
			ID:       filepath.ToSlash(filepath.Join(filepath.Base(filepath.Dir(dir)), filepath.Base(dir))),
			Title:    title,
			Poster:   artwork(dir, "poster", root),
			Backdrop: artwork(dir, "backdrop", root),
			Episodes: direct,
		})
	}

	sort.Slice(out, func(i, j int) bool { return strings.ToLower(out[i].Title) < strings.ToLower(out[j].Title) })
	return out
}

func scanMedia(dir, root string) []Media {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}
	var out []Media
	number := 1
	for _, e := range entries {
		if e.IsDir() {
			continue
		}
		ext := strings.ToLower(filepath.Ext(e.Name()))
		if !videoExt[ext] {
			continue
		}
		fullPath := filepath.Join(dir, e.Name())
		rel, err := filepath.Rel(root, fullPath)
		if err != nil {
			continue
		}
		rel = filepath.ToSlash(rel)
		out = append(out, Media{ID: rel, Title: strings.TrimSuffix(e.Name(), ext), Number: number, Path: rel})
		number++
	}
	sort.Slice(out, func(i, j int) bool { return mediaLess(out[i], out[j]) })
	return out
}

func mediaLess(a, b Media) bool {
	an, aok := firstNumber(a.Title)
	bn, bok := firstNumber(b.Title)
	if aok && bok && an != bn {
		return an < bn
	}
	if aok != bok {
		return aok
	}
	return strings.ToLower(a.Title) < strings.ToLower(b.Title)
}

func firstNumber(s string) (int, bool) {
	start := -1
	for i, r := range s {
		if unicode.IsDigit(r) {
			start = i
			break
		}
	}
	if start < 0 {
		return 0, false
	}
	end := start
	for i, r := range s[start:] {
		if !unicode.IsDigit(r) {
			end = start + i
			break
		}
		end = start + i + len(string(r))
	}
	n, err := strconv.Atoi(s[start:end])
	return n, err == nil
}
