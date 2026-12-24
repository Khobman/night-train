# Night Train

A cozy Mac dashboard for side projects. Every project is a carriage on a sleeper train crossing a moonlit viaduct:

- **The engine** is the project you're focused on now.
- **Finished projects** turn gold and lock in right behind the engine.
- **Active carriages** glow when touched in the last 7 days; after 3 idle weeks (or when paused) the curtains are drawn.
- **New ideas** couple on at the back as sketched-out carriages.
- **Similar projects** (same `group`) couple together and share a paint colour, with a sign on the roof.
- **The scenery** follows your total progress, from pine forest to foothills to high mountains to the coast. The sky follows the real time of day and season (snow in winter, orange trees in autumn).
- **Click a carriage** to go inside: what it is, where it's at, goals with a progress gauge, the plan, a journey log of every session, and links.
- **Extras:** ambient train sounds (speaker button) and a yearly journey map (map button).

## Install

1. Open the latest run under [Actions](../../actions) and download `Night-Train-dmg` (or `Night-Train-app`).
2. Drag **Night Train** to Applications, then right-click it and choose **Open** the first time (it isn't notarized).
   If macOS says the app is damaged, run `xattr -cr "/Applications/Night Train.app"` once.

## Where the data lives

The app reads `~/NightTrain` (or `$NIGHT_TRAIN_DIR`) and redraws whenever a file changes. On first launch it creates the folder with starter carriages for Renoviz, Cubby, Moodboard and Notchify.

```
~/NightTrain/
  train.toml                 engine = "<slug>", plus [groups.<key>] name / livery / trim colours
  projects/<slug>/
    carriage.toml            name, tagline, status (idea|active|paused|finished), group, dates, progress, repo, links
    about.md                 what it is
    goals.md                 - [x] / - [ ] checklist
    plan.md                  next steps
    status.md                where we're at (short, overwritten)
    log/YYYY-MM-DD-topic.md  one small file per work session
    images/                  optional screenshots
    context/                 hand-made context for Claude; handoff.md first
```

**Context for Claude.** Inside each carriage there's a "Context for Claude" card. It holds short files (handoff.md first: where things stand, key decisions, next step, gotchas) that Claude reads before anything else, so a new session can carry on without rereading old chats. Write or edit them right in the app, drop .md or .txt files onto a carriage, or use "Copy prompt for Claude" to start a session pointed at them. Removed files go to `context/.removed/`.

Many small files on purpose: Claude can read or change exactly the piece it needs. The `night-train` Claude skill describes the exact templates and steps for adding and updating projects. A file that's half written or broken never takes the train down; the app shows a "files need a look" chip instead.

## Develop

- `cargo test -p train-core` tests the file reader (`core/`).
- `npm run preview` serves the UI in a browser with the starter data. Add `?hour=22`, `?month=7`, `?open=<slug>` or `?map=1` to the URL to preview times, seasons and views.
- `npm run dev` runs the real app (needs macOS, Rust and Node).

Stack: Tauri 2. A Rust core reads and watches the folder (`core/`, `src-tauri/`); the train is drawn as SVG in a plain HTML/JS web view (`ui/`). GitHub Actions builds a universal macOS app on every push.
