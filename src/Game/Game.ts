import { randomInt, splitTail, taxiDistance } from "commonLib";
import { Card, Cards, shuffle } from "./Card";
import { CART_UPGRADE_PRICE, checkPalacePayment, generateTiles, getDealerCost, getMarketCost, getMarketReward, getPalaceCost, MARKET_COST, MARKET_REWARD, mosqueCardTypes, PalaceCost, POST_REWARD, Tile } from "./Tile";
import * as Con from "constancio/Constants";

export const PLAYER_SPECTATOR_KEY = 's';
export const M_BLUE = 0, M_RED = 1, M_GREEN = 2, M_YELLOW = 3;
export const R_RING = 0, R_CLOTH = 1, R_SPICE = 2, R_FRUIT = 3;

export const MERCHANT_PAYMENT = 2;
const STARTING_MONEY = 3;

export type PlayerKey = number | typeof PLAYER_SPECTATOR_KEY
type PlayerMap<T> = T[]
/** one message that is returned to client */
export type ReturnPlayer = string;
export type ReturnPlayerMap = PlayerMap<ReturnPlayer[]>;

export type Player = {
	id: number,
	username: string,
	diamonds: number,
	maxDiamonds: number,
	money: number,
	merchantPos: number,
	hand: Card[],
	mosques: boolean[],
	capacity: number,
	resources: number[],
	assistants: number,
};
type Play = {
	card?: Card,
	moveTarget?: number,
	useCard?: true,
	pay?: boolean,
	// Action
	doAction?: boolean,
	actionDetail?: number,
	actionMore?: any,
	// Helpers
	acceptHelper?: boolean,
	helperGain?: 'money' | 'card' | number,
	helperPayment?: 'money' | 'card' | number,
};

export default class Game {
	public players: Player[] = [];
	public tiles: Tile[] = [];
	// all events for reexecution - players and spectator at [playerCount]
	public playerProgress: ReturnPlayerMap = [];
	// someone has met winning conditions and we're finishing a round
	private gameEnding = false;
	private round = 0;
	private startingPlayer = 0;
	private turnOf = 0;
	private phase = 0;
	private subphase = 0;
	private actionLocation: null | number = null;
	private isFamilyMember = false;
	private teahouseBet = 0;
	private merchantsToPay: number[] = [];
	private canAfford = 0;
	private dice: [number, number] = [1, 1];
	private helperEncounters: (number | Con.Helper)[] = [];
	private currentHelper: number = 0;
	private isPayingHelper: boolean = false;
	private deck: Card[] = [];
	private discard: Card[] = [];
	private bufferedPlay?: Play;

	constructor(
		public readonly playerCount: number
	) {
		this.playerProgress = this.newPlayerMap();
	}

	get started(): boolean {
		return this.round >= 1;
	}

	get usernames(): string[] {
		return this.players.map(player => player.username);
	}

	join(username: string): PlayerKey {
		const pIndex = this.players.findIndex(p => p.username === username);
		if (pIndex !== -1) {
			return pIndex;
		} else if (this.players.length < this.playerCount) {
			this.players.push({
				id: this.players.length,
				username,
				hand: [],
				diamonds: 0,
				maxDiamonds: this.playerCount <= 2 ? 6 : 5,
				money: STARTING_MONEY,
				merchantPos: 0,
				mosques: [false, false, false, false],
				capacity: 4,
				resources: [0, 0, 0, 0],
				assistants: 4,
			});
			return this.players.length - 1;
		} else {
			// Not joined and no space: spectator
			return PLAYER_SPECTATOR_KEY;
		}
	}

	tickGame(): ReturnPlayerMap {
		// Game can't start yet
		if (this.players.length < this.playerCount) {
			return [];
		}
		// Round 0 means we initialize first round
		if (this.round === 0) {
			// Prepare game board
			this.tiles = generateTiles(this.playerCount, 0);
			// Move all players to fountain
			const fountainPos = this.tiles.findIndex(tile => tile.type === 'fountain');
			for (const player of this.players) {
				player.merchantPos = fountainPos;
			}
			this.deck = shuffle(this.getFreshDeck());
			// Serialize game state
			const initPlayerMap = this.newPlayerMap();
			this.turnOf = Math.floor(Math.random() * this.playerCount);
			const tilesCopy: Tile[] = this.tiles.map(tile => ({
				...tile,
				market: tile.market.length >= 1 ? [tile.market[0]] : []
			}));
			this.pushPlayerMapSymmetric(initPlayerMap, [
				`tiles:` + JSON.stringify(tilesCopy),
				`shuffle:${this.deck.length}`,
			]);
			for (let i = 0; i < this.playerCount; i++) {
				this.pushPlayerMapSymmetric(initPlayerMap, [
					`player:${i}:${JSON.stringify(this.players[i])}`,
				]);
			}
			// Deal one card each
			for (let i = 0; i < this.playerCount; i++) {
				const [success, map] = this.dealCard(this.players[i]);
				if (success)
					this.pushPlayerMapMap(initPlayerMap, map);
			}
			this.pushPlayerMapSymmetric(initPlayerMap, [
				`turnOf:${this.turnOf}:${this.phase}:${this.subphase}`,
			]);
			// Advance
			this.round = 1;
			return this.pushPlayerMapMap(this.playerProgress, initPlayerMap);
		}
		// Game has started
		if (this.bufferedPlay) {
			// Process the player move
			let [currPlayerMap, phaseChange] = this.processPlay(this.bufferedPlay);
			this.bufferedPlay = undefined;
			if (phaseChange !== Con.PHASE_END) {
				this.phase = phaseChange;
			}
			// End turn, advance to next player, check if next round, check if end of game
			else {
				this.isFamilyMember = false;
				this.actionLocation = null;
				this.turnOf = (this.turnOf + 1) % this.playerCount;
				this.phase = Con.PHASE_MOVEMENT;
				if (this.turnOf === this.startingPlayer) {
					if (this.gameEnding) {
						// announce winner and end game
					} else {
						this.round++;
					}
				}
			}
			this.pushPlayerMapSymmetric(currPlayerMap, [
				`turnOf:${this.turnOf}:${this.phase}:${this.subphase}`,
			]);
			return this.pushPlayerMapMap(this.playerProgress, currPlayerMap);
		} else {
			return [];
		}
	}

	processPlay(bufferedPlay: Play): [ReturnPlayerMap, number] {
		const currPlayerMap = this.newPlayerMap();
		let phaseChange = this.phase;
		const player = this.players[this.turnOf];
		// Movement
		if (phaseChange === Con.PHASE_MOVEMENT && bufferedPlay.moveTarget !== undefined) {
			player.merchantPos = bufferedPlay.moveTarget;
			const tile = this.tiles[player.merchantPos];
			if (typeof bufferedPlay.actionMore === 'string') {
				this.pushPlayerMapSymmetric(currPlayerMap, this.discardCard(player, bufferedPlay.actionMore));
			}
			this.pushPlayerMapSymmetric(currPlayerMap, [`move:${this.turnOf}:${player.merchantPos}`]);
			if (tile.type === 'fountain') {
				this.pushPlayerMapSymmetric(currPlayerMap, this.processFountain(player));
				phaseChange = Con.PHASE_HELPER;
			}
			else {
				const assistantI = tile.assistants.findIndex(assistant => assistant === this.turnOf);
				phaseChange = Con.PHASE_PAY;
				// Has assistant here
				if (assistantI !== -1) {
					tile.assistants.splice(assistantI, 1);
					player.assistants++;
					this.pushPlayerMapSymmetric(currPlayerMap, [`assTile:${player.merchantPos}:rem:` + this.turnOf]);
				// Can drop assistant
				} else if (player.assistants >= 1) {
					tile.assistants.push(this.turnOf);
					player.assistants--;
					this.pushPlayerMapSymmetric(currPlayerMap, [`assTile:${player.merchantPos}:add:` + this.turnOf]);
				// Out of assistants
				} else {
					phaseChange = Con.PHASE_END;
				}
			}
			this.pushPlayerMapSymmetric(currPlayerMap, [`assStack:${this.turnOf}:${player.assistants}`]);
		}
		// Start of turn cards
		if (phaseChange === Con.PHASE_MOVEMENT && bufferedPlay.useCard !== undefined) {
			const card = bufferedPlay.card!;
			const updates: ReturnPlayer[] = [];
			if (card === Cards.CollectAssistant || card === M_YELLOW.toString()) {
				if (card === Cards.CollectAssistant) {
					updates.push(...this.discardCard(player, Cards.CollectAssistant));
				} else {
					player.money -= 2;
					updates.push(`money:${player.id}:${player.money}`);
				}
			}
			this.pushPlayerMapSymmetric(currPlayerMap, updates);
		}
		// Initialize paying for merchants
		if (this.phase !== Con.PHASE_PAY && phaseChange === Con.PHASE_PAY) {
			// Check other merchants
			this.merchantsToPay = this.players.reduce((prev, opponent, opponentI) =>
				opponentI !== this.turnOf && opponent.merchantPos === player.merchantPos ? [...prev, opponentI] : prev
			, []);
			if (this.merchantsToPay.length >= 1) {
				if (player.money >= this.merchantsToPay.length * MERCHANT_PAYMENT) {
					this.pushPlayerMapSymmetric(currPlayerMap, [`prompt:${this.turnOf}:pay:${this.merchantsToPay.length}`]);
					phaseChange = Con.PHASE_PAY;
				} else {
					this.pushPlayerMapSymmetric(currPlayerMap, [`info:cantPay:${this.turnOf}:${this.merchantsToPay.length}`]);
					phaseChange = Con.PHASE_END;
				}
			}
			else {
				phaseChange = Con.PHASE_TILE;
			}
		}
		// Decision on payment
		if (phaseChange === Con.PHASE_PAY && bufferedPlay.pay !== undefined) {
			if (bufferedPlay.pay) { // Pays
				player.money -= this.merchantsToPay.length * MERCHANT_PAYMENT;
				const updates = [
					`info:pays:${this.turnOf}:${this.merchantsToPay.length}`,
					`money:${this.turnOf}:${player.money}`,
				];
				for (const opponentI of this.merchantsToPay) {
					this.players[opponentI].money += MERCHANT_PAYMENT;
					updates.push(`money:${opponentI}:${this.players[opponentI].money}`);
				}
				this.pushPlayerMapSymmetric(currPlayerMap, updates);
				phaseChange = Con.PHASE_TILE;
			} else { // Refuses to pay, turn skipped
				this.pushPlayerMapSymmetric(currPlayerMap, [`info:refusePay:${this.turnOf}:${this.merchantsToPay.length}`]);
				phaseChange = Con.PHASE_END;
			}
		}
		// Initialize tile (give prompt if necessary)
		if (this.phase !== Con.PHASE_TILE && phaseChange === Con.PHASE_TILE) {
			this.actionLocation = player.merchantPos;
			[phaseChange, bufferedPlay] = this.initializeTileAction(this.tiles[this.actionLocation], player, currPlayerMap);
		}
		// Process play
		if (phaseChange === Con.PHASE_TILE && bufferedPlay.doAction !== undefined) {
			let loops = 0;
			while (bufferedPlay.doAction !== undefined) {
				loops++;
				if (loops >= 10)
					throw new Error("encountered infinite loop");
				if (typeof this.actionLocation !== 'number')
					throw new Error("actionLocation not set in tile phase, doAction !== undefined");
				[phaseChange, bufferedPlay] = this.processTileAction(bufferedPlay, this.tiles[this.actionLocation], player, currPlayerMap);
			}
		}
		// Find all helpers and initialize
		if (this.phase !== Con.PHASE_HELPER && phaseChange === Con.PHASE_HELPER) {
			this.helperEncounters = [];
			this.currentHelper = 0;
			const tile = this.tiles[player.merchantPos];
			for (const family of tile.family) {
				if (family !== player.id && tile.type !== 'jail')
					this.helperEncounters.push(family);
			}
			if (tile.hasHelper[Con.GOVERNOR])
				this.helperEncounters.push(Con.GOVERNOR);
			if (tile.hasHelper[Con.SMUGGLER])
				this.helperEncounters.push(Con.SMUGGLER);
			const prompts = this.initializeNextHelper(player);
			if (prompts === false) {
				phaseChange = Con.PHASE_END;
			} else {
				this.pushPlayerMapSymmetric(currPlayerMap, prompts);
			}
		}
		// Process helper and initialize next
		if (phaseChange === Con.PHASE_HELPER && bufferedPlay.acceptHelper !== undefined) {
			const source = this.tiles[player.merchantPos];
			const helper = this.helperEncounters[this.currentHelper];
			const updates: ReturnPlayer[] = [];
			if (bufferedPlay.helperGain !== undefined) {
				if (bufferedPlay.helperGain === 'card') {
					const [success, map] = this.dealCard(player);
					if (success === false) {
						bufferedPlay.acceptHelper = false;
					} else {
						this.pushPlayerMapMap(currPlayerMap, map);
					}
				} else if (bufferedPlay.helperGain === 'money') {
					player.money += 3;
					updates.push(`money:${this.turnOf}:${player.money}`);
				} else {
					this.addResource(player, bufferedPlay.helperGain, 1);
					updates.push(`res:${this.turnOf}:${JSON.stringify(player.resources)}`);
				}
			}
			if (bufferedPlay.helperPayment !== undefined) {
				if (bufferedPlay.helperPayment === 'card') {
					updates.push(...this.discardCard(player, bufferedPlay.card));
				} else if (bufferedPlay.helperPayment === 'money') {
					player.money -= 2;
					updates.push(`money:${this.turnOf}:${player.money}`);
				} else {
					this.removeResource(player, bufferedPlay.helperPayment, 1);
					updates.push(`res:${this.turnOf}:${JSON.stringify(player.resources)}`);
				}
			}
			let advance: boolean = false;
			// Helper is family member
			if (typeof helper === 'number') {
				const target = this.tiles.find(tile => tile.type === 'jail');
				source.family.splice(source.family.indexOf(helper), 1);
				this.tiles[target?.id ?? 0].family.push(helper);
				updates.push(`member:${helper}:${target?.id ?? 0}`);
				advance = true;
			}
			// Governor and Smuggler
			else {
				// Paid, move the helper
				if (this.isPayingHelper) {
					const rollUpdate = this.diceRoll(player, source.id)[0];
					const target = this.dice[0] + this.dice[1] - 1;
					source.hasHelper[helper] = false;
					this.tiles[target].hasHelper[helper] = true;
					updates.push(
						...rollUpdate,
						`helper:${helper}:${target}`);
					advance = true;
				}
				// Rejected, skip
				else if (bufferedPlay.acceptHelper === false || bufferedPlay.helperGain === undefined) {
					advance = true;
				}
				// Accepted, ask for payment
				else {
					updates.push(`prompt:${this.turnOf}:${helper}Payment`);
					this.isPayingHelper = true;
				}
			}
			if (advance) {
				this.currentHelper++;
				const prompts = this.initializeNextHelper(player);
				if (prompts === false) {
					phaseChange = Con.PHASE_END;
				} else {
					updates.push(...prompts);
				}
			}
			this.pushPlayerMapSymmetric(currPlayerMap, updates);
		}
		// Paying merchants
		return [currPlayerMap, phaseChange];
	}

	/** Finds the next possible helper and gives its prompt, or returns false if none left */
	initializeNextHelper(player: Player): false | ReturnPlayer[] {
		this.isPayingHelper = false;
		while (this.currentHelper < this.helperEncounters.length) {
			const helper = this.helperEncounters[this.currentHelper];
			if (helper === Con.GOVERNOR) {
				if (this.deck.length >= 1)
					return [`prompt:${this.turnOf}:govGain`];
			} else if (helper === Con.SMUGGLER) {
				if (player.resources.some(r => r < player.capacity))
					return [`prompt:${this.turnOf}:smuGain`];
			} else {
				return [`prompt:${this.turnOf}:memberGain`];
			}
			this.currentHelper++;
		}
		return false;
	}

	initializeTileAction(tile: Tile, player: Player, currPlayerMap: ReturnPlayerMap): [number, Play] {
		const updates: ReturnPlayer[] = [];
		let phaseChange = Con.PHASE_TILE;
		let bufferedPlay: Play = {};
		switch (tile.type) {
			// Fountain is already handled in movement phase
			case 'jail':
				if (tile.family.includes(player.id)) {
					updates.push(`prompt:${this.turnOf}:moveMember`);
				} else {
					phaseChange = Con.PHASE_HELPER;
				}
			break;
			case 'warehouse_1': case 'warehouse_2': case 'warehouse_3':
				const resource = parseInt(tile.type[10]);
				player.resources[resource] = player.capacity;
				updates.push(`res:${this.turnOf}:${JSON.stringify(player.resources)}`);
				if (player.mosques[M_GREEN] && player.money >= 2) {
					updates.push(`prompt:${this.turnOf}:warehouseMosqueBonus`);
				} else {
					phaseChange = Con.PHASE_HELPER;
				}
			break;
			case 'upgrade':
				if (player.money < CART_UPGRADE_PRICE || player.capacity >= 5) {
					phaseChange = Con.PHASE_HELPER
				} else {
					updates.push(`prompt:${this.turnOf}:upgrade`);
				}
			break;
			case 'market_small': case 'market_large': {
				const requirements = getMarketCost(tile);
				let canSell = false;
				for (let i = 0; i < 4; i++) {
					if (requirements[i] >= 0 && player.resources[i] > 0) {
						canSell = true;
						break;
					}
				}
				if (canSell) {
					updates.push(`prompt:${this.turnOf}:market:${tile.type === 'market_small' ? 0 : 1}:${tile.market[0]}`);
				} else {
					phaseChange = Con.PHASE_HELPER;
				}
			}
			break;
			case 'post':
				if (false) { // TODO: if has post doubling card, offer use
				} else {
					bufferedPlay = {doAction: true, actionDetail: 1};
				}
			break;
			case 'palace': {
				this.canAfford = 0;
				const maxBuy = 1; // TODO doubling card
				// Check for each possible purchase if player can afford it
				let cost: false | PalaceCost = false;
				buyRuns: for (let run = 1; run <= maxBuy; run++) {
					cost = getPalaceCost(tile.diamonds, run);
					if (cost === false) {
						break buyRuns;
					}
					const canBuy = checkPalacePayment(player.resources, cost);
					if (canBuy !== true && canBuy !== 'over') {
						break buyRuns;
					}
					this.canAfford++;
				}
				// Resolve conclusion
				if (this.canAfford >= 1) {
					updates.push(`prompt:${this.turnOf}:palace:${this.canAfford}:${tile.diamonds}`);
				} else {
					if (cost === false) {
						updates.push(`info:noDiamonds`);
					} else {
						updates.push(`info:tooExpensive`);
					}
					bufferedPlay = {doAction: false, actionDetail: 0};
				}
			} break;
			case 'dealer': {
				this.canAfford = 0;
				this.canAfford = 0;
				const maxBuy = 1; // TODO doubling card
				let cost1 = getDealerCost(tile.diamonds, 1);
				let cost2 = getDealerCost(tile.diamonds, 2);
				if (cost1 === false) {
					updates.push(`info:noDiamonds`);
				} else if (player.money < cost1) {
					updates.push(`info:tooExpensive`);
				} else if (maxBuy < 2 || cost2 === false || player.money < cost2) {
					this.canAfford = 1;
				} else {
					this.canAfford = 2;
				}
				// Resolve conclusion
				if (this.canAfford >= 1) {
					updates.push(`prompt:${this.turnOf}:dealer:${this.canAfford}:${tile.diamonds}`);
				} else {
					bufferedPlay = {doAction: false, actionDetail: 0};
				}
			} break;
			case 'black_market':
				this.subphase = 1;
				const [diceUpdates, offerReroll] = this.diceRoll(player, this.actionLocation!, 11);
				updates.push(...diceUpdates);
				if (!offerReroll) {
					bufferedPlay = {doAction: false};
				}
			break;
			case 'teahouse':
				this.subphase = 0;
				updates.push(`prompt:${this.turnOf}:teahouseBet`);
			break;
			case 'mosque_small': case 'mosque_large':
				this.canAfford = 0;
				const types = mosqueCardTypes(tile);
				for (const [columnI, type] of types.entries()) {
					const topCard = tile.mosqueTile[columnI].at(-1);
					if (topCard !== undefined && !player.mosques[type] && player.resources[type] >= topCard) {
						this.canAfford |= columnI === 1 ? 2 : 1;
					}
				}
				if (this.canAfford) {
					updates.push(`prompt:${this.turnOf}:mosque:${types.join(':')}:${this.canAfford}`);
				} else {
					phaseChange = Con.PHASE_HELPER;
				}
			break;
			default: phaseChange = Con.PHASE_HELPER;
		}
		this.pushPlayerMapSymmetric(currPlayerMap, updates);
		return [phaseChange, bufferedPlay];
	}

	processTileAction(bufferedPlay: Play, tile: Tile, player: Player, currPlayerMap: ReturnPlayerMap): [number, Play] {
		if (bufferedPlay.doAction === undefined)
			throw new Error('doAction expected to not be undefined');
		const updates: ReturnPlayer[] = [];
		let phaseChange = Con.PHASE_TILE;
		let newBufferedPlay: Play = {};
		switch (tile.type) {
			case 'jail':
				if (bufferedPlay.doAction === false) {
					phaseChange = Con.PHASE_HELPER;
				} else {
					if (tile.family.includes(player.id)) {
						tile.family.splice(tile.family.indexOf(player.id), 1);
						this.tiles[bufferedPlay.actionDetail!].family.push(player.id);
						this.pushPlayerMapSymmetric(currPlayerMap, [
							`member:${player.id}:${bufferedPlay.actionDetail!}`]);
					}
					this.actionLocation = bufferedPlay.actionDetail!;
					if (this.tiles[this.actionLocation].type === 'fountain') {
						this.pushPlayerMapSymmetric(currPlayerMap, this.processFountain(player));
						phaseChange = Con.PHASE_HELPER;
					} else {
						[phaseChange, newBufferedPlay] = this.initializeTileAction(this.tiles[this.actionLocation], player, currPlayerMap);
					}
				}
			break;
			case 'warehouse_1': case 'warehouse_2': case 'warehouse_3': if (bufferedPlay.doAction) {
				player.money -= 2;
				player.resources[bufferedPlay.actionDetail!] = Math.min(player.resources[bufferedPlay.actionDetail!] + 1, player.capacity);
				updates.push(
					`money:${this.turnOf}:${player.money}`,
					`res:${this.turnOf}:${JSON.stringify(player.resources)}`);
			}
			phaseChange = Con.PHASE_HELPER;
			break;
			case 'upgrade': if (bufferedPlay.doAction) {
				player.money -= CART_UPGRADE_PRICE;
				player.capacity++;
				let diamondUpgrade: ReturnPlayer[] = [];
				if (player.capacity === 5) {
					player.diamonds++;
					diamondUpgrade.push(
						`tile:${this.actionLocation}:diamond:${tile.diamonds}`,
						`diamonds:${this.turnOf}:${player.diamonds}`);
				}
				updates.push(
					`money:${this.turnOf}:${player.money}`,
					`capacity:${this.turnOf}:${player.capacity}`,
					...diamondUpgrade);
			}
			phaseChange = Con.PHASE_HELPER;
			break;
			case 'market_small': case 'market_large': {
				const selling = bufferedPlay.actionMore as number[];
				let sold = 0;
				for (let i = 0; i < 4; i++) {
					sold += selling[i];
					this.removeResource(player, i, selling[i]);
				}
				if (sold >= 1) {
					player.money += getMarketReward(tile, sold);
					tile.market.push(...tile.market.splice(0, 1));
					updates.push(
						`money:${this.turnOf}:${player.money}`,
						`res:${this.turnOf}:${JSON.stringify(player.resources)}`,
						`tile:${this.actionLocation}:marketFlip:${tile.market[0]}`);
				}
			}
			phaseChange = Con.PHASE_HELPER;
			break;
			case 'post': if (bufferedPlay.doAction && bufferedPlay.actionDetail! >= 1) {
				for (let i = 1; i <= bufferedPlay.actionDetail!; i++) {
					const reward = POST_REWARD[tile.postState];
					player.money += reward.money;
					for (const [resource, amount] of reward.res.entries()) {
						this.addResource(player, resource, amount);
					}
					tile.postState = (tile.postState + 1) % POST_REWARD.length;
					if (i === 2)
						updates.push(...this.discardCard(player, Cards.DoublePost))
					updates.push(
						`money:${this.turnOf}:${player.money}`,
						`res:${this.turnOf}:${JSON.stringify(player.resources)}`,
						`tile:${this.actionLocation}:postFlip:${tile.postState}`);
				}
			}
			phaseChange = Con.PHASE_HELPER;
			break;
			case 'palace': if (bufferedPlay.doAction && bufferedPlay.actionDetail! >= 1) {
				let payment: number[] = bufferedPlay.actionMore;
				for (const [res, amount] of payment.entries()) {
					this.removeResource(player, res, amount);
				}
				player.diamonds += bufferedPlay.actionDetail!;
				tile.diamonds += bufferedPlay.actionDetail!;
				if (bufferedPlay.actionDetail === 2)
					updates.push(...this.discardCard(player, Cards.DoublePalace))
				updates.push(
					`res:${this.turnOf}:${JSON.stringify(player.resources)}`,
					`tile:${this.actionLocation}:diamond:${tile.diamonds}`,
					`diamonds:${this.turnOf}:${player.diamonds}`);
			}
			phaseChange = Con.PHASE_HELPER;
			break;
			case 'dealer': if (bufferedPlay.doAction && bufferedPlay.actionDetail! >= 1) {
				player.money -= getDealerCost(tile.diamonds, bufferedPlay.actionDetail!) || 0;
				player.diamonds += bufferedPlay.actionDetail!;
				tile.diamonds += bufferedPlay.actionDetail!;
				if (bufferedPlay.actionDetail === 2)
					updates.push(...this.discardCard(player, Cards.DoubleDealer))
				updates.push(
					`money:${this.turnOf}:${player.money}`,
					`tile:${this.actionLocation}:diamond:${tile.diamonds}`,
					`diamonds:${this.turnOf}:${player.diamonds}`);
			}
			phaseChange = Con.PHASE_HELPER;
			break;
			case 'black_market': case 'teahouse':
				let resolveTeahouse = false;
				if (this.subphase === 0) { // Teahouse number chosen
					this.teahouseBet = bufferedPlay.actionDetail || 3;
					const [diceUpdates, offerReroll] = this.diceRoll(player, this.actionLocation!, this.teahouseBet);
					updates.push(
						`info:bet:${this.turnOf}:${this.teahouseBet}`,
						...diceUpdates);
					if (offerReroll) {
						this.subphase = 1;
					} else {
						resolveTeahouse = true;
					}
				}
				else if (this.subphase === 1) { // 1: change dice 1 to 4, 2: change dice 2 to 4, 3: reroll
					if (bufferedPlay.doAction) {
						if (bufferedPlay.actionDetail! in [0, 1]) {
							const newDice = [-1, -1];
							this.dice[bufferedPlay.actionDetail!] = 4;
							newDice[bufferedPlay.actionDetail!] = 4;
							updates.push(`dice:${this.actionLocation}:${newDice.join(':')}`);
						} else if (bufferedPlay.actionDetail === 2) {
							updates.push(...this.diceRoll(player, this.actionLocation!)[0]);
						}
					}
					if (tile.type === 'teahouse') {
						resolveTeahouse = true;
					} else {
						this.subphase = 2;
						updates.push(`prompt:${this.turnOf}:blackMarketBonus`);
					}
				}
				else if (this.subphase === 2) { // Black market choose extra resource
					if (bufferedPlay.doAction) {
						this.addResource(player, bufferedPlay.actionDetail!, 1);
					}
					const rings = Math.floor((this.dice[0] + this.dice[1] - 5) / 2);
					if (rings >= 1)
						this.addResource(player, R_RING, rings);
					updates.push(`res:${this.turnOf}:${JSON.stringify(player.resources)}`);
					phaseChange = Con.PHASE_HELPER;
				}
				if (resolveTeahouse) {
					player.money += this.dice[0] + this.dice[1] >= this.teahouseBet
						? this.teahouseBet
						: 2;
					updates.push(`money:${this.turnOf}:${player.money}`);
					phaseChange = Con.PHASE_HELPER;
				}
			break;
			case 'mosque_small': case 'mosque_large': if (bufferedPlay.doAction) {
				const types = mosqueCardTypes(tile);
				const type = (types)[bufferedPlay.actionDetail!];
				this.removeResource(player, type, 1);
				player.mosques[type] = true;
				const cost = tile.mosqueTile[bufferedPlay.actionDetail!].pop();
				let extraUpdate: ReturnPlayer[] = [];
				if (type === M_BLUE) {
					player.assistants++;
					extraUpdate.push(`assStack:${this.turnOf}:${player.assistants}`);
				}
				if (player.mosques[types[0]] && player.mosques[types[1]]) {
					player.diamonds++;
					extraUpdate.push(
						`tile:${this.actionLocation}:diamond:${tile.diamonds}`,
						`diamonds:${this.turnOf}:${player.diamonds}`);
				}
				updates.push(
					`res:${this.turnOf}:${JSON.stringify(player.resources)}`,
					`tile:${this.actionLocation}:mosqueDeplete:${bufferedPlay.actionDetail}`,
					`mosque:${this.turnOf}:${type}:${cost}`,
					...extraUpdate);
			}
			phaseChange = Con.PHASE_HELPER;
			break;
		}
		this.pushPlayerMapSymmetric(currPlayerMap, updates);
		return [phaseChange, newBufferedPlay];
	}

	processFountain(player: Player): ReturnPlayer[] {
		const updates: ReturnPlayer[] = [];
		for (let t = 0; t < this.tiles.length; t++) {
			const tile = this.tiles[t];
			if (tile.type === 'fountain') {
				continue;
			}
			const assistantI = tile.assistants.findIndex(assistant => assistant === this.turnOf);
			if (assistantI !== -1) {
				tile.assistants.splice(assistantI, 1);
				player.assistants++;
				updates.push(`assTile:${t}:rem:` + this.turnOf)
			}
		}
		updates.push(`assStack:${this.turnOf}:${player.assistants}`);
		return updates;
	}

	addResource(player: Player, resource: number, amount: number) {
		player.resources[resource] = Math.min(player.resources[resource] + amount, player.capacity);
	}

	removeResource(player: Player, resource: number, amount: number) {
		player.resources[resource] = Math.max(player.resources[resource] - amount, 0);
	}

	diceRoll(player: Player, tile: number, rerollIfLowerThan?: number): [ReturnPlayer[], boolean] {
		this.dice = [randomInt(1, 6), randomInt(1, 6)];
		const updates = [`dice:${tile}:${this.dice[0]}:${this.dice[1]}`];
		console.log(player.mosques.join(', '));
		console.log(rerollIfLowerThan, player.mosques[M_RED], this.dice[0] + this.dice[1]);
		if (rerollIfLowerThan && player.mosques[M_RED] && this.dice[0] + this.dice[1] < rerollIfLowerThan) {
			updates.push(`prompt:${this.turnOf}:reroll`);
			return [updates, true];
		} else {
			return [updates, false];
		}
	}

	play(playerKey: number, playCommand: string): string | true {
		if (this.bufferedPlay || this.round === 0 || playerKey !== this.turnOf) {
			console.log(!!this.bufferedPlay, this.round, playerKey, this.turnOf);
			return `It is not your time`;
		}
		const player = this.players[this.turnOf];
		const [commandName, detail] = splitTail(playCommand, ':');
		if (commandName === 'move' && this.phase === Con.PHASE_MOVEMENT) {
			const target = parseInt(detail);
			if (isNaN(target) || target < 0 || target >= 16) {
				return `Invalid movement target "${detail}"`;
			}
			const distance = taxiDistance(player.merchantPos, target);
			if (distance >= 1 && distance <= 2) {
				this.bufferedPlay = {moveTarget: target};
				return true;
			}
			else if (distance === 0 && player.hand.includes(Cards.Move0)) {
				this.bufferedPlay = {moveTarget: target, actionMore: Cards.Move0};
				return true;
			}
			else if (distance >= 3 && distance <= 4 && player.hand.includes(Cards.Move3to4)) {
				this.bufferedPlay = {moveTarget: target, actionMore: Cards.Move3to4};
				return true;
			}
			else {
				return `Tile not in range: ${target}`;
			}
		}
		if (commandName === 'card' && this.phase === Con.PHASE_MOVEMENT) {
			const [card, ...extra] = detail.split(':');
			if (card === Cards.CollectAssistant || card === M_YELLOW.toString()) {
				const target = parseInt(extra[0])
				if (card === M_YELLOW.toString()) {
					if (player.money < 2)
						return `Not enough money`;
					if (!player.mosques[M_YELLOW])
						return `Yellow Mosque tile not owned`;
				} else {
					if (!player.hand.includes(Cards.CollectAssistant))
						return `Collect Assistant card not owned`;
				}
				if (isNaN(target) || target < 0 || target >= 16)
					return `Invalid collection target: ${extra[0]}`;
				if (!this.tiles[target].assistants.includes(player.id))
					return `No assistant at ${target}`;
				this.bufferedPlay = {useCard: true, card, actionDetail: target};
				return true;
			} else if (card === Cards.Money) {
				if (!player.hand.includes(Cards.Money))
					return `Money card not owned`;
				this.bufferedPlay = {useCard: true, card};
				return true;
			} else if (card === Cards.Resource) {
				const res = parseInt(extra[0])
				if (!player.hand.includes(Cards.Money))
					return `Money card not owned`;
				if (isNaN(res) || res < 0 || res >= 4)
					return `Invalid resource: ${extra[0]}`;
				if (player.resources[res] >= player.capacity)
					return `Already have maximum ${Con.RESOURCE_NAME[res]}: ${player.resources[res]}/${player.capacity}`;
				this.bufferedPlay = {useCard: true, card, actionDetail: res};
				return true;
			} else if (card === Cards.JailMember) {
				if (!player.hand.includes(Cards.JailMember))
					return `Jail Member card not owned`;
				for (const tile of this.tiles) {
					if (tile.family.includes(player.id)) {
						if (tile.type === 'jail')
							return `Family member already in jail`;
						else {
							this.bufferedPlay = {useCard: true, card, actionDetail: tile.id};
							return true;
						}
					}
				}
				return `Family member not found for ${player.id}! Server error`;
			} else {
				return `Invalid card: ${card}`;
			}
		}
		else if (commandName === 'pay' && this.phase === Con.PHASE_PAY) {
			this.bufferedPlay = {pay: detail === '1'};
			return true;
		}
		else if (commandName === 'action' && this.phase === Con.PHASE_TILE) {
			const target = parseInt(detail);
			if (typeof this.actionLocation !== 'number')
				throw new Error("actionLocation not set in tile phase, play, commandName === 'action'");
			const tile = this.tiles[this.actionLocation];
			switch (tile.type) {
				case 'jail':
					if (target === -1) {
						this.bufferedPlay = {doAction: false};
						return true;
					} else if (this.tiles[target].type === 'jail') {
						return `Cannot send your family member from jail to jail`;
					} else if (isNaN(target) || target < 0 || target >= 16) {
						return `Invalid target location: ${detail}`;
					} else {
						this.bufferedPlay = {doAction: true, actionDetail: target};
						return true;
					}
				case 'warehouse_1': case 'warehouse_2': case 'warehouse_3':
					if (target === -1) { // Don't pay for extra resource
						this.bufferedPlay = {doAction: true};
						return true;
					} else if (target in [0,1,2,3]) { // Choose extra resource from mosque tile
						this.bufferedPlay = {doAction: true, actionDetail: target};
						return true;
					}
					return `Invalid warehouse action detail: ${detail}`;
				case 'upgrade': // Confirm or refuse
					this.bufferedPlay = {doAction: target === 1};
					return true;
				case 'market_small': case 'market_large': {
					const selling = detail.split(':').map(i => parseInt(i));
					if (selling.length !== 4 || selling.some(num => isNaN(num) || num < 0)) {
						return `Invalid market format: ${detail}`;
					}
					const requirements = getMarketCost(tile);
					for (let i = 0; i < 4; i++) {
						if (selling[i] > player.resources[i]) {
							return `Not enough ${Con.RESOURCE_NAME[i]}. Trying to sell ${selling[i]}, have ${player.resources[i]}`;
						} else if (selling[i] > requirements[i]) {
							return `Selling too much ${Con.RESOURCE_NAME[i]}. Trying to sell ${selling[i]}, market max ${requirements[i]}`;
						}
					}
					this.bufferedPlay = {doAction: true, actionMore: selling};
					return true;
				}
				case 'black_market': case 'teahouse':
					// Choose number 3-12 for teahouse
					if (this.subphase === 0) {
						if (target >= 3 && target <= 12) {
							this.bufferedPlay = {doAction: true, actionDetail: target};
							return true;
						} else {
							return `Invalid number ${detail}`;
						}
					}
					// 0: change dice 1 to 4, 1: change dice 2 to 4, 2: reroll
					if (this.subphase === 1) {
						this.bufferedPlay = {doAction: target in [0,1,2], actionDetail: target};
						return true;
					// Choose resource at black market
					} else if (this.subphase === 2) {
						this.bufferedPlay = {doAction: target in [1,2,3], actionDetail: target};
						return true;
					}
				case 'jail': // Choose location for family member
					if (isNaN(target) || target < 0 || target >= 16) {
						return `Invalid family member target "${detail}"`;
					}
					if (target === player.merchantPos) {
						return `Family member can't stay in jail`;
					}
					this.bufferedPlay = {doAction: true, actionDetail: target};
					return true;
				case 'palace': case 'dealer': case 'post': // Choose whether to do action and use bonus card for extra action
					if (target >= 0 && target <= this.canAfford) {
						if (target >= 1 && tile.type === 'palace') { // Validate chosen resources
							const payment = detail.split(':').filter((_, i) => i >= 1).map(i => parseInt(i));
							if (payment.length != 4) {
								return `Invalid palace detail format: ${detail}`;
							}
							const cost = getPalaceCost(tile.diamonds, target);
							if (cost === false) {
								return `Not that many diamonds remain (${target})`
							}
							const canPay = checkPalacePayment(player.resources, cost, payment);
							if (typeof canPay === 'number') {
								return `Can't pay ${Con.RESOURCE_NAME[canPay]} for ${target} diamonds ` +
									`(own ${player.resources[canPay]}, tried ${payment[canPay]}, need ${cost[canPay]})`;
							}
							else if (canPay === 'any') {
								return `Can't pay rainbow resource for ${target} diamonds (need ${cost.any} rainbow)`;
							}
							else if (canPay === 'over') {
								return `Overpaid for ${target} diamonds (need ${cost.any} rainbow)`;
							}
							else if (canPay === true) {
								this.bufferedPlay = {doAction: target >= 1, actionDetail: target, actionMore: payment};
								return true;
							}
						} else {
							this.bufferedPlay = {doAction: target >= 1, actionDetail: target};
						}
						return true;
					}
					return `You cannot afford ${target} purchases or you don't have the bonus card`;
				case 'mosque_small': case 'mosque_large':
					if (target === -1 || target === 0 && this.canAfford & 1 || target === 1 && this.canAfford & 2) {
						this.bufferedPlay = {doAction: target >= 0, actionDetail: target};
						return true;
					}
					return `You don't have the resources for ${target === 1 ? 'LEFT' : target === 2 ? 'RIGHT' : 'INVALID'} mosque tile`;
				default: return `Invalid active tile "${tile.type}"`;
			}
		}
		else if (commandName === 'helper' && this.phase === Con.PHASE_HELPER) {
			const helper = this.helperEncounters[this.currentHelper];
			const [pay, currency, card] = detail.split(':');
			if (this.isPayingHelper) { // Payment
				if (pay !== 'payment') {
					return `You are paying, but you are trying to ${pay}`;
				}
				if (currency === 'money' && player.money >= 2) {
					this.bufferedPlay = {acceptHelper: true, helperPayment: 'money'};
				}
				else if (helper === Con.GOVERNOR) {
					if (currency === 'card' && player.hand.includes(card)) {
						this.bufferedPlay = {acceptHelper: true, helperPayment: 'card', card};
					}
				}
				else if (helper === Con.SMUGGLER) {
					const res = parseInt(currency);
					if (res >= 0 && res <= 3 && player.resources[res] >= 1) {
						this.bufferedPlay = {acceptHelper: true, helperPayment: res};
					}
				}
				if (this.bufferedPlay) {
					return true;
				} else {
					return `Invalid payment ${currency}:${card}`;
				}
			} else { // Choice of benefit
				if (pay === 'reject') {
					if (typeof helper === 'number') {
						this.bufferedPlay = {acceptHelper: true, helperGain: 'money'};
					} else {
						this.bufferedPlay = {acceptHelper: false};
					}
					return true;
				} else if (pay !== 'gain') {
					return `You are gaining, but you are trying to ${pay}`;
				}
				let canCard = this.deck.length >= 1 || this.discard.length >= 1;
				if (typeof helper === 'number') {
					if (currency === 'card' && canCard || currency === 'money') {
						this.bufferedPlay = {acceptHelper: true, helperGain: currency};
					}
				}
				else if (helper === Con.GOVERNOR) {
					if (currency === 'card' && canCard) {
						this.bufferedPlay = {acceptHelper: true, helperGain: 'card'};
					}
				}
				else if (helper === Con.SMUGGLER) {
					const res = parseInt(currency);
					if (res >= 0 && res <= 3 && player.resources[res] < player.capacity) {
						this.bufferedPlay = {acceptHelper: true, helperGain: res};
					}
				}
				if (this.bufferedPlay) {
					return true;
				} else {
					return `Invalid gain ${currency}`;
				}
			}
		}
		else {
			return `Invalid play command "${commandName}" at phase "${Con.PHASE_DEBUG_NAME[this.phase] ?? 'ERROR'}"`;
		}
	}

	newPlayerMap(): ReturnPlayerMap {
		return Array(this.playerCount + 1).fill(0).map(_ => []);
	}

	pushPlayerMapMap(onto: ReturnPlayerMap, toPush: ReturnPlayerMap): ReturnPlayerMap {
		for (let key in onto) {
			if (toPush[key] && onto[key]) {
				onto[key].push(...toPush[key]);
			}
		}
		return toPush;
	}

	// Pushes items into every array in ReturnPlayerMap
	pushPlayerMapSymmetric(onto: ReturnPlayerMap, items: ReturnPlayer[]): ReturnPlayer[] {
		for (let key in onto) {
			if (onto[key]) {
				onto[key].push(...items);
			}
		}
		return items;
	}

	// Takes `hand` array and creates a copy for every player - by default invisible to all but `player`
	handForPlayers<T>(player: number, hand: Card[], handTransform: (cards: Card[]) => T): PlayerMap<T> {
		const playerMap: PlayerMap<T> = [];
		for (let i = 0; i < this.playerCount + 1; i++) {
			if (i === player) {
				playerMap[i] = handTransform(hand);
			} else {
				playerMap[i] = handTransform(Array(hand.length).fill(Cards.Back));
			}
		}
		return playerMap;
	}

	getFreshDeck(): Card[] {
		return [
			Cards.Resource, Cards.Resource, Cards.Resource, Cards.Resource,
			Cards.Money, Cards.Money, Cards.Money, Cards.Money,
			Cards.DoublePalace, Cards.DoublePalace,
			Cards.DoublePost, Cards.DoublePost,
			Cards.DoubleDealer, Cards.DoubleDealer,
			Cards.JailMember, Cards.JailMember,
			Cards.Move0, Cards.Move0,
			Cards.Move3to4, Cards.Move3to4, Cards.Move3to4, Cards.Move3to4,
			Cards.CollectAssistant, Cards.CollectAssistant,
			Cards.FreeMarket, Cards.FreeMarket,
		];
	}

	shuffleDiscardIntoDeck() {
		this.deck.unshift(...shuffle(this.discard));
		this.discard.splice(0);
	}

	dealCard(player: Player): [false | Card, ReturnPlayerMap] {
		const map = this.newPlayerMap();
		if (this.deck.length === 0) {
			this.shuffleDiscardIntoDeck();
			this.pushPlayerMapSymmetric(map, [`shuffle:${this.deck.length}`]);
		}
		const card = this.deck.pop();
		if (card === undefined) {
			return [false, []];
		} else {
			player.hand.push(card);
			this.pushPlayerMapMap(map,
				this.handForPlayers(player.id, [card], cards => [`draw:${player.id}:draw:${cards[0]}`])
			);
			if (this.deck.length === 0 && this.discard.length >= 1) {
				this.shuffleDiscardIntoDeck();
				this.pushPlayerMapSymmetric(map, [`shuffle:${this.deck.length}`]);
			}
			return [card, map];
		}
	}

	discardCard(player: Player, card?: Card): string[] {
		if (card === undefined)
			return [];
		const cardIndex = player.hand.indexOf(card);
		if (cardIndex === -1) {
			return [];
		} else {
			this.discard.push(...player.hand.splice(cardIndex, 1));
			const result = [`discard:${player.id}:${card}`];
			if (this.deck.length === 0) {
				this.shuffleDiscardIntoDeck();
				result.push(`shuffle:${this.deck.length}`);
			}
			return result;
		}
	}
}