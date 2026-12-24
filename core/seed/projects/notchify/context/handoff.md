# Handoff

## Where things stand
v0.1 has a notch player, menu bar player, desktop widgets, album art styles, launch at login, a lyrics drawer and notch gestures (last worked on Dec 7). It builds on GitHub Actions.

## Key decisions
- Spotify only, through AppleScript and Spotify's playback broadcast. No login and no MediaRemote, which Apple blocked in macOS 15.4+.
- The notch player is a borderless window over the menu bar, since there's no public notch API.
- The lock screen card uses the private SkyLight framework. It switches itself off if the symbols are missing.
- Direct distribution (signed DMG), not the App Store.

## Next step
Test whether the lock screen card's buttons take clicks on a real Mac.

## Watch out for
Private APIs can break in any macOS update. Widgets refresh on a budget, so their progress bar is approximate.

## Where things are
Repo: github.com/Khobman/Notchify. Plan and architecture in `docs/PLAN.md`.
