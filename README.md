# WeebStream

A lightweight, self-hosted anime streaming web server written in Go with SQLite authentication, per-user watch progress/history, and a clean web player.

## Features

- **Continue Watching & Watch History**: Per-user progress tracking in SQLite with automatic resume, next-episode queuing, and a featured backdrop Continue Watching banner.
- **Multi-User Auth**: Password-protected accounts (bcrypt + SHA-256 `HttpOnly` session cookies) with a guided first-run account setup.
- **Automatic Library Scanner**: Organizes shows by seasons, movies, OVAs, and specials with automatic poster/backdrop discovery.
- **Browser Compatibility Remuxing**: Automatically detects MPEG-TS streams disguised with `.mp4` extensions via `ffprobe` and remuxes them with `ffmpeg` into cached, fast-start MP4 files.
- **Zero CGO Required**: Uses `modernc.org/sqlite` (pure Go SQLite), making cross-compilation straightforward.

---

## Prerequisites

1. **Go 1.22 or newer**
   - Download from [go.dev/dl](https://go.dev/dl/)
   - Verify with:
     ```sh
     go version
     ```

2. **FFmpeg and FFprobe** *(recommended, required for `.mp4` MPEG-TS compatibility remuxing)*
   - **Windows** (`winget`):
     ```powershell
     winget install Gyan.FFmpeg
     ```
     *(Or download a release build from [gyan.dev/ffmpeg/builds](https://www.gyan.dev/ffmpeg/builds/) and add its `bin` folder to your `PATH`.)*
   - **macOS** (`Homebrew`):
     ```sh
     brew install ffmpeg
     ```
   - **Debian / Ubuntu / Raspberry Pi OS**:
     ```sh
     sudo apt update && sudo apt install -y ffmpeg
     ```
   - Verify both tools are available:
     ```sh
     ffmpeg -version
     ffprobe -version
     ```
   - If `ffmpeg` or `ffprobe` are not on your `PATH`, you can specify their paths via environment variables:
     - `WEEBSTREAM_FFMPEG`
     - `WEEBSTREAM_FFPROBE`

---

## Setup & Build

1. **Clone or download the repository**:
   ```sh
   git clone <your-repo-url>
   cd WeebStream
   ```

2. **Create your configuration file**:
   Copy `config.toml.example` to `config.toml` and edit `[media].root` to point to your anime library directory:
   - **Linux / macOS**:
     ```sh
     cp config.toml.example config.toml
     ```
   - **Windows (PowerShell)**:
     ```powershell
     Copy-Item config.toml.example config.toml
     ```

   Example `config.toml`:
   ```toml
   [server]
   address = ":8081"

   [media]
   root = "D:/Anime"

   [database]
   path = "./data/anime.db"
   ```

3. **Build the binary**:
   - **Linux / macOS**:
     ```sh
     go build -o weebstream ./cmd/weebstream
     ```
   - **Windows**:
     ```powershell
     go build -o weebstream.exe ./cmd/weebstream
     ```

4. **Run the server** *(run from the repository root so `./web` static assets are found)*:
   - **Linux / macOS**:
     ```sh
     ./weebstream
     ```
   - **Windows**:
     ```powershell
     .\weebstream.exe
     ```

5. **Open in your browser**:
   Visit `http://localhost:8081` (or the port configured in `config.toml`). On first launch, you will be prompted to create the initial user account.

---

## CLI Flags

Command-line flags override values from `config.toml`:

| Flag | Default | Description |
| --- | --- | --- |
| `-config` | `config.toml` | Path to TOML configuration file |
| `-addr` | `:8080` *(if no config)* | Listen address (e.g. `:8081`) |
| `-media` | `./Media/Anime` *(if no config)* | Path to anime library root directory |
| `-db` | `./data/anime.db` *(if no config)* | Path to SQLite database file |

Example:
```sh
./weebstream -config /etc/weebstream/config.toml -addr :8081
```

---

## Media Library Structure

WeebStream scans your configured `[media].root` directory at startup using this folder layout:

```text
Anime/
└── Bleach/
    ├── poster.jpg          # Optional: .jpg, .jpeg, .png, or .webp
    ├── backdrop.png        # Optional: .jpg, .jpeg, .png, or .webp
    ├── Season 01/
    │   ├── Episode 1.mp4
    │   └── Episode 2.mp4
    ├── Movies/
    │   └── Movie 1.mp4
    ├── OVA/
    │   └── OVA 1.mkv
    └── Specials/
        ├── Standalone Special.mp4
        └── Bleach TYBW Teaser/
            ├── poster.jpg
            ├── backdrop.jpg
            └── Teaser.webm
```

- **Supported video extensions**: `.mp4`, `.m4v`, `.webm`, `.mkv`, `.mov`, `.avi`, `.ogv`
- **Supported artwork extensions**: `.jpg`, `.jpeg`, `.png`, `.webp` (`poster.*` and `backdrop.*`)
- Episodes are sorted numerically by the first number in the filename.
- Restart the server after adding new media files to re-scan the library.

---

## License

Licensed under the [MIT License](LICENSE).

