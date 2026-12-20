# Release Guide for Cypher Log

This guide covers version control and release best practices for Cypher Log.

## Branch Strategy

### Main Branches

| Branch | Purpose | Deploys To |
|--------|---------|------------|
| `main` | Release-ready code | GitHub releases (`.s9pk`, APK) |
| `feature/*` | New features in development | Preview URLs (optional) |
| `fix/*` | Bug fixes | Preview URLs (optional) |

### Branch Naming Conventions

```
feature/add-calendar-export     # New feature
fix/maintenance-date-bug        # Bug fix
refactor/cleanup-hooks          # Code cleanup
docs/update-readme              # Documentation only
```

## Version Numbering (Semantic Versioning)

Use **MAJOR.MINOR.PATCH**. One number covers the whole release, kept in step in these places:

| Where | What to change |
|-------|----------------|
| `package.json` | `"version"` |
| `server/Cargo.toml` | `version` |
| `packages/start9/startos/versions/current.ts` | `version: 'X.Y.Z:N'` (bump `N` for a package-only change) |
| `android/app/build.gradle` | `versionName`, and `versionCode` + 1 |

## Release Checklist

- [ ] `npm run test` passes
- [ ] `cargo test` and `cargo clippy --all-targets -- -D warnings` pass in `server/`
- [ ] `npm run check` passes in `packages/start9/`
- [ ] `server/Cargo.toml` pins a homebrew-server `rev` that is on that repo's `main`
- [ ] README.md, FAQ, Privacy and Terms pages match what the app does

## Publishing a release

Releases are built on GitHub by `.github/workflows/release.yml`: Actions → **Release** → Run workflow,
on `main`. It checks that the four version numbers agree and that the tag is new, then builds:

- the signed Android APK (secrets `CYPHERLOG_RELEASE_KEYSTORE_BASE64`, `CYPHERLOG_RELEASE_STORE_PASSWORD`,
  `CYPHERLOG_RELEASE_KEY_ALIAS`, `CYPHERLOG_RELEASE_KEY_PASSWORD`);
- `cypherlog_x86_64.s9pk` and `cypherlog_aarch64.s9pk`, on native x86 and arm runners, signed with
  the StartOS developer key in `CYPHERLOG_STARTOS_DEV_KEY`. StartOS only installs an update signed
  by the key the installed package was signed with, so this must be the same key used for local
  builds (`~/.startos/developer.key.pem`).

Only when all three builds succeed does it tag `v<version>` and publish the release with a
`SHA256SUMS` file.

To build by hand instead:

```bash
cd packages/start9 && npm ci && make x86-import   # → cypherlog_x86_64.s9pk (arm-import on an arm machine)
npm run cap:sync && cd android && ./gradlew assembleRelease   # unsigned without the CYPHERLOG_RELEASE_* env
```

Merge homebrew-server changes into its `main` first, with a merge commit (not a squash), so the
`rev` CypherLog pins stays reachable from `main`.

## Working with Feature Branches

### Creating a Feature Branch

```bash
# Start from main
git checkout main
git pull origin main

# Create feature branch
git checkout -b feature/new-awesome-feature

# Work on your feature...
# Make commits...

# Push to GitHub
git push origin feature/new-awesome-feature
```

### Merging a Feature Branch

When ready to merge:

```bash
# Update main first
git checkout main
git pull origin main

# Merge the feature
git merge feature/new-awesome-feature

# Push to main
git push origin main

# Delete the feature branch (optional)
git branch -d feature/new-awesome-feature
git push origin --delete feature/new-awesome-feature
```

### Pull Requests (Recommended)

Instead of merging directly, use GitHub Pull Requests:

1. Push your feature branch to GitHub
2. Go to GitHub → Pull Requests → "New Pull Request"
3. Select your feature branch → main
4. Review the changes
5. Merge via GitHub UI

Benefits:
- See all changes before merging
- GitHub runs any configured checks
- Creates a record of what was merged and why

## Protecting Your Main Branch

On GitHub, you can protect main from accidental changes:

1. Go to Settings → Branches → "Add branch protection rule"
2. Branch name pattern: `main`
3. Recommended settings:
   - ✅ Require pull request before merging
   - ✅ Require status checks to pass (if you have CI)
   - ✅ Do not allow bypassing the above settings

This forces all changes to go through Pull Requests.

## Handling Hotfixes

If you find a critical bug in production:

```bash
# Create hotfix branch from main
git checkout main
git checkout -b fix/critical-bug

# Fix the bug, commit
git commit -m "fix: resolve critical issue with X"

# Merge back to main quickly
git checkout main
git merge fix/critical-bug
git push origin main

# Tag if it's significant
git tag -a v1.0.1 -m "Hotfix for critical bug"
git push origin v1.0.1
```

## Commit Message Guidelines

Use clear, descriptive commit messages:

### Format
```
type: short description

Longer description if needed
```

### Types
- `feat:` - New feature
- `fix:` - Bug fix
- `docs:` - Documentation changes
- `refactor:` - Code restructuring
- `style:` - Formatting, no code change
- `test:` - Adding tests
- `chore:` - Maintenance tasks

### Examples
```
feat: add calendar export for maintenance schedules

fix: correct date calculation for overdue maintenance

docs: update README with new installation steps

refactor: extract maintenance logic into separate hook
```

## Backup and Recovery

### Before Major Changes

Always create a backup tag before major refactoring:

```bash
git tag backup/before-major-refactor
git push origin backup/before-major-refactor
```

### If Something Goes Wrong

```bash
# See recent commits
git log --oneline -10

# Undo last commit (keep changes)
git reset --soft HEAD~1

# Undo last commit (discard changes)
git reset --hard HEAD~1

# Go back to a specific commit
git checkout <commit-hash>

# Restore from backup tag
git checkout backup/before-major-refactor
```

## Recommended Workflow Summary

1. **Main branch** = always production-ready
2. **Feature branches** = where development happens
3. **Pull Requests** = how features get merged
4. **Tags** = mark releases (v1.0.0, v1.1.0, etc.)
5. **Small commits** = easier to understand and revert
6. **Clear messages** = future you will thank present you

## Tools That Help

- **GitHub Desktop** - Visual git interface if command line is intimidating
- **VS Code Git** - Built-in git support with visual diffs
- **GitKraken** - Popular visual git client

## Getting Help

If you get stuck with git:

```bash
# See what branch you're on
git status

# See recent history
git log --oneline -10

# See all branches
git branch -a

# Undo uncommitted changes to a file
git checkout -- filename

# Start fresh (nuclear option - loses uncommitted work!)
git reset --hard HEAD
```

Remember: Git is designed to prevent data loss. Even if you make a mistake, there's almost always a way to recover!
