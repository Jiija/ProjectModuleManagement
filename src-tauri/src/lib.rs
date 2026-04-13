use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::Manager;

const APP_FOLDER_NAME: &str = "IdealisGraphEditor";
const GRAPH_FOLDER_NAME: &str = "graphs";

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ContractModel {
    pub id: String,
    pub description: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ResourceModel {
    pub id: String,
    pub name: String,
    pub description: String,
    pub contracts: Vec<ContractModel>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct NodeSpacesModel {
    pub requirements: String,
    pub tasks: String,
    pub verification: String,
    pub state_transitions: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PositionModel {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct NodeModel {
    pub id: String,
    pub name: String,
    pub description: String,
    pub position: PositionModel,
    pub inputs: Vec<ResourceModel>,
    pub outputs: Vec<ResourceModel>,
    pub spaces: NodeSpacesModel,
    pub internal_graph_id: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct EdgeModel {
    pub id: String,
    pub source_node_id: String,
    pub target_node_id: String,
    pub source_resource_id: String,
    pub target_resource_id: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GraphModel {
    pub id: String,
    pub name: String,
    pub nodes: Vec<NodeModel>,
    pub edges: Vec<EdgeModel>,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GraphSummary {
    pub id: String,
    pub name: String,
    pub updated_at: String,
}

fn storage_root(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    /*
    let documents = app
        .path()
        .document_dir()
        .map_err(|e| format!("failed to resolve Documents folder: {e}"))?;

    let target = documents.join(APP_FOLDER_NAME).join(GRAPH_FOLDER_NAME);
    fs::create_dir_all(&target).map_err(|e| format!("failed to create storage folder: {e}"))?;
    Ok(target)
}
*/
    let base = app
        .path()
        .app_data_dir()
        .or_else(|_| app.path().app_local_data_dir())
        .or_else(|_| app.path().home_dir().map(|p| p.join(APP_FOLDER_NAME)))
        .map_err(|e| format!("failed to resolve storage folder: {e}"))?;

    let target = base.join(GRAPH_FOLDER_NAME);
    fs::create_dir_all(&target).map_err(|e| format!("failed to create storage folder: {e}"))?;
    Ok(target)
}

fn graph_path(app: &tauri::AppHandle, graph_id: &str) -> Result<PathBuf, String> {
    Ok(storage_root(app)?.join(format!("{graph_id}.json")))
}

#[tauri::command]
fn get_storage_folder(app: tauri::AppHandle) -> Result<String, String> {
    Ok(storage_root(&app)?.display().to_string())
}

#[tauri::command]
fn load_graph(app: tauri::AppHandle, graph_id: String) -> Result<Option<GraphModel>, String> {
    let path = graph_path(&app, &graph_id)?;
    if !path.exists() {
        return Ok(None);
    }

    let content = fs::read_to_string(&path).map_err(|e| format!("failed to read graph file: {e}"))?;
    let graph = serde_json::from_str::<GraphModel>(&content)
        .map_err(|e| format!("failed to parse graph JSON: {e}"))?;

    Ok(Some(graph))
}

#[tauri::command]
fn save_graph(app: tauri::AppHandle, graph: GraphModel) -> Result<(), String> {
    let path = graph_path(&app, &graph.id)?;
    let content = serde_json::to_string_pretty(&graph)
        .map_err(|e| format!("failed to serialize graph JSON: {e}"))?;

    fs::write(&path, content).map_err(|e| format!("failed to write graph file: {e}"))?;
    Ok(())
}

#[tauri::command]
fn list_graphs(app: tauri::AppHandle) -> Result<Vec<GraphSummary>, String> {
    let root = storage_root(&app)?;
    let mut graphs: Vec<GraphSummary> = Vec::new();

    let entries = fs::read_dir(&root).map_err(|e| format!("failed to read storage folder: {e}"))?;

    for entry in entries {
        let entry = entry.map_err(|e| format!("failed to read folder entry: {e}"))?;
        let path = entry.path();

        if path.extension().and_then(|ext| ext.to_str()) != Some("json") {
            continue;
        }

        let content = fs::read_to_string(&path)
            .map_err(|e| format!("failed to read graph file: {e}"))?;

        if let Ok(graph) = serde_json::from_str::<GraphModel>(&content) {
            graphs.push(GraphSummary {
                id: graph.id,
                name: graph.name,
                updated_at: graph.updated_at,
            });
        }
    }

    graphs.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    Ok(graphs)
}

#[tauri::command]
fn delete_graph(app: tauri::AppHandle, graph_id: String) -> Result<(), String> {
    let path = graph_path(&app, &graph_id)?;
    if path.exists() {
        fs::remove_file(&path).map_err(|e| format!("failed to delete graph file: {e}"))?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_storage_folder,
            load_graph,
            save_graph,
            list_graphs,
            delete_graph
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
