use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
#[cfg(desktop)]
use tauri::{Emitter, Manager};
use tauri::State;

const SUPPORTED_EXTS: &[&str] = &["pdf", "epub", "docx", "pptx"];

struct PendingFiles(Mutex<Vec<String>>);

#[derive(Serialize)]
struct LocalFilePayload {
    file_name: String,
    mime_type: String,
    bytes: Vec<u8>,
}

fn is_supported_file(path: &Path) -> bool {
    path.is_file()
        && path
            .extension()
            .and_then(|e| e.to_str())
            .map(|ext| SUPPORTED_EXTS.contains(&ext.to_ascii_lowercase().as_str()))
            .unwrap_or(false)
}

fn extract_supported_paths(args: impl IntoIterator<Item = String>) -> Vec<String> {
    args.into_iter()
        .skip(1)
        .filter_map(|arg| {
            let p = PathBuf::from(&arg);
            if is_supported_file(&p) {
                Some(arg)
            } else {
                None
            }
        })
        .collect()
}

fn mime_for_ext(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .as_deref()
    {
        Some("pdf") => "application/pdf",
        Some("epub") => "application/epub+zip",
        Some("docx") => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        Some("pptx") => "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        _ => "application/octet-stream",
    }
}

#[tauri::command]
fn take_pending_files(pending: State<'_, PendingFiles>) -> Vec<String> {
    let mut guard = pending.0.lock().unwrap_or_else(|e| e.into_inner());
    guard.drain(..).collect()
}

#[tauri::command]
fn read_local_file(path: String) -> Result<LocalFilePayload, String> {
    let p = PathBuf::from(&path);
    if !is_supported_file(&p) {
        return Err(format!("Unsupported file type: {path}"));
    }
    let file_name = p
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("document")
        .to_string();
    let bytes = fs::read(&p).map_err(|e| format!("Failed to read {path}: {e}"))?;
    Ok(LocalFilePayload {
        file_name,
        mime_type: mime_for_ext(&p).to_string(),
        bytes,
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_files = extract_supported_paths(std::env::args());

    let builder = tauri::Builder::default()
        .manage(PendingFiles(Mutex::new(initial_files)));

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
        let paths = extract_supported_paths(args);
        if !paths.is_empty() {
            if let Some(pending) = app.try_state::<PendingFiles>() {
                let mut guard = pending.0.lock().unwrap_or_else(|e| e.into_inner());
                guard.extend(paths.clone());
            }
            let _ = app.emit("open-files", paths);
        }
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.unminimize();
            let _ = win.set_focus();
        }
    }));

    builder
        .invoke_handler(tauri::generate_handler![take_pending_files, read_local_file])
        .run(tauri::generate_context!())
        .expect("error while running Reading Room");
}
