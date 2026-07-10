mod auth;

use auth::{AuthError, AuthStore};
use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, RwLock};
use tower_http::cors::{Any, CorsLayer};

#[derive(Serialize, Deserialize, Clone)]
struct Player {
    address: String,
    score: u64,
    rewards: u64,
    inventory: Vec<String>,
    last_login: u64,
}

impl Player {
    fn new(address: String) -> Self {
        Player { address, score: 0, rewards: 0, inventory: vec![], last_login: 0 }
    }
}

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
    version: &'static str,
}

/// The acting address is derived from the bearer token, never from the body.
#[derive(Deserialize)]
struct ScoreSubmission {
    score: u64,
}

#[derive(Deserialize)]
struct QuestSubmission {
    #[allow(dead_code)]
    quest_id: String,
}

#[derive(Deserialize)]
struct VerifyRequest {
    address: String,
    nonce: String,
    signature: String,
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
    auth: AuthStore,
}

type AppState = Arc<RwLock<GlobalState>>;
type ApiError = (StatusCode, Json<serde_json::Value>);

fn err(status: StatusCode, message: &str) -> ApiError {
    (status, Json(serde_json::json!({ "status": "error", "message": message })))
}

/// Never leak which part of the credential failed; a caller learns only that it
/// was rejected. The distinction is preserved server-side for logging.
fn auth_error(e: AuthError) -> ApiError {
    match e {
        AuthError::MalformedAddress => err(StatusCode::BAD_REQUEST, "Malformed Stellar address"),
        AuthError::MalformedSignature => err(StatusCode::BAD_REQUEST, "Malformed signature"),
        _ => err(StatusCode::UNAUTHORIZED, "Unauthorized"),
    }
}

fn bearer(headers: &HeaderMap) -> Option<String> {
    headers
        .get(axum::http::header::AUTHORIZATION)?
        .to_str()
        .ok()?
        .strip_prefix("Bearer ")
        .map(str::to_owned)
}

/// Resolve the caller's address from their session token. Every mutating route
/// goes through here; there is no path by which a client names its own address.
fn authed(headers: &HeaderMap, state: &AppState) -> Result<String, ApiError> {
    let token = bearer(headers).ok_or_else(|| err(StatusCode::UNAUTHORIZED, "Missing bearer token"))?;
    let guard = state.read().unwrap();
    guard.auth.address_for_token(&token).map_err(auth_error)
}

fn initial_state() -> AppState {
    Arc::new(RwLock::new(GlobalState {
        players: HashMap::new(),
        items: vec![
            GameItem { id: "sword".to_string(), name: "Iron Sword".to_string(), price: 50 },
            GameItem { id: "shield".to_string(), name: "Wooden Shield".to_string(), price: 30 },
            GameItem { id: "potion".to_string(), name: "Health Potion".to_string(), price: 10 },
        ],
        auth: AuthStore::default(),
    }))
}

fn build_router(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health_check))
        .route("/player/:address", get(get_player))
        .route("/items", get(list_items))
        .route("/auth/challenge/:address", get(auth_challenge))
        .route("/auth/verify", post(auth_verify))
        .route("/auth/logout", post(auth_logout))
        // Authenticated. The address is taken from the session, so it is absent
        // from every path and body below.
        .route("/submit_score", post(submit_score))
        .route("/quest/complete", post(complete_quest))
        .route("/buy/:item_id", post(buy_item))
        .route("/verify_onchain/:address", get(verify_onchain))
        .layer(CorsLayer::new().allow_origin(Any).allow_methods(Any).allow_headers(Any))
        .with_state(state)
}

#[tokio::main]
async fn main() {
    let app = build_router(initial_state());

    let addr = SocketAddr::from(([127, 0, 0, 1], 3000));
    println!("rediit core game server listening on {}", addr);
    println!(
        "WARNING: players, balances, inventories and sessions are held in memory only. \
         Everything is lost on restart. Do not run this against real value."
    );

    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}

async fn health_check() -> Json<HealthResponse> {
    Json(HealthResponse { status: "ok", version: "0.1.0-alpha" })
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

// ---- authentication ----

async fn auth_challenge(
    Path(address): Path<String>,
    State(state): State<AppState>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let mut guard = state.write().unwrap();
    let nonce = guard.auth.issue_challenge(&address).map_err(auth_error)?;
    Ok(Json(serde_json::json!({
        "nonce": nonce,
        "expires_in": auth::CHALLENGE_TTL_SECS,
    })))
}

async fn auth_verify(
    State(state): State<AppState>,
    Json(payload): Json<VerifyRequest>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let mut guard = state.write().unwrap();
    let token = guard
        .auth
        .verify_challenge(&payload.address, &payload.nonce, &payload.signature)
        .map_err(auth_error)?;

    // First authenticated sight of an address creates its record.
    guard
        .players
        .entry(payload.address.clone())
        .or_insert_with(|| Player::new(payload.address.clone()));

    Ok(Json(serde_json::json!({
        "token": token,
        "address": payload.address,
        "expires_in": auth::SESSION_TTL_SECS,
    })))
}

async fn auth_logout(
    headers: HeaderMap,
    State(state): State<AppState>,
) -> Result<Json<serde_json::Value>, ApiError> {
    if let Some(token) = bearer(&headers) {
        state.write().unwrap().auth.revoke(&token);
    }
    Ok(Json(serde_json::json!({ "status": "success" })))
}

// ---- authenticated mutations ----

async fn submit_score(
    headers: HeaderMap,
    State(state): State<AppState>,
    Json(payload): Json<ScoreSubmission>,
) -> Result<Json<Player>, ApiError> {
    let address = authed(&headers, &state)?;
    let mut guard = state.write().unwrap();
    let player = guard.players.entry(address.clone()).or_insert_with(|| Player::new(address));

    if payload.score > player.score {
        player.score = payload.score;
    }
    Ok(Json(player.clone()))
}

async fn complete_quest(
    headers: HeaderMap,
    State(state): State<AppState>,
    Json(_payload): Json<QuestSubmission>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let address = authed(&headers, &state)?;
    let mut guard = state.write().unwrap();
    let player = guard.players.entry(address.clone()).or_insert_with(|| Player::new(address));

    // Credits `rewards`, the shop's currency. This previously incremented
    // `score` despite the "Reward for quest" comment, which meant `rewards`
    // could never rise above zero and nothing in the shop was ever affordable.
    player.rewards += 20;

    Ok(Json(serde_json::json!({
        "status": "success",
        "reward": 20,
        "player": player.clone(),
    })))
}

async fn buy_item(
    headers: HeaderMap,
    Path(item_id): Path<String>,
    State(state): State<AppState>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let address = authed(&headers, &state)?;

    // One write lock spans the balance check and the debit, so two concurrent
    // purchases cannot both observe a sufficient balance and both succeed.
    let mut guard = state.write().unwrap();

    let price = guard
        .items
        .iter()
        .find(|i| i.id == item_id)
        .map(|i| i.price)
        .ok_or_else(|| err(StatusCode::NOT_FOUND, "Item not found"))?;

    let player = guard.players.entry(address.clone()).or_insert_with(|| Player::new(address));

    if player.rewards < price {
        return Err(err(StatusCode::PAYMENT_REQUIRED, "Insufficient rewards"));
    }

    player.rewards -= price;
    player.inventory.push(item_id);

    Ok(Json(serde_json::json!({ "status": "success", "player": player.clone() })))
}

async fn verify_onchain(Path(address): Path<String>) -> Json<serde_json::Value> {
    println!("Verifying on-chain state for {}", address);
    Json(serde_json::json!({
        "address": address,
        "verified": false,
        "message": "Blockchain indexing in progress",
    }))
}

#[cfg(test)]
mod http_tests {
    use super::*;
    use axum::body::Body;
    use axum::http::Request;
    use base64::Engine;
    use ed25519_dalek::{Signer, SigningKey};
    use http_body_util::BodyExt;
    use rand::rngs::OsRng;
    use tower::ServiceExt;

    fn wallet() -> (SigningKey, String) {
        let k = SigningKey::generate(&mut OsRng);
        let addr = stellar_strkey::ed25519::PublicKey(k.verifying_key().to_bytes()).to_string();
        (k, addr.as_str().to_string())
    }

    async fn send(state: &AppState, req: Request<Body>) -> (StatusCode, serde_json::Value) {
        let res = build_router(state.clone()).oneshot(req).await.unwrap();
        let status = res.status();
        let bytes = res.into_body().collect().await.unwrap().to_bytes();
        let json = serde_json::from_slice(&bytes).unwrap_or(serde_json::Value::Null);
        (status, json)
    }

    fn post(uri: &str, token: Option<&str>, body: serde_json::Value) -> Request<Body> {
        let mut b = Request::builder().method("POST").uri(uri).header("content-type", "application/json");
        if let Some(t) = token {
            b = b.header("authorization", format!("Bearer {}", t));
        }
        b.body(Body::from(body.to_string())).unwrap()
    }

    /// Full challenge -> sign -> token handshake against the real router.
    async fn login(state: &AppState, key: &SigningKey, address: &str) -> String {
        let (st, ch) = send(state, Request::builder()
            .uri(format!("/auth/challenge/{}", address)).body(Body::empty()).unwrap()).await;
        assert_eq!(st, StatusCode::OK);
        let nonce = ch["nonce"].as_str().unwrap().to_string();
        let sig = base64::engine::general_purpose::STANDARD.encode(key.sign(nonce.as_bytes()).to_bytes());

        let (st, out) = send(state, post("/auth/verify", None,
            serde_json::json!({"address": address, "nonce": nonce, "signature": sig}))).await;
        assert_eq!(st, StatusCode::OK, "handshake failed: {out}");
        out["token"].as_str().unwrap().to_string()
    }

    async fn grant_rewards(state: &AppState, token: &str, times: usize) {
        for _ in 0..times {
            let (st, _) = send(state, post("/quest/complete", Some(token), serde_json::json!({"quest_id": "q"}))).await;
            assert_eq!(st, StatusCode::OK);
        }
    }

    #[tokio::test]
    async fn buying_without_a_token_is_rejected() {
        let state = initial_state();
        let (st, _) = send(&state, post("/buy/sword", None, serde_json::json!({}))).await;
        assert_eq!(st, StatusCode::UNAUTHORIZED, "an unauthenticated purchase must not succeed");
    }

    #[tokio::test]
    async fn buying_with_a_forged_token_is_rejected() {
        let state = initial_state();
        let (st, _) = send(&state, post("/buy/sword", Some("deadbeef"), serde_json::json!({}))).await;
        assert_eq!(st, StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn scoring_without_a_token_is_rejected() {
        let state = initial_state();
        let (st, _) = send(&state, post("/submit_score", None, serde_json::json!({"score": 999999999}))).await;
        assert_eq!(st, StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn a_challenge_for_a_non_stellar_address_is_refused() {
        let state = initial_state();
        let (st, _) = send(&state, Request::builder()
            .uri("/auth/challenge/GC_DEMO_PLAYER_REDIIT_CORE").body(Body::empty()).unwrap()).await;
        assert_eq!(st, StatusCode::BAD_REQUEST);
    }

    #[tokio::test]
    async fn buying_with_insufficient_rewards_changes_nothing() {
        let state = initial_state();
        let (key, addr) = wallet();
        let token = login(&state, &key, &addr).await;

        let (st, body) = send(&state, post("/buy/sword", Some(&token), serde_json::json!({}))).await;
        assert_eq!(st, StatusCode::PAYMENT_REQUIRED, "sword costs 50, player has 0: {body}");

        let guard = state.read().unwrap();
        let p = guard.players.get(&addr).unwrap();
        assert_eq!(p.rewards, 0);
        assert!(p.inventory.is_empty(), "a rejected purchase must not grant the item");
    }

    #[tokio::test]
    async fn a_funded_purchase_debits_the_price_exactly_once() {
        let state = initial_state();
        let (key, addr) = wallet();
        let token = login(&state, &key, &addr).await;
        grant_rewards(&state, &token, 3).await; // 60 rewards

        let (st, _) = send(&state, post("/buy/sword", Some(&token), serde_json::json!({}))).await;
        assert_eq!(st, StatusCode::OK);

        let guard = state.read().unwrap();
        let p = guard.players.get(&addr).unwrap();
        assert_eq!(p.rewards, 10, "60 - 50");
        assert_eq!(p.inventory, vec!["sword".to_string()]);
    }

    #[tokio::test]
    async fn rewards_cannot_be_spent_twice() {
        let state = initial_state();
        let (key, addr) = wallet();
        let token = login(&state, &key, &addr).await;
        grant_rewards(&state, &token, 3).await; // 60

        let (first, _) = send(&state, post("/buy/sword", Some(&token), serde_json::json!({}))).await;
        let (second, _) = send(&state, post("/buy/sword", Some(&token), serde_json::json!({}))).await;
        assert_eq!(first, StatusCode::OK);
        assert_eq!(second, StatusCode::PAYMENT_REQUIRED, "only 10 rewards remain");

        let guard = state.read().unwrap();
        assert_eq!(guard.players.get(&addr).unwrap().inventory.len(), 1);
    }

    #[tokio::test]
    async fn a_session_for_one_wallet_cannot_act_for_another() {
        let state = initial_state();
        let (key_a, addr_a) = wallet();
        let (_, addr_b) = wallet();
        let token_a = login(&state, &key_a, &addr_a).await;

        grant_rewards(&state, &token_a, 3).await;
        let (st, _) = send(&state, post("/buy/sword", Some(&token_a), serde_json::json!({}))).await;
        assert_eq!(st, StatusCode::OK);

        // The purchase landed on A. B, whom the attacker named, is untouched --
        // there is no longer any field in which to name B at all.
        let guard = state.read().unwrap();
        assert!(guard.players.get(&addr_a).unwrap().inventory.contains(&"sword".to_string()));
        assert!(guard.players.get(&addr_b).is_none());
    }

    #[tokio::test]
    async fn buying_an_unknown_item_is_a_404() {
        let state = initial_state();
        let (key, addr) = wallet();
        let token = login(&state, &key, &addr).await;
        grant_rewards(&state, &token, 3).await;

        let (st, _) = send(&state, post("/buy/excalibur", Some(&token), serde_json::json!({}))).await;
        assert_eq!(st, StatusCode::NOT_FOUND);
        assert_eq!(state.read().unwrap().players.get(&addr).unwrap().rewards, 60, "no debit on 404");
    }

    #[tokio::test]
    async fn logout_invalidates_the_session() {
        let state = initial_state();
        let (key, addr) = wallet();
        let token = login(&state, &key, &addr).await;
        let _ = addr;

        let (st, _) = send(&state, post("/auth/logout", Some(&token), serde_json::json!({}))).await;
        assert_eq!(st, StatusCode::OK);

        let (st, _) = send(&state, post("/buy/sword", Some(&token), serde_json::json!({}))).await;
        assert_eq!(st, StatusCode::UNAUTHORIZED, "a revoked token must not buy");
    }
}
