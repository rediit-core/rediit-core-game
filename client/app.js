const API_URL = 'http://localhost:3000';
const PLAYER_ADDRESS = 'GC...SOROBAN_DEV_PLAYER'; // Placeholder

async function refreshData() {
    try {
        // Fetch player
        const pRes = await fetch(`${API_URL}/player/${PLAYER_ADDRESS}`);
        const player = await pRes.json();
        
        if (player) {
            document.getElementById('player-address').innerText = player.address;
            document.getElementById('player-score').innerText = player.score;
            document.getElementById('player-inventory-count').innerText = player.inventory.length;
            document.getElementById('player-rewards').innerText = player.rewards || 0;
            
            // Update inventory
            const invList = document.getElementById('inventory-list');
            invList.innerHTML = player.inventory.map(item => `<div class="tag">${item}</div>`).join('');
        }

        // Fetch items
        const iRes = await fetch(`${API_URL}/items`);
        const items = await iRes.json();
        
        const itemList = document.getElementById('item-list');
        itemList.innerHTML = items.map(item => `
            <div class="item-card">
                <h3>${item.name}</h3>
                <div class="price">${item.price} XP</div>
                <button onclick="buyItem('${item.id}')" class="btn btn-secondary btn-sm">Buy</button>
            </div>
        `).join('');

    } catch (err) {
        console.error("Failed to sync with game server", err);
    }
}

async function simulateQuest() {
    try {
        const res = await fetch(`${API_URL}/quest/complete`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ address: PLAYER_ADDRESS, quest_id: 'daily_01' })
        });
        await res.json();
        refreshData();
    } catch (err) {
        console.error("Quest completion failed", err);
    }
}

async function buyItem(itemId) {
    try {
        const res = await fetch(`${API_URL}/buy/${PLAYER_ADDRESS}/${itemId}`, {
            method: 'POST'
        });
        await res.json();
        refreshData();
    } catch (err) {
        console.error("Purchase failed", err);
    }
}

// Initial load
refreshData();
