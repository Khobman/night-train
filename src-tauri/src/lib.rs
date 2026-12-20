//! The Mac app shell: finds the Night Train folder, watches it, and hands the
//! parsed train to the web view whenever a file changes.

use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;

use notify_debouncer_mini::notify::{RecommendedWatcher, RecursiveMode};
use notify_debouncer_mini::{new_debouncer, DebounceEventResult, Debouncer};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_opener::OpenerExt;

struct Root(PathBuf);

/// Kept in app state so the watcher lives as long as the app.
struct Watcher(#[allow(dead_code)] Mutex<Debouncer<RecommendedWatcher>>);

#[tauri::command]
fn get_train(root: State<Root>) -> train_core::Train {
    train_core::load(&root.0)
}

/// Opens the Night Train folder, or one project's folder, in Finder.
#[tauri::command]
fn open_folder(app: AppHandle, root: State<Root>, slug: Option<String>) -> Result<(), String> {
    let path = match slug {
        Some(slug) if is_safe_slug(&slug) => root.0.join("projects").join(slug),
        Some(_) => return Err("Not a project folder name".into()),
        None => root.0.clone(),
    };
    app.opener()
        .open_path(path.display().to_string(), None::<&str>)
        .map_err(|e| e.to_string())
}

/// Opens a project link in the default browser. Only web links.
#[tauri::command]
fn open_link(app: AppHandle, url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("Only web links can be opened".into());
    }
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}

fn is_safe_slug(slug: &str) -> bool {
    !slug.is_empty()
        && !slug.starts_with('.')
        && slug.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let home = app.path().home_dir()?;
            let root = train_core::default_root(&home);
            if let Err(err) = train_core::seed_if_missing(&root) {
                eprintln!("Could not create {}: {err}", root.display());
            }
            // Project images are shown through the asset protocol, limited to this folder.
            app.asset_protocol_scope().allow_directory(&root, true)?;

            let handle = app.handle().clone();
            let mut debouncer = new_debouncer(Duration::from_millis(350), move |res: DebounceEventResult| {
                if res.is_ok() {
                    let _ = handle.emit("train-changed", ());
                }
            })?;
            if root.exists() {
                debouncer.watcher().watch(&root, RecursiveMode::Recursive)?;
            }
            app.manage(Watcher(Mutex::new(debouncer)));
            app.manage(Root(root));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![get_train, open_folder, open_link])
        .run(tauri::generate_context!())
        .expect("error while running Night Train");
}
