# Handoff

## Where things stand
Phases 1 to 4 and 6 are merged (Dec 8): accounts and projects, the 3D studio, blueprint reconstruction with a 2D correction editor, furniture and Blender renders, and client presentation links. `docs/STATUS.md` in the repo is the source of truth for what works.

## Key decisions
- FastAPI + PostgreSQL API, Next.js web app, React Three Fiber viewport, Blender as a Python module for photoreal renders.
- Revisions are never overwritten; edits always create a new revision.
- Reconstruction is axis-aligned and flags every inferred dimension as estimated until calibrated.

## Next step
Run reconstruction on real scanned and CAD plans and note what breaks.

## Watch out for
- Only tested on synthetic plans so far; DWG is unsupported, DXF has no preview.
- The render worker needs Python 3.13 and a ~400 MB Blender download.

## Where things are
Repo: github.com/Khobman/renoviz. `services/api`, `apps/web`, `services/render-worker`, browser tests in `e2e/`.
