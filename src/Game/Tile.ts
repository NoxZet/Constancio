import { ExactDict, randomInt } from "commonLib";
import { shuffle } from "./Card";
import { Helper, GOVERNOR, SMUGGLER } from "constancio/Constants";

export type Tile = {
    id: number,
	type: TileType,
	assistants: number[],
	family: number[],
	hasHelper: ExactDict<Helper, boolean>,
	mosqueTile: number[][],
	diamonds: number,
	postState: number,
	market: number[],
}

export type TileType = 'fountain' | 'jail'
    | 'warehouse_1' | 'warehouse_2' | 'warehouse_3' | 'post' | 'black_market' | 'teahouse' | 'card'
    | 'market_small' | 'market_large'
    | 'upgrade' | 'mosque_small' | 'mosque_large' | 'palace' | 'dealer';

const SHORT_PATHS: TileType[] = [
    'mosque_large', 'post', 'warehouse_1', 'mosque_small',
    'warehouse_3', 'jail', 'fountain', 'warehouse_2',
    'black_market', 'card', 'market_small', 'teahouse',
    'palace', 'market_large', 'upgrade', 'dealer'
];

export const POST_REWARD = [
    {money: 2, res: [0, 0, 1, 1]},
    {money: 2, res: [0, 1, 0, 1]},
    {money: 3, res: [0, 1, 0, 1]},
    {money: 3, res: [1, 1, 0, 0]},
    {money: 4, res: [1, 1, 0, 0]},
];

export const MARKET_COST = [
    [ // small market
        [1, 0, 2, 2],
        [0, 1, 3, 1],
        [1, 1, 1, 2],
        [0, 1, 2, 2],
        [1, 1, 2, 1],
    ],
    [ // large market
        [3, 1, 0, 1],
        [2, 2, 1, 0],
        [2, 2, 0, 1],
        [3, 1, 1, 0],
        [2, 1, 1, 1],
    ]
];
export function getMarketCost(tile: Tile): number[] {
    return MARKET_COST[tile.type === 'market_small' ? 0 : 1][tile.market[0]];
}

export const MARKET_REWARD = [
    // small market
    [2, 5, 9, 14, 20],
    // large market
    [3, 7, 12, 18, 25],
]
export function getMarketReward(tile: Tile, sold: number): number {
    return MARKET_REWARD[tile.type === 'market_small' ? 0 : 1][sold - 1] ?? 0;
}

export const CART_UPGRADE_PRICE = 7;

function mosqueTiles(playerCount: number): number[] {
    switch (playerCount) {
        case 2: return [4, 2];
        case 3: return [4, 3, 2];
        default: return [5, 4, 3, 2];
    }
}

export function mosqueCardTypes(tile: Tile): number[] {
    return tile.type === 'mosque_small' ? [1, 2] : [0, 3];
}

type PalaceItem = ('any' | 0 | 1 | 2 | 3);
export const PALACE_COSTS: PalaceItem[] = [0, 1, 2, 3, 'any', 0, 1, 2, 3, 'any'];

export type PalaceCost = {[key: number]: number, 'any': number};
export function getPalaceCost(diamonds: number, count: number): false | PalaceCost {
    if (diamonds + (count - 1) >= PALACE_COSTS.length + 1) {
        return false;
    }
    const cost: PalaceCost = {0: 0, 1: 0, 2: 0, 3: 0, any: 0};
    // When buying second diamond the cost is different (as first diamond is uncovered)
    for (let i = 0; i < count; i++) {
        // Add every uncovered item from the track to the cost
        for (let item = 0; item < diamonds + i; item++) {
            cost[PALACE_COSTS[item]]++;
        };
    }
    return cost;
}

export function checkPalacePayment(owned: number[], cost: PalaceCost, payment?: number[]): number | 'any' | 'over' | true {
    let anyPayment = 0;
    if (!payment) {
        payment = owned;
    }
    for (const [r, ownedAmount] of owned.entries()) {
        if (ownedAmount >= cost[r] && ownedAmount >= payment[r] && payment[r] >= cost[r]) {
            anyPayment += payment[r] - cost[r]; // how much is left for payment of rainbow
        } else {
            return r;
        }
    }
    if (anyPayment === cost.any) {
        return true;
    } else if (anyPayment > cost.any) {
        return 'over';
    } else {
        return 'any';
    }
}

// 12 to 23
export const DEALER_COSTS: number[] = [...Array(12).keys()].map(i => i + 12);
export function getDealerCost(diamonds: number, count: number): false | number {
    if (diamonds + (count - 1) >= DEALER_COSTS.length + 1) {
        return false;
    }
    let cost = 0;
    for (let i = 0; i < count; i++) {
        cost += DEALER_COSTS[diamonds + i - 1]
    }
    return cost;
}

export function generateTiles(playerCount: number, gameType: number): Tile[] {
    let order: TileType[] = [...SHORT_PATHS];
    let tiles: Tile[] = [];
    for (const [id, type] of order.entries()) {
        const tile: Tile = {
            id: id,
            type: type,
            assistants: [],
            family: [],
            hasHelper: {[GOVERNOR]: false, [SMUGGLER]: false},
            mosqueTile: [],
            diamonds: 0,
            postState: 0,
            market: []
        };
        switch (type) {
            case 'upgrade':
                tile.diamonds = playerCount;
            break;
            case 'market_small': case 'market_large':
                tile.market = shuffle([0, 1, 2, 3, 4]);
            break;
            case 'mosque_small': case 'mosque_large':
                tile.mosqueTile = [mosqueTiles(playerCount), mosqueTiles(playerCount)];
                tile.diamonds = playerCount >= 4 ? 4 : playerCount;
            break;
            case 'palace':
                tile.diamonds =
                    playerCount >= 4 ? 4 : 5;
            break;
            case 'dealer':
                tile.diamonds =
                    playerCount >= 4 ? 1
                    : playerCount >= 3 ? 3
                    : 4;
            break;
            case 'jail':
                for (let pId = 0; pId < playerCount; pId++) {
                    tile.family.push(pId);
                }
            break;
        }
        tiles.push(tile);
    }
    for (const helper of [GOVERNOR, SMUGGLER] as Helper[]) {
        const pos = randomInt(1, 6) + randomInt(1, 6) - 1;
        tiles[pos].hasHelper[helper] = true;
    }
    return tiles;
}