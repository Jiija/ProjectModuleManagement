use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::Manager;

// The document schema lives in TypeScript. Rust stores modules as opaque JSON so
// that adding a field on the frontend cannot be silently dropped on save, and
// only reads the few fields it needs to address and list files.

const APP_FOLDER_NAME: &str = "GraphEditor";
/// On-disk folder name, kept as "graphs" so existing installs are unaffected.
const MODULE_FOLDER_NAME: &str = "graphs";
const MAX_MODULE_ID_LEN: usize = 128;

/// Storage locations used by earlier builds, migrated from on first run.
const LEGACY_IDENTIFIERS: [&str; 1] = ["com.idealis.graph-editor"];
const LEGACY_APP_FOLDER_NAMES: [&str; 1] = ["IdealisGraphEditor"];

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ModuleSummary {
    pub id: String,
    pub name: String,
    pub updated_at: String,
}

/// Listing reads only these three fields, which will never change, so the
/// listing path never depends on the document schema.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ModuleHeader {
    id: String,
    #[serde(default)]
    name: String,
    #[serde(default)]
    updated_at: String,
}

fn storage_root(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .or_else(|_| app.path().app_local_data_dir())
        .or_else(|_| app.path().home_dir().map(|p| p.join(APP_FOLDER_NAME)))
        .map_err(|e| format!("failed to resolve storage folder: {e}"))?;

    let target = base.join(MODULE_FOLDER_NAME);
    fs::create_dir_all(&target).map_err(|e| format!("failed to create storage folder: {e}"))?;
    Ok(target)
}

/// Module ids become file names, so anything that could escape the storage
/// folder or produce an unusable path is rejected.
fn validate_module_id(module_id: &str) -> Result<(), String> {
    let is_valid = !module_id.is_empty()
        && module_id.len() <= MAX_MODULE_ID_LEN
        && module_id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');

    if is_valid {
        Ok(())
    } else {
        Err(format!("invalid module id: {module_id}"))
    }
}

fn module_path(app: &tauri::AppHandle, module_id: &str) -> Result<PathBuf, String> {
    validate_module_id(module_id)?;
    Ok(storage_root(app)?.join(format!("{module_id}.json")))
}

fn is_json_file(path: &Path) -> bool {
    path.extension().and_then(|ext| ext.to_str()) == Some("json")
}

fn module_id_of(document: &Value) -> Result<String, String> {
    document
        .get("id")
        .and_then(Value::as_str)
        .filter(|id| !id.is_empty())
        .map(str::to_owned)
        .ok_or_else(|| "document is missing a string id".to_string())
}

/// A file whose id was lost stays addressable by the name it was loaded under.
fn backfill_module_id(mut document: Value, module_id: &str) -> Value {
    let needs_id = document
        .get("id")
        .and_then(Value::as_str)
        .is_none_or(str::is_empty);

    if needs_id {
        if let Some(object) = document.as_object_mut() {
            object.insert("id".to_owned(), Value::String(module_id.to_owned()));
        }
    }

    document
}

#[tauri::command]
fn get_storage_folder(app: tauri::AppHandle) -> Result<String, String> {
    Ok(storage_root(&app)?.display().to_string())
}

#[tauri::command]
fn reveal_storage_folder(app: tauri::AppHandle) -> Result<(), String> {
    let path = storage_root(&app)?;

    let program = if cfg!(target_os = "windows") {
        "explorer"
    } else if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    };

    std::process::Command::new(program)
        .arg(&path)
        .spawn()
        .map_err(|e| format!("failed to open storage folder: {e}"))?;

    Ok(())
}

#[tauri::command]
fn load_module(app: tauri::AppHandle, module_id: String) -> Result<Option<Value>, String> {
    let path = module_path(&app, &module_id)?;
    if !path.exists() {
        return Ok(None);
    }

    let content =
        fs::read_to_string(&path).map_err(|e| format!("failed to read module file: {e}"))?;
    let document = serde_json::from_str::<Value>(&content)
        .map_err(|e| format!("failed to parse module JSON: {e}"))?;

    Ok(Some(backfill_module_id(document, &module_id)))
}

#[tauri::command]
fn save_module(app: tauri::AppHandle, module: Value) -> Result<(), String> {
    let module_id = module_id_of(&module)?;
    let path = module_path(&app, &module_id)?;

    let content = serde_json::to_string_pretty(&module)
        .map_err(|e| format!("failed to serialize module JSON: {e}"))?;

    // Write-then-rename so an interrupted save cannot truncate an existing file.
    let temp_path = path.with_extension("json.tmp");
    fs::write(&temp_path, content).map_err(|e| format!("failed to write module file: {e}"))?;
    fs::rename(&temp_path, &path).map_err(|e| format!("failed to commit module file: {e}"))?;

    Ok(())
}

#[tauri::command]
fn list_modules(app: tauri::AppHandle) -> Result<Vec<ModuleSummary>, String> {
    let root = storage_root(&app)?;
    let mut modules: Vec<ModuleSummary> = Vec::new();

    let entries = fs::read_dir(&root).map_err(|e| format!("failed to read storage folder: {e}"))?;

    for entry in entries.flatten() {
        let path = entry.path();
        if !is_json_file(&path) {
            continue;
        }

        // A single unreadable or malformed file should not break the listing.
        let Ok(content) = fs::read_to_string(&path) else {
            continue;
        };

        if let Ok(header) = serde_json::from_str::<ModuleHeader>(&content) {
            if header.id.is_empty() {
                continue;
            }

            modules.push(ModuleSummary {
                id: header.id,
                name: header.name,
                updated_at: header.updated_at,
            });
        }
    }

    modules.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    Ok(modules)
}

/// Full documents for the library, the usage index, and aggregation, which all
/// need to see every module at once.
#[tauri::command]
fn load_all_modules(app: tauri::AppHandle) -> Result<Vec<Value>, String> {
    let root = storage_root(&app)?;
    let mut documents: Vec<Value> = Vec::new();

    let entries = fs::read_dir(&root).map_err(|e| format!("failed to read storage folder: {e}"))?;

    for entry in entries.flatten() {
        let path = entry.path();
        if !is_json_file(&path) {
            continue;
        }

        let Ok(content) = fs::read_to_string(&path) else {
            continue;
        };

        let Ok(document) = serde_json::from_str::<Value>(&content) else {
            continue;
        };

        if module_id_of(&document).is_ok() {
            documents.push(document);
        }
    }

    Ok(documents)
}

#[tauri::command]
fn delete_module(app: tauri::AppHandle, module_id: String) -> Result<(), String> {
    let path = module_path(&app, &module_id)?;
    if path.exists() {
        fs::remove_file(&path).map_err(|e| format!("failed to delete module file: {e}"))?;
    }
    Ok(())
}

fn contains_module_files(folder: &Path) -> bool {
    let Ok(entries) = fs::read_dir(folder) else {
        return false;
    };

    entries.flatten().any(|entry| is_json_file(&entry.path()))
}

/// Best-effort copy of modules written under a previous bundle identifier or app
/// folder name. Only runs while the current folder is still empty, and never
/// fails startup.
fn migrate_legacy_storage(app: &tauri::AppHandle) -> Result<(), String> {
    let target = storage_root(app)?;
    if contains_module_files(&target) {
        return Ok(());
    }

    let mut candidates: Vec<PathBuf> = Vec::new();

    if let Some(data_root) = target.parent().and_then(|identifier| identifier.parent()) {
        for identifier in LEGACY_IDENTIFIERS {
            candidates.push(data_root.join(identifier).join(MODULE_FOLDER_NAME));
        }
    }

    if let Ok(home) = app.path().home_dir() {
        for folder in LEGACY_APP_FOLDER_NAMES {
            candidates.push(home.join(folder).join(MODULE_FOLDER_NAME));
        }
    }

    for source in candidates {
        if source == target || !contains_module_files(&source) {
            continue;
        }

        let Ok(entries) = fs::read_dir(&source) else {
            continue;
        };

        for entry in entries.flatten() {
            let path = entry.path();
            if !is_json_file(&path) {
                continue;
            }

            if let Some(file_name) = path.file_name() {
                let _ = fs::copy(&path, target.join(file_name));
            }
        }

        break;
    }

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            if let Err(error) = migrate_legacy_storage(app.handle()) {
                eprintln!("legacy storage migration skipped: {error}");
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_storage_folder,
            reveal_storage_folder,
            load_module,
            save_module,
            list_modules,
            load_all_modules,
            delete_module
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_ordinary_module_ids() {
        assert!(validate_module_id("main").is_ok());
        assert!(validate_module_id("6f1a2b3c-4d5e-4f60-8a9b-0c1d2e3f4a5b").is_ok());
        assert!(validate_module_id("my_module-2").is_ok());
    }

    #[test]
    fn rejects_ids_that_escape_the_storage_folder() {
        assert!(validate_module_id("../secrets").is_err());
        assert!(validate_module_id("nested/module").is_err());
        assert!(validate_module_id("").is_err());
        assert!(validate_module_id(&"a".repeat(MAX_MODULE_ID_LEN + 1)).is_err());
    }

    #[test]
    fn reads_the_id_needed_to_address_a_file() {
        let document: Value = serde_json::from_str(r#"{"id":"main"}"#).unwrap();
        assert_eq!(module_id_of(&document).unwrap(), "main");

        assert!(module_id_of(&serde_json::json!({})).is_err());
        assert!(module_id_of(&serde_json::json!({ "id": "" })).is_err());
        assert!(module_id_of(&serde_json::json!({ "id": 7 })).is_err());
    }

    #[test]
    fn backfills_only_a_missing_id() {
        let named = backfill_module_id(serde_json::json!({ "id": "kept" }), "fallback");
        assert_eq!(named["id"], "kept");

        let unnamed = backfill_module_id(serde_json::json!({ "name": "No id" }), "fallback");
        assert_eq!(unnamed["id"], "fallback");
    }

    #[test]
    fn preserves_fields_the_backend_does_not_know_about() {
        let stored = r#"{"id":"main","signature":{"inputs":[]},"futureField":42}"#;
        let document: Value = serde_json::from_str(stored).unwrap();

        let written = serde_json::to_string(&backfill_module_id(document, "main")).unwrap();
        let reloaded: Value = serde_json::from_str(&written).unwrap();

        assert_eq!(reloaded["futureField"], 42);
        assert_eq!(reloaded["signature"]["inputs"], serde_json::json!([]));
    }
}
