# Handoff

## Where things stand
A demo set of eight macOS widgets in four moods works (Dec 7). CI renders every widget with `ImageRenderer` and publishes PNGs to the `previews` branch.

## Key decisions
- Swift/SwiftUI, WidgetKit and App Intents for interactive widgets, XcodeGen, macOS 14+.
- Same conventions as Notchify. Weather comes from Open-Meteo, which needs no key.
- The board layout is split into columns to avoid a Swift type-check timeout.

## Next step
Run it on a real desktop and tune sizes and spacing, then set up signing.

## Watch out for
The app group `group.com.khobman.moodboard` needs signing for the widgets to share data.

## Where things are
Repo: github.com/Khobman/MoodBoard. `Sources/App`, `Sources/Shared`, `Sources/Widget`.
