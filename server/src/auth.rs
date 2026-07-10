//! Wallet-signature authentication.
//!
//! A connected wallet address is a *claim*, not a credential. Before this
//! module existed, `POST /buy/:address/:item` granted items to any address a
//! caller typed into the URL. Authorization here works by challenge/response:
//! the server issues a single-use nonce, the wallet signs it, and the server
//! verifies the ed25519 signature against the public key encoded in the
//! Stellar address. Every mutating route then derives the acting address from
//! the session token, never from the request path or body.

use std::collections::HashMap;
use std::time::{SystemTime, UNIX_EPOCH};

use base64::Engine;
use ed25519_dalek::{Signature, VerifyingKey};
use rand::RngCore;

pub const CHALLENGE_TTL_SECS: u64 = 120;
pub const SESSION_TTL_SECS: u64 = 60 * 60 * 12;

#[derive(Debug, PartialEq, Eq)]
pub enum AuthError {
    MalformedAddress,
    MalformedSignature,
    UnknownNonce,
    ExpiredNonce,
    WrongAddress,
    BadSignature,
    InvalidToken,
    ExpiredToken,
}

pub fn now_secs() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs()
}

fn random_hex(bytes: usize) -> String {
    let mut buf = vec![0u8; bytes];
    rand::thread_rng().fill_bytes(&mut buf);
    buf.iter().map(|b| format!("{:02x}", b)).collect()
}

/// Decode a Stellar `G...` account id into the raw ed25519 public key it encodes.
pub fn parse_stellar_pubkey(address: &str) -> Result<VerifyingKey, AuthError> {
    let key = stellar_strkey::ed25519::PublicKey::from_string(address)
        .map_err(|_| AuthError::MalformedAddress)?;
    VerifyingKey::from_bytes(&key.0).map_err(|_| AuthError::MalformedAddress)
}

/// Verify that `signature_b64` is a valid ed25519 signature over the exact
/// UTF-8 bytes of `message`, produced by the key encoded in `address`.
pub fn verify_signature(address: &str, message: &str, signature_b64: &str) -> Result<(), AuthError> {
    let key = parse_stellar_pubkey(address)?;

    let raw = base64::engine::general_purpose::STANDARD
        .decode(signature_b64)
        .map_err(|_| AuthError::MalformedSignature)?;
    let bytes: [u8; 64] = raw.try_into().map_err(|_| AuthError::MalformedSignature)?;

    key.verify_strict(message.as_bytes(), &Signature::from_bytes(&bytes))
        .map_err(|_| AuthError::BadSignature)
}

#[derive(Clone, Debug)]
struct Challenge {
    address: String,
    expires_at: u64,
}

#[derive(Clone, Debug)]
struct Session {
    address: String,
    expires_at: u64,
}

/// Nonce and session storage.
///
/// NOTE: in-memory, like the rest of `GlobalState`. Every session, balance and
/// inventory is destroyed on restart. See the persistence note in main.rs.
#[derive(Default)]
pub struct AuthStore {
    challenges: HashMap<String, Challenge>,
    sessions: HashMap<String, Session>,
}

impl AuthStore {
    /// Issue a single-use nonce bound to `address`.
    pub fn issue_challenge(&mut self, address: &str) -> Result<String, AuthError> {
        parse_stellar_pubkey(address)?;
        let nonce = random_hex(24);
        self.challenges.insert(
            nonce.clone(),
            Challenge { address: address.to_string(), expires_at: now_secs() + CHALLENGE_TTL_SECS },
        );
        Ok(nonce)
    }

    /// Consume the nonce and verify the signature. Returns a session token.
    ///
    /// The nonce is removed on *every* path, valid or not: a nonce that has been
    /// presented once must never be presentable again, or a captured signature
    /// could be replayed.
    pub fn verify_challenge(
        &mut self,
        address: &str,
        nonce: &str,
        signature_b64: &str,
    ) -> Result<String, AuthError> {
        let challenge = self.challenges.remove(nonce).ok_or(AuthError::UnknownNonce)?;

        if now_secs() > challenge.expires_at {
            return Err(AuthError::ExpiredNonce);
        }
        if challenge.address != address {
            return Err(AuthError::WrongAddress);
        }
        verify_signature(address, nonce, signature_b64)?;

        let token = random_hex(32);
        self.sessions.insert(
            token.clone(),
            Session { address: address.to_string(), expires_at: now_secs() + SESSION_TTL_SECS },
        );
        Ok(token)
    }

    /// Resolve a bearer token to the address that proved ownership of it.
    pub fn address_for_token(&self, token: &str) -> Result<String, AuthError> {
        let session = self.sessions.get(token).ok_or(AuthError::InvalidToken)?;
        if now_secs() > session.expires_at {
            return Err(AuthError::ExpiredToken);
        }
        Ok(session.address.clone())
    }

    pub fn revoke(&mut self, token: &str) {
        self.sessions.remove(token);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use base64::Engine;
    use ed25519_dalek::{Signer, SigningKey};
    use rand::rngs::OsRng;

    /// Build a real Stellar keypair so the tests exercise the same strkey →
    /// ed25519 path the server uses in production.
    fn keypair() -> (SigningKey, String) {
        let signing = SigningKey::generate(&mut OsRng);
        // stellar-strkey renders into a heapless String; take an owned copy.
        let encoded = stellar_strkey::ed25519::PublicKey(signing.verifying_key().to_bytes())
            .to_string();
        (signing, encoded.as_str().to_string())
    }

    fn sign(key: &SigningKey, msg: &str) -> String {
        base64::engine::general_purpose::STANDARD.encode(key.sign(msg.as_bytes()).to_bytes())
    }

    #[test]
    fn parses_a_real_stellar_address() {
        let (_, address) = keypair();
        assert!(address.starts_with('G'));
        assert!(parse_stellar_pubkey(&address).is_ok());
    }

    #[test]
    fn rejects_a_malformed_address() {
        assert_eq!(
            parse_stellar_pubkey("GC_DEMO_PLAYER_REDIIT_CORE").unwrap_err(),
            AuthError::MalformedAddress
        );
    }

    #[test]
    fn accepts_a_signature_from_the_matching_key() {
        let (key, address) = keypair();
        assert!(verify_signature(&address, "nonce-abc", &sign(&key, "nonce-abc")).is_ok());
    }

    #[test]
    fn rejects_a_signature_over_a_different_message() {
        let (key, address) = keypair();
        assert_eq!(
            verify_signature(&address, "nonce-abc", &sign(&key, "nonce-xyz")).unwrap_err(),
            AuthError::BadSignature
        );
    }

    #[test]
    fn rejects_a_signature_from_a_different_key() {
        let (attacker, _) = keypair();
        let (_, victim_address) = keypair();
        assert_eq!(
            verify_signature(&victim_address, "nonce-abc", &sign(&attacker, "nonce-abc"))
                .unwrap_err(),
            AuthError::BadSignature
        );
    }

    #[test]
    fn issues_a_token_for_a_valid_challenge() {
        let (key, address) = keypair();
        let mut store = AuthStore::default();
        let nonce = store.issue_challenge(&address).unwrap();
        let token = store.verify_challenge(&address, &nonce, &sign(&key, &nonce)).unwrap();
        assert_eq!(store.address_for_token(&token).unwrap(), address);
    }

    #[test]
    fn a_nonce_cannot_be_replayed() {
        let (key, address) = keypair();
        let mut store = AuthStore::default();
        let nonce = store.issue_challenge(&address).unwrap();
        let sig = sign(&key, &nonce);

        assert!(store.verify_challenge(&address, &nonce, &sig).is_ok());
        assert_eq!(
            store.verify_challenge(&address, &nonce, &sig).unwrap_err(),
            AuthError::UnknownNonce,
            "a replayed nonce must not mint a second session"
        );
    }

    #[test]
    fn a_failed_attempt_still_burns_the_nonce() {
        let (attacker, _) = keypair();
        let (_, victim) = keypair();
        let mut store = AuthStore::default();
        let nonce = store.issue_challenge(&victim).unwrap();

        assert_eq!(
            store.verify_challenge(&victim, &nonce, &sign(&attacker, &nonce)).unwrap_err(),
            AuthError::BadSignature
        );
        assert_eq!(
            store.verify_challenge(&victim, &nonce, &sign(&attacker, &nonce)).unwrap_err(),
            AuthError::UnknownNonce,
            "a burnt nonce must not be retryable"
        );
    }

    #[test]
    fn a_nonce_issued_for_one_address_cannot_authenticate_another() {
        let (key_a, addr_a) = keypair();
        let (_, addr_b) = keypair();
        let mut store = AuthStore::default();
        let nonce = store.issue_challenge(&addr_a).unwrap();

        assert_eq!(
            store.verify_challenge(&addr_b, &nonce, &sign(&key_a, &nonce)).unwrap_err(),
            AuthError::WrongAddress
        );
    }

    #[test]
    fn an_unknown_token_resolves_to_nothing() {
        let store = AuthStore::default();
        assert_eq!(store.address_for_token("deadbeef").unwrap_err(), AuthError::InvalidToken);
    }

    #[test]
    fn a_revoked_token_stops_working() {
        let (key, address) = keypair();
        let mut store = AuthStore::default();
        let nonce = store.issue_challenge(&address).unwrap();
        let token = store.verify_challenge(&address, &nonce, &sign(&key, &nonce)).unwrap();

        store.revoke(&token);
        assert_eq!(store.address_for_token(&token).unwrap_err(), AuthError::InvalidToken);
    }
}
