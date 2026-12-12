# AI-locally-uncensored-master

Home of **Atelier**: a desktop and web studio that combines AI agents with installable skills and plugins.
The first skill is video and audio editing (41 FFmpeg-backed tools).

| | |
|---|---|
| 📦 **Download** (Windows, macOS, Linux) | [Releases](https://github.com/DR-Vibess/AI-locally-uncensored-master/releases) |
| 🌐 **Web / mobile version** | https://dr-vibess.github.io/AI-locally-uncensored-master/ |
| 📖 **Install guide** | [atelier/docs/INSTALL.md](atelier/docs/INSTALL.md) |
| 🛠 **Next steps / releasing** | [atelier/docs/NEXT-STEPS.md](atelier/docs/NEXT-STEPS.md) · [RELEASING.md](atelier/docs/RELEASING.md) |
| 📝 **Changelog** | [atelier/CHANGELOG.md](atelier/CHANGELOG.md) |
| 🔒 **Privacy** | [atelier/PRIVACY.md](atelier/PRIVACY.md) |

## Optional: run SnapOtter with Docker

[SnapOtter](https://hub.docker.com/r/snapotter/snapotter) is a separate, open-source, self-hosted file toolkit (PDF, image, video and audio) by snapotter-hq. It is **not part of Atelier**, but it runs happily alongside it for heavier jobs. You need [Docker](https://docs.docker.com/get-docker/) installed.

```bash
docker run -d --name SnapOtter -p 1349:1349 -v SnapOtter-data:/data snapotter/snapotter:latest
```

Then open **http://localhost:1349** and sign in with `admin` / `admin`. You will be asked to change the password on first login.

| Task | Command |
|---|---|
| Stop | `docker stop SnapOtter` |
| Start again | `docker start SnapOtter` |
| Update to the newest version | `docker pull snapotter/snapotter:latest && docker rm -f SnapOtter`, then run the `docker run` command above again. Your files and settings live in the `SnapOtter-data` volume and are kept. |
| Remove the app (keeps your data) | `docker rm -f SnapOtter` |
| Remove the app **and** its data | `docker rm -f SnapOtter && docker volume rm SnapOtter-data` |

Notes:
- If you run it on a server rather than your own computer, change the default password straight away and put it behind HTTPS (a reverse proxy) before exposing port 1349 to the internet.
- Docker is for computers and servers. It will not run on a phone. Use the Atelier web version on mobile.
- Full options (Docker Compose for production, GPU use, pinning versions) are on the [Docker Hub page](https://hub.docker.com/r/snapotter/snapotter).

## Layout
```
index.html        redirects the website address to atelier/web/
atelier/          the app (desktop Electron app, web/ PWA, plugins/, docs/)
.github/workflows CI: tests, installer builds, GitHub Pages deploy
```
See [atelier/README.md](atelier/README.md) for how it works. Licences: [atelier/LICENSE](atelier/LICENSE) and [atelier/THIRD_PARTY_NOTICES.md](atelier/THIRD_PARTY_NOTICES.md).
