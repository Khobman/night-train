//! Reads a Night Train folder into one model.
//!
//! Layout (see the `night-train` skill):
//!
//! ```text
//! <root>/train.toml
//! <root>/projects/<slug>/carriage.toml
//! <root>/projects/<slug>/{about,goals,plan,status}.md
//! <root>/projects/<slug>/log/YYYY-MM-DD-<topic>.md
//! <root>/projects/<slug>/images/*
//! <root>/projects/<slug>/context/*.md     (handoff.md first: where Claude starts)
//! ```
//!
//! Reading never fails as a whole: a file that can't be read or parsed is
//! reported in `Train::problems` and the rest of the train still loads. This
//! matters because Claude may be halfway through writing a file when the app
//! reloads.

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

use chrono::{Local, NaiveDate};
use include_dir::{include_dir, Dir};
use serde::{Deserialize, Serialize};

/// Days since the last touch for which a carriage's windows glow.
pub const LIT_DAYS: i64 = 7;
/// Days without a touch after which the curtains are drawn.
pub const CURTAIN_DAYS: i64 = 21;

static SEED: Dir<'_> = include_dir!("$CARGO_MANIFEST_DIR/seed");

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Idea,
    Active,
    Paused,
    Finished,
}

#[derive(Debug, Clone, Serialize)]
pub struct Group {
    pub key: String,
    pub name: String,
    pub livery: String,
    pub trim: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Link {
    pub label: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Goal {
    pub text: String,
    pub done: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct LogEntry {
    pub date: Option<NaiveDate>,
    pub file: String,
    pub title: String,
    pub body: String,
}

/// A hand-made context file: what Claude reads first instead of old sessions.
#[derive(Debug, Clone, Serialize)]
pub struct ContextFile {
    pub file: String,
    pub title: String,
    pub body: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct Project {
    pub slug: String,
    pub name: String,
    pub tagline: String,
    pub status: Status,
    pub group: String,
    pub started: Option<NaiveDate>,
    pub last_touched: Option<NaiveDate>,
    pub finished: Option<NaiveDate>,
    /// 0-100. Taken from `carriage.toml` when set, else estimated from goals.
    pub progress: u8,
    pub repo: String,
    pub links: Vec<Link>,
    pub about: String,
    pub goals: Vec<Goal>,
    pub plan: String,
    pub status_note: String,
    /// Newest first.
    pub log: Vec<LogEntry>,
    /// Absolute paths of images in `images/`.
    pub images: Vec<String>,
    /// Files in `context/`, `handoff.md` first.
    pub context: Vec<ContextFile>,
    /// Touched within `LIT_DAYS`.
    pub lit: bool,
    /// Paused, or idle for `CURTAIN_DAYS`.
    pub curtains: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct Problem {
    pub file: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct Train {
    pub root: String,
    pub today: NaiveDate,
    /// Slug of the project pulling the train, if any.
    pub engine: Option<String>,
    pub groups: Vec<Group>,
    pub projects: Vec<Project>,
    /// Slugs front to back: engine, finished, grouped active/paused, ideas.
    pub order: Vec<String>,
    /// Sum of all progress in "whole projects", drives the scenery.
    pub distance: f64,
    pub problems: Vec<Problem>,
}

/// The default folder: `~/NightTrain`, or `$NIGHT_TRAIN_DIR` when set.
pub fn default_root(home: &Path) -> PathBuf {
    match std::env::var_os("NIGHT_TRAIN_DIR") {
        Some(dir) if !dir.is_empty() => PathBuf::from(dir),
        _ => home.join("NightTrain"),
    }
}

/// Creates the folder with the starter projects when it doesn't exist yet.
/// Returns true when it seeded. An existing folder is never touched.
pub fn seed_if_missing(root: &Path) -> std::io::Result<bool> {
    if root.exists() {
        return Ok(false);
    }
    fs::create_dir_all(root)?;
    write_dir(&SEED, root)?;
    Ok(true)
}

fn write_dir(dir: &Dir<'_>, root: &Path) -> std::io::Result<()> {
    for file in dir.files() {
        let path = root.join(file.path());
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        fs::write(path, file.contents())?;
    }
    for sub in dir.dirs() {
        write_dir(sub, root)?;
    }
    Ok(())
}

pub fn load(root: &Path) -> Train {
    load_on(root, Local::now().date_naive())
}

pub fn load_on(root: &Path, today: NaiveDate) -> Train {
    let mut problems = Vec::new();
    let (engine_setting, groups) = read_train_toml(root, &mut problems);

    let mut projects = Vec::new();
    let projects_dir = root.join("projects");
    if let Ok(entries) = fs::read_dir(&projects_dir) {
        let mut dirs: Vec<PathBuf> = entries
            .filter_map(|e| e.ok().map(|e| e.path()))
            .filter(|p| p.is_dir() && !is_hidden(p))
            .collect();
        dirs.sort();
        for dir in dirs {
            if let Some(project) = read_project(&dir, today, &mut problems) {
                projects.push(project);
            }
        }
    } else if root.exists() {
        problems.push(Problem {
            file: rel(root, &projects_dir),
            message: "No projects folder yet".into(),
        });
    }

    let mut groups = groups;
    for p in &projects {
        if !p.group.is_empty() && !groups.iter().any(|g| g.key == p.group) {
            groups.push(fallback_group(&p.group, groups.len()));
        }
    }

    let engine = pick_engine(engine_setting, &projects);
    let order = order(&projects, engine.as_deref(), &groups);
    let distance = projects.iter().map(|p| p.progress as f64 / 100.0).sum();

    Train {
        root: root.display().to_string(),
        today,
        engine,
        groups,
        projects,
        order,
        distance,
        problems,
    }
}

#[derive(Deserialize, Default)]
struct RawTrain {
    engine: Option<String>,
    #[serde(default)]
    groups: toml::Table,
}

#[derive(Deserialize, Default)]
struct RawGroup {
    name: Option<String>,
    livery: Option<String>,
    trim: Option<String>,
}

fn read_train_toml(root: &Path, problems: &mut Vec<Problem>) -> (Option<String>, Vec<Group>) {
    let path = root.join("train.toml");
    let Ok(text) = fs::read_to_string(&path) else {
        return (None, Vec::new());
    };
    let raw: RawTrain = match toml::from_str(&text) {
        Ok(raw) => raw,
        Err(err) => {
            problems.push(Problem { file: "train.toml".into(), message: short_err(&err) });
            return (None, Vec::new());
        }
    };
    let mut groups = Vec::new();
    for (i, (key, value)) in raw.groups.into_iter().enumerate() {
        let g: RawGroup = value.try_into().unwrap_or_default();
        let fallback = fallback_group(&key, i);
        groups.push(Group {
            name: g.name.unwrap_or(fallback.name),
            livery: g.livery.filter(|c| is_hex(c)).unwrap_or(fallback.livery),
            trim: g.trim.filter(|c| is_hex(c)).unwrap_or(fallback.trim),
            key,
        });
    }
    (raw.engine.filter(|e| !e.is_empty()), groups)
}

/// Colours for a group that isn't in train.toml: green, maroon, navy, mustard, plum, teal.
fn fallback_group(key: &str, index: usize) -> Group {
    const PALETTE: [(&str, &str); 6] = [
        ("#2f5d50", "#d9b45a"),
        ("#7a2e3a", "#e8d6b0"),
        ("#2b3a67", "#d9b45a"),
        ("#b88a2e", "#3a2a1a"),
        ("#5b3b5e", "#e3c98f"),
        ("#2d6b6b", "#f0dcb0"),
    ];
    let (livery, trim) = PALETTE[index % PALETTE.len()];
    Group {
        key: key.into(),
        name: title_case(key),
        livery: livery.into(),
        trim: trim.into(),
    }
}

#[derive(Deserialize, Default)]
struct RawCarriage {
    name: Option<String>,
    tagline: Option<String>,
    status: Option<String>,
    group: Option<String>,
    started: Option<toml::Value>,
    last_touched: Option<toml::Value>,
    finished: Option<toml::Value>,
    progress: Option<i64>,
    repo: Option<String>,
    #[serde(default)]
    links: Vec<Link>,
}

fn read_project(dir: &Path, today: NaiveDate, problems: &mut Vec<Problem>) -> Option<Project> {
    let slug = dir.file_name()?.to_string_lossy().to_string();
    let root = dir.parent()?.parent()?;
    let carriage_path = dir.join("carriage.toml");

    let raw: RawCarriage = match fs::read_to_string(&carriage_path) {
        Ok(text) => match toml::from_str(&text) {
            Ok(raw) => raw,
            Err(err) => {
                problems.push(Problem { file: rel(root, &carriage_path), message: short_err(&err) });
                RawCarriage::default()
            }
        },
        Err(_) => {
            problems.push(Problem {
                file: rel(root, &carriage_path),
                message: "Missing carriage.toml".into(),
            });
            RawCarriage::default()
        }
    };

    let status = match raw.status.as_deref().map(str::trim).map(str::to_lowercase).as_deref() {
        Some("idea") => Status::Idea,
        Some("paused") => Status::Paused,
        Some("finished") | Some("done") => Status::Finished,
        Some("active") | None => Status::Active,
        Some(other) => {
            problems.push(Problem {
                file: rel(root, &carriage_path),
                message: format!("Unknown status \"{other}\", treated as active"),
            });
            Status::Active
        }
    };

    let read_md = |name: &str| fs::read_to_string(dir.join(name)).map(|t| strip_title(&t)).unwrap_or_default();
    let goals_text = fs::read_to_string(dir.join("goals.md")).unwrap_or_default();
    let goals = parse_goals(&goals_text);
    let log = read_log(&dir.join("log"));

    let started = raw.started.as_ref().and_then(to_date);
    let finished = raw.finished.as_ref().and_then(to_date);
    let newest_log = log.iter().filter_map(|l| l.date).max();
    let last_touched = [raw.last_touched.as_ref().and_then(to_date), newest_log, started]
        .into_iter()
        .flatten()
        .max();

    let progress = if status == Status::Finished {
        100
    } else {
        match raw.progress {
            Some(p) if p > 0 => p.clamp(0, 100) as u8,
            _ => estimate_progress(&goals),
        }
    };

    let idle = last_touched.map(|d| (today - d).num_days());
    let lit = status != Status::Paused && idle.is_some_and(|d| d <= LIT_DAYS);
    let curtains = status == Status::Paused
        || (status == Status::Active && idle.is_none_or(|d| d > CURTAIN_DAYS));

    Some(Project {
        name: raw.name.filter(|n| !n.trim().is_empty()).unwrap_or_else(|| title_case(&slug)),
        tagline: raw.tagline.unwrap_or_default(),
        status,
        group: raw.group.unwrap_or_default(),
        started,
        last_touched,
        finished,
        progress,
        repo: raw.repo.unwrap_or_default(),
        links: raw.links,
        about: read_md("about.md"),
        goals,
        plan: read_md("plan.md"),
        status_note: read_md("status.md"),
        log,
        images: list_images(&dir.join("images")),
        context: read_context(&dir.join("context")),
        lit,
        curtains,
        slug,
    })
}

fn read_log(dir: &Path) -> Vec<LogEntry> {
    let Ok(entries) = fs::read_dir(dir) else { return Vec::new() };
    let mut log: Vec<LogEntry> = entries
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.extension().is_some_and(|x| x == "md"))
        .filter_map(|path| {
            let file = path.file_name()?.to_string_lossy().to_string();
            let stem = path.file_stem()?.to_string_lossy().to_string();
            let date = stem.get(..10).and_then(|d| NaiveDate::parse_from_str(d, "%Y-%m-%d").ok());
            let text = fs::read_to_string(&path).unwrap_or_default();
            let topic = if date.is_some() { stem.get(11..).unwrap_or("") } else { &stem };
            let title = first_heading(&text).unwrap_or_else(|| sentence_case(&topic.replace('-', " ")));
            Some(LogEntry { date, file, title, body: strip_title(&text) })
        })
        .collect();
    log.sort_by(|a, b| b.date.cmp(&a.date).then(b.file.cmp(&a.file)));
    log
}

pub const HANDOFF: &str = "handoff.md";
const CONTEXT_EXTS: [&str; 2] = ["md", "txt"];
/// Context files bigger than this are refused: they are meant to be short.
pub const CONTEXT_MAX_BYTES: u64 = 512 * 1024;

fn read_context(dir: &Path) -> Vec<ContextFile> {
    let Ok(entries) = fs::read_dir(dir) else { return Vec::new() };
    let mut files: Vec<ContextFile> = entries
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.is_file() && !is_hidden(p) && has_context_ext(p))
        .filter_map(|path| {
            let file = path.file_name()?.to_string_lossy().to_string();
            let text = fs::read_to_string(&path).ok()?;
            let stem = path.file_stem()?.to_string_lossy().to_string();
            let title = first_heading(&text).unwrap_or_else(|| sentence_case(&stem.replace(['-', '_'], " ")));
            Some(ContextFile { file, title, body: strip_title(&text) })
        })
        .collect();
    files.sort_by(|a, b| (a.file != HANDOFF).cmp(&(b.file != HANDOFF)).then(a.file.cmp(&b.file)));
    files
}

fn has_context_ext(p: &Path) -> bool {
    p.extension()
        .and_then(|x| x.to_str())
        .is_some_and(|x| CONTEXT_EXTS.contains(&x.to_lowercase().as_str()))
}

/// A project folder name the app may write into.
pub fn is_safe_slug(slug: &str) -> bool {
    !slug.is_empty()
        && !slug.starts_with('.')
        && slug.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

/// Turns any name into a safe context file name: `Design Notes` -> `design-notes.md`.
pub fn context_file_name(name: &str) -> Option<String> {
    let name = name.trim();
    let (stem, ext) = match name.rsplit_once('.') {
        Some((stem, ext)) if CONTEXT_EXTS.contains(&ext.to_lowercase().as_str()) => (stem, ext.to_lowercase()),
        _ => (name, "md".to_string()),
    };
    let mut slug = String::new();
    for c in stem.chars() {
        if c.is_ascii_alphanumeric() {
            slug.push(c.to_ascii_lowercase());
        } else if !slug.ends_with('-') && !slug.is_empty() {
            slug.push('-');
        }
    }
    let slug = slug.trim_end_matches('-');
    if slug.is_empty() {
        return None;
    }
    Some(format!("{}.{ext}", &slug[..slug.len().min(60)]))
}

fn context_dir(root: &Path, slug: &str) -> Result<PathBuf, String> {
    if !is_safe_slug(slug) {
        return Err("Not a project folder name".into());
    }
    let project = root.join("projects").join(slug);
    if !project.is_dir() {
        return Err(format!("No project called {slug}"));
    }
    Ok(project.join("context"))
}

/// Writes a context file (creating `context/` if needed) and returns its file name.
/// Written to a temporary file first, then renamed, so the app never reads half a file.
pub fn save_context(root: &Path, slug: &str, name: &str, text: &str) -> Result<String, String> {
    let dir = context_dir(root, slug)?;
    let file = context_file_name(name).ok_or("Give the file a name")?;
    if text.len() as u64 > CONTEXT_MAX_BYTES {
        return Err("That's too long for a context file (512 KB at most)".into());
    }
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let tmp = dir.join(format!(".{file}.tmp"));
    let mut body = text.replace("\r\n", "\n");
    if !body.ends_with('\n') {
        body.push('\n');
    }
    fs::write(&tmp, body).map_err(|e| e.to_string())?;
    fs::rename(&tmp, dir.join(&file)).map_err(|e| e.to_string())?;
    Ok(file)
}

/// Copies a text file dropped onto the app into the project's context folder.
pub fn import_context(root: &Path, slug: &str, source: &Path) -> Result<String, String> {
    if !has_context_ext(source) {
        return Err("Only .md and .txt files can be added as context".into());
    }
    let meta = fs::metadata(source).map_err(|e| e.to_string())?;
    if meta.len() > CONTEXT_MAX_BYTES {
        return Err("That file is too big for a context file (512 KB at most)".into());
    }
    let text = fs::read_to_string(source).map_err(|_| "That file isn't plain text".to_string())?;
    let name = source.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    save_context(root, slug, &name, &text)
}

/// Removes a context file by moving it into `context/.removed/`, so it can be recovered.
pub fn remove_context(root: &Path, slug: &str, file: &str) -> Result<(), String> {
    let dir = context_dir(root, slug)?;
    if context_file_name(file).as_deref() != Some(file) {
        return Err("Not a context file".into());
    }
    let from = dir.join(file);
    if !from.is_file() {
        return Err("That file is already gone".into());
    }
    let bin = dir.join(".removed");
    fs::create_dir_all(&bin).map_err(|e| e.to_string())?;
    let stamp = Local::now().format("%Y%m%d-%H%M%S");
    fs::rename(&from, bin.join(format!("{stamp}-{file}"))).map_err(|e| e.to_string())
}

fn list_images(dir: &Path) -> Vec<String> {
    const EXTS: [&str; 6] = ["png", "jpg", "jpeg", "gif", "webp", "svg"];
    let Ok(entries) = fs::read_dir(dir) else { return Vec::new() };
    let mut images: Vec<String> = entries
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| {
            p.extension()
                .and_then(|x| x.to_str())
                .is_some_and(|x| EXTS.contains(&x.to_lowercase().as_str()))
        })
        .map(|p| p.display().to_string())
        .collect();
    images.sort();
    images
}

pub fn parse_goals(text: &str) -> Vec<Goal> {
    text.lines()
        .filter_map(|line| {
            let line = line.trim_start();
            let rest = line.strip_prefix("- ").or_else(|| line.strip_prefix("* "))?;
            let (done, text) = if let Some(t) = rest.strip_prefix("[x]").or_else(|| rest.strip_prefix("[X]")) {
                (true, t)
            } else if let Some(t) = rest.strip_prefix("[ ]") {
                (false, t)
            } else {
                return None;
            };
            Some(Goal { text: text.trim().to_string(), done })
        })
        .collect()
}

fn estimate_progress(goals: &[Goal]) -> u8 {
    if goals.is_empty() {
        return 0;
    }
    let done = goals.iter().filter(|g| g.done).count();
    ((done * 100) / goals.len()) as u8
}

fn pick_engine(setting: Option<String>, projects: &[Project]) -> Option<String> {
    let runnable = |p: &&Project| matches!(p.status, Status::Active | Status::Paused);
    if let Some(slug) = setting {
        if projects.iter().filter(runnable).any(|p| p.slug == slug) {
            return Some(slug);
        }
    }
    projects
        .iter()
        .filter(|p| p.status == Status::Active)
        .max_by_key(|p| p.last_touched)
        .map(|p| p.slug.clone())
}

/// Front to back: engine, finished (oldest first, locked behind the engine),
/// active and paused carriages coupled by group, then ideas (newest at the very back).
fn order(projects: &[Project], engine: Option<&str>, groups: &[Group]) -> Vec<String> {
    let mut out: Vec<String> = engine.map(String::from).into_iter().collect();
    let rest: Vec<&Project> = projects.iter().filter(|p| Some(p.slug.as_str()) != engine).collect();

    let mut finished: Vec<&Project> = rest.iter().copied().filter(|p| p.status == Status::Finished).collect();
    finished.sort_by_key(|p| (p.finished.or(p.last_touched), p.slug.clone()));

    let group_rank: HashMap<&str, usize> = groups.iter().enumerate().map(|(i, g)| (g.key.as_str(), i)).collect();
    // The engine's group couples right behind the finished block, so its siblings stay close.
    let engine_group = engine.and_then(|e| projects.iter().find(|p| p.slug == e)).map(|p| p.group.as_str());
    let mut middle: Vec<&Project> = rest
        .iter()
        .copied()
        .filter(|p| matches!(p.status, Status::Active | Status::Paused))
        .collect();
    middle.sort_by_key(|p| {
        let rank = if Some(p.group.as_str()) == engine_group { 0 } else { 1 + group_rank.get(p.group.as_str()).copied().unwrap_or(usize::MAX - 1) };
        (rank, p.group.clone(), p.status == Status::Paused, p.started, p.slug.clone())
    });

    let mut ideas: Vec<&Project> = rest.iter().copied().filter(|p| p.status == Status::Idea).collect();
    ideas.sort_by_key(|p| (p.started.or(p.last_touched), p.slug.clone()));

    out.extend(finished.into_iter().chain(middle).chain(ideas).map(|p| p.slug.clone()));
    out
}

fn to_date(value: &toml::Value) -> Option<NaiveDate> {
    let text = match value {
        toml::Value::Datetime(dt) => dt.to_string(),
        toml::Value::String(s) => s.clone(),
        _ => return None,
    };
    NaiveDate::parse_from_str(text.get(..10)?, "%Y-%m-%d").ok()
}

fn first_heading(text: &str) -> Option<String> {
    let line = text.lines().find(|l| !l.trim().is_empty())?;
    line.trim().strip_prefix("# ").map(|h| h.trim().to_string())
}

/// Drops a leading `# Title` line; the app draws its own headings.
fn strip_title(text: &str) -> String {
    let trimmed = text.trim_start();
    let body = if trimmed.starts_with("# ") {
        trimmed.split_once('\n').map(|(_, rest)| rest).unwrap_or("")
    } else {
        trimmed
    };
    body.trim().to_string()
}

fn is_hex(c: &str) -> bool {
    let c = c.trim();
    c.len() == 7 && c.starts_with('#') && c[1..].chars().all(|ch| ch.is_ascii_hexdigit())
}

fn is_hidden(p: &Path) -> bool {
    p.file_name().is_some_and(|n| n.to_string_lossy().starts_with('.'))
}

fn rel(root: &Path, path: &Path) -> String {
    path.strip_prefix(root).unwrap_or(path).display().to_string()
}

fn short_err(err: &toml::de::Error) -> String {
    err.message().to_string()
}

fn title_case(slug: &str) -> String {
    slug.split(['-', '_', ' '])
        .filter(|w| !w.is_empty())
        .map(|w| {
            let mut c = w.chars();
            c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
        })
        .collect::<Vec<_>>()
        .join(" ")
}

fn sentence_case(text: &str) -> String {
    let mut c = text.trim().chars();
    c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
}

#[cfg(test)]
mod tests;
