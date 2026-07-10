export interface Player {
  address: string;
  score: number;
  rewards: number;
  inventory: string[];
  last_login: number;
}

export interface GameItem {
  id: string;
  name: string;
  price: number;
}
