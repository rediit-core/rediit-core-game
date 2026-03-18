use axum::{
    extract::{Path, State},
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, RwLock};

#[derive(Serialize, Deserialize, Clone)]
struct Player {
    address: String,
    score: u64,
    inventory: Vec<String>,
    last_login: u64,
}

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
    version: &'static str,
}

#[derive(Deserialize)]
struct ScoreSubmission {
    address: String,
    score: u64,
}

#[derive(Deserialize)]
struct QuestSubmission {
    address: String,
    quest_id: String,
}

#[derive(Serialize, Clone)]
struct GameItem {
    id: String,
    name: String,
    price: u64,
}

struct GlobalState {
    players: HashMap<String, Player>,
    items: Vec<GameItem>,
}

type AppState = Arc<RwLock<GlobalState>>;

#[tokio::main]
async fn main() {
    let state: AppState = Arc::new(RwLock::new(GlobalState {
        players: HashMap::new(),
        items: vec![
            GameItem { id: "sword".to_string(), name: "Iron Sword".to_string(), price: 50 },
            GameItem { id: "shield".to_string(), name: "Wooden Shield".to_string(), price: 30 },
            GameItem { id: "potion".to_string(), name: "Health Potion".to_string(), price: 10 },
        ],
    }));

    let app = Router::new()
        .route("/health", get(health_check))
        .route("/player/:address", get(get_player))
        .route("/items", get(list_items))
        .route("/submit_score", post(submit_score))
        .route("/quest/complete", post(complete_quest))
        .route("/buy/:address/:item_id", post(buy_item))
        .route("/verify_onchain/:address", get(verify_onchain))
        .with_state(state);

    let addr = SocketAddr::from(([127, 0, 0, 1], 3000));
    println!("rediit core game server listening on {}", addr);
    
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}

async fn health_check() -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok",
        version: "0.1.0-alpha",
    })
}

async fn get_player(
    Path(address): Path<String>,
    State(state): State<AppState>,
) -> Json<Option<Player>> {
    let state = state.read().unwrap();
    Json(state.players.get(&address).cloned())
}

async fn list_items(State(state): State<AppState>) -> Json<Vec<GameItem>> {
    let state = state.read().unwrap();
    Json(state.items.clone())
}

async fn submit_score(
    State(state): State<AppState>,
    Json(payload): Json<ScoreSubmission>,
) -> Json<Player> {
    let mut state = state.write().unwrap();
    let player = state.players.entry(payload.address.clone()).or_insert(Player {
        address: payload.address.clone(),
        score: 0,
        inventory: vec![],
        last_login: 0,
    });
    
    if payload.score > player.score {
        player.score = payload.score;
    }
    
    Json(player.clone())
}

async fn complete_quest(
    State(state): State<AppState>,
    Json(payload): Json<QuestSubmission>,
) -> Json<serde_json::Value> {
    let mut state = state.write().unwrap();
    let player = state.players.entry(payload.address.clone()).or_insert(Player {
        address: payload.address.clone(),
        score: 0,
        inventory: vec![],
        last_login: 0,
    });
    
    player.score += 20; // Reward for quest
    
    Json(serde_json::json!({
        "status": "success",
        "reward": 20,
        "player": player.clone()
    }))
}

async fn buy_item(
    Path((address, item_id)): Path<(String, String)>,
    State(state): State<AppState>,
) -> Json<serde_json::Value> {
    let mut state = state.write().unwrap();
    
    // Check if item exists
    let item_exists = state.items.iter().any(|i| i.id == item_id);
    if !item_exists {
        return Json(serde_json::json!({"status": "error", "message": "Item not found"}));
    }

    let player = state.players.entry(address.clone()).or_insert(Player {
        address: address.clone(),
        score: 0,
        inventory: vec![],
        last_login: 0,
    });
    
    player.inventory.push(item_id);
    
    Json(serde_json::json!({
        "status": "success",
        "player": player.clone()
    }))
}

async fn verify_onchain(Path(address): Path<String>) -> Json<serde_json::Value> {
    println!("Verifying on-chain state for {}", address);
    Json(serde_json::json!({
        "address": address,
        "verified": false,
        "message": "Blockchain indexing in progress"
    }))
}
