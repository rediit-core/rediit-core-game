#![cfg(test)]

use crate::{CoreGameContract, CoreGameContractClient};
use soroban_sdk::{testutils::Address as _, symbol_short, Address, Env};

#[test]
fn test_player_and_shop_and_treasury() {
    let env = Env::default();
    let contract_id = env.register_contract(None, CoreGameContract);
    let client = CoreGameContractClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let player = Address::generate(&env);
    let treasury = Address::generate(&env);

    client.init(&admin, &treasury);
    
    // Score testing
    client.update_score(&player, &100);
    assert_eq!(client.get_score(&player), 100);

    // Shop testing
    let sword = symbol_short!("sword");
    client.add_item(&admin, &sword);
    client.buy_item(&player, &sword);
    assert!(client.get_inventory(&player).contains(sword));

    // Treasury / Wave Reward testing
    let contributor = Address::generate(&env);
    client.approve_reward(&admin, &contributor, &1000);
    assert_eq!(client.get_rewards(&contributor), 1000);

    client.claim_reward(&contributor);
    assert_eq!(client.get_rewards(&contributor), 0);
}
