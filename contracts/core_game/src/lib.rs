#![no_std]

use soroban_sdk::{contract, contractimpl, contracttype, symbol_short, Address, Env, Symbol, Vec, vec, Map};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    Admin,
    Player(Address),
    Items, 
    Inventory(Address), 
    Treasury,
    Rewards(Address), // Map of points/rewards for contributors
}

#[contract]
pub struct CoreGameContract;

#[contractimpl]
impl CoreGameContract {
    pub fn init(env: Env, admin: Address, treasury: Address) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic!("Already initialized");
        }
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Treasury, &treasury);
        env.storage().instance().set(&DataKey::Items, &Vec::<Symbol>::new(&env));
    }

    pub fn update_score(env: Env, player: Address, score: u64) {
        player.require_auth();
        let mut high_score = env.storage().persistent().get(&DataKey::Player(player.clone())).unwrap_or(0u64);
        if score > high_score {
            high_score = score;
            env.storage().persistent().set(&DataKey::Player(player), &high_score);
        }
    }

    /// Approve a reward for a Stellar Wave contributor (Admin Only)
    pub fn approve_reward(env: Env, admin: Address, contributor: Address, amount: u64) {
        admin.require_auth();
        let stored_admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        assert_eq!(admin, stored_admin, "Unauthorized");

        let mut current_rewards = env.storage().persistent().get(&DataKey::Rewards(contributor.clone())).unwrap_or(0u64);
        current_rewards += amount;
        env.storage().persistent().set(&DataKey::Rewards(contributor), &current_rewards);
    }

    /// Claim accrued rewards (Placeholder for token transfer from Treasury)
    pub fn claim_reward(env: Env, contributor: Address) {
        contributor.require_auth();
        let amount = env.storage().persistent().get(&DataKey::Rewards(contributor.clone())).expect("No rewards found");
        assert!(amount > 0, "Amount must be positive");

        // Logic to transfer tokens from DataKey::Treasury to contributor goes here
        env.storage().persistent().set(&DataKey::Rewards(contributor.clone()), &0u64);
        env.events().publish((symbol_short!("reward"), contributor), amount);
    }

    pub fn get_rewards(env: Env, contributor: Address) -> u64 {
        env.storage().persistent().get(&DataKey::Rewards(contributor)).unwrap_or(0)
    }

    // Existing Shop Logic...
    pub fn add_item(env: Env, admin: Address, item: Symbol) {
        admin.require_auth();
        let mut items: Vec<Symbol> = env.storage().instance().get(&DataKey::Items).unwrap();
        items.push_back(item);
        env.storage().instance().set(&DataKey::Items, &items);
    }

    pub fn buy_item(env: Env, player: Address, item: Symbol) {
        player.require_auth();
        let items: Vec<Symbol> = env.storage().instance().get(&DataKey::Items).unwrap_or(vec![&env]);
        assert!(items.contains(item), "Item does not exist");

        let mut inventory: Vec<Symbol> = env.storage().persistent().get(&DataKey::Inventory(player.clone())).unwrap_or(Vec::new(&env));
        inventory.push_back(item.clone());
        env.storage().persistent().set(&DataKey::Inventory(player.clone()), &inventory);
        env.events().publish((symbol_short!("buy"), player), item);
    }

    pub fn get_inventory(env: Env, player: Address) -> Vec<Symbol> {
        env.storage().persistent().get(&DataKey::Inventory(player)).unwrap_or(Vec::new(&env))
    }

    pub fn list_items(env: Env) -> Vec<Symbol> {
        env.storage().instance().get(&DataKey::Items).unwrap_or(Vec::new(&env))
    }

    pub fn get_score(env: Env, player: Address) -> u64 {
        env.storage().persistent().get(&DataKey::Player(player)).unwrap_or(0)
    }
}

mod test;
