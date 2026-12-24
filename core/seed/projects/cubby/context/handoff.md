# Handoff

## Where things stand
v0.1 works (Dec 7): drawer tabs in a see-through overlay on the screen edge, a SwiftUI dashboard to create and style drawers, settings and a preview renderer. Every push builds on GitHub Actions; renders go to the `previews` branch.

## Key decisions
- Overlay is borderless, non-activating `NSPanel`s, click-through outside the tabs.
- Items are bookmarks to the original files, never copies. Library is JSON in Application Support, written atomically.
- Swift/SwiftUI, macOS 14+, XcodeGen.

## Next step
Use it daily on a real Mac and list rough edges, then build missing-file handling (flag, Locate, Remove).

## Watch out for
The app is unsigned, so it has to be opened with right-click > Open.

## Where things are
Repo: github.com/Khobman/Cubby. Code in `Sources/`, mockups in `docs/mockups/`.
