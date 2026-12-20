use super::*;
use std::fs;

fn day(s: &str) -> NaiveDate {
    NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap()
}

fn write(root: &Path, path: &str, text: &str) {
    let p = root.join(path);
    fs::create_dir_all(p.parent().unwrap()).unwrap();
    fs::write(p, text).unwrap();
}

fn project<'a>(t: &'a Train, slug: &str) -> &'a Project {
    t.projects.iter().find(|p| p.slug == slug).unwrap()
}

#[test]
fn seed_loads_four_projects() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path().join("NightTrain");
    assert!(seed_if_missing(&root).unwrap());
    assert!(!seed_if_missing(&root).unwrap(), "never reseeds an existing folder");

    let t = load_on(&root, day("2026-12-10"));
    assert!(t.problems.is_empty(), "{:?}", t.problems);
    assert_eq!(t.projects.len(), 4);
    assert_eq!(t.engine.as_deref(), Some("renoviz"));
    assert_eq!(t.order[0], "renoviz");
    let r = project(&t, "renoviz");
    assert_eq!(r.goals.len(), 10);
    assert_eq!(r.progress, 50);
    assert!(r.lit);
    assert!(!r.about.starts_with('#'));
    assert_eq!(r.log[0].title, "First build");
    assert_eq!(project(&t, "notchify").log.len(), 2);
    assert_eq!(project(&t, "notchify").links[0].label, "Plan");
    assert_eq!(t.groups.len(), 2);
}

#[test]
fn states_from_dates() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path();
    write(root, "projects/fresh/carriage.toml", "status = \"active\"\nlast_touched = 2026-12-18\n");
    write(root, "projects/idle/carriage.toml", "status = \"active\"\nlast_touched = 2026-11-01\n");
    write(root, "projects/rest/carriage.toml", "status = \"paused\"\nlast_touched = 2026-12-19\n");
    write(root, "projects/done/carriage.toml", "status = \"finished\"\nfinished = 2026-10-01\n");
    let t = load_on(root, day("2026-12-20"));
    assert!(project(&t, "fresh").lit && !project(&t, "fresh").curtains);
    assert!(!project(&t, "idle").lit && project(&t, "idle").curtains);
    assert!(!project(&t, "rest").lit && project(&t, "rest").curtains);
    assert_eq!(project(&t, "done").progress, 100);
    assert_eq!(project(&t, "done").name, "Done");
}

#[test]
fn newest_log_counts_as_a_touch() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path();
    write(root, "projects/a/carriage.toml", "last_touched = 2026-11-01\n");
    write(root, "projects/a/log/2026-12-19-tidy-up.md", "Did things.\n");
    let t = load_on(root, day("2026-12-20"));
    let a = project(&t, "a");
    assert_eq!(a.last_touched, Some(day("2026-12-19")));
    assert!(a.lit);
    assert_eq!(a.log[0].title, "Tidy up");
}

#[test]
fn order_engine_finished_groups_ideas() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path();
    write(root, "train.toml", "engine = \"b\"\n[groups.web]\nname=\"Web\"\n[groups.mac]\nname=\"Mac\"\n");
    write(root, "projects/a/carriage.toml", "group=\"mac\"\nstarted=2026-01-01\n");
    write(root, "projects/b/carriage.toml", "group=\"web\"\nstarted=2026-02-01\n");
    write(root, "projects/c/carriage.toml", "group=\"mac\"\nstarted=2026-03-01\n");
    write(root, "projects/d/carriage.toml", "group=\"web\"\nstarted=2026-04-01\n");
    write(root, "projects/e/carriage.toml", "status=\"finished\"\nfinished=2026-05-01\n");
    write(root, "projects/f/carriage.toml", "status=\"idea\"\nstarted=2026-12-01\n");
    write(root, "projects/g/carriage.toml", "status=\"idea\"\nstarted=2026-11-01\n");
    let t = load_on(root, day("2026-12-20"));
    assert_eq!(t.order, ["b", "e", "d", "a", "c", "g", "f"]);
}

#[test]
fn bad_files_are_reported_not_fatal() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path();
    write(root, "train.toml", "engine = [broken");
    write(root, "projects/ok/carriage.toml", "name = \"Ok\"\n");
    write(root, "projects/bad/carriage.toml", "name = \"half written");
    write(root, "projects/odd/carriage.toml", "status = \"someday\"\ngroup = \"misc\"\n");
    let t = load_on(root, day("2026-12-20"));
    assert_eq!(t.projects.len(), 3);
    assert_eq!(t.problems.len(), 3, "{:?}", t.problems);
    assert_eq!(t.groups.len(), 1, "unknown group gets fallback colours");
    assert_eq!(t.groups[0].name, "Misc");
}

#[test]
fn goals_parse() {
    let g = parse_goals("# Goals\n\n- [x] One\n- [ ] Two\n* [X] Three\n- not a goal\n");
    assert_eq!(g.len(), 3);
    assert!(g[0].done && !g[1].done && g[2].done);
    assert_eq!(g[1].text, "Two");
}

#[test]
fn json_shape_for_the_ui() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path().join("NT");
    seed_if_missing(&root).unwrap();
    let json = serde_json::to_value(load_on(&root, day("2026-12-10"))).unwrap();
    assert_eq!(json["projects"][0]["status"], "active");
    assert_eq!(json["today"], "2026-12-10");
}
