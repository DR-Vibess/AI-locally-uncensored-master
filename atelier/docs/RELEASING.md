# Releasing a new version

The version lives in **one place**: `atelier/package.json`. The desktop installers, the About screen, and the web build all read it
(`npm run sync-version` copies it into the web build).

We use [semantic versioning](https://semver.org): `MAJOR.MINOR.PATCH`.
- **PATCH** (0.1.0 → 0.1.1): bug fixes.
- **MINOR** (0.1.0 → 0.2.0): new features, new plugins/skills.
- **MAJOR** (0.x → 1.0.0): when you consider it stable, or something breaks compatibility.

## Steps
```bash
cd atelier
npm test                                   # all checks must pass
npm version minor --no-git-tag-version     # or: patch / major / 0.2.0. Also syncs the web build
```
1. Add a section to `atelier/CHANGELOG.md` (move items out of *Unreleased*).
2. Commit and tag from the repo root (the tag **must** be `v` + the version):
   ```bash
   cd ..
   git add -A
   git commit -m "Release v0.2.0"
   git tag v0.2.0
   git push && git push --tags
   ```
3. GitHub Actions (**Actions** tab) then:
   - runs the tests,
   - builds Windows, macOS (Apple Silicon and Intel) and Linux installers (about 10–20 min),
   - publishes them with `SHA256SUMS.txt` on the **Releases** page,
   - redeploys the web build (the push to `main` triggers the Pages workflow).
4. Install the new build on at least one machine of each OS before announcing it.

If a build fails, fix it, delete the tag (`git tag -d v0.2.0 && git push --delete origin v0.2.0`), and tag again.
