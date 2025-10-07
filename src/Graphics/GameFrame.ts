import WSUser from "Network/WSUser";
import { addElementClass, splitIntoNumberJson } from "./lib";
import { M_YELLOW, Player, PLAYER_SPECTATOR_KEY, ReturnPlayer } from "Game/Game";
import { Card, Cards } from "Game/Card";
import HandPlay from "./HandPlay";
import Table from "./Table";
import { Dict, splitTail, splitParse, taxiDistance, sum } from "commonLib";
import { checkPalacePayment, getDealerCost, getPalaceCost, MARKET_COST, MARKET_REWARD, PalaceCost, Tile } from "Game/Tile";
import PlayerBoard from "./PlayerBoard";
import { GOVERNOR, PHASE_MOVEMENT, SMUGGLER } from "constancio/Constants";

type PlayerFrame = Player & {
	frame: HTMLDivElement,
	nameElem: HTMLDivElement,
	board?: PlayerBoard,
};

export default class GameFrame {
	private frameRoot: HTMLDivElement;
	private mainRow: HTMLDivElement;
	private belowRow: HTMLDivElement;
	private belowRowPlayers: HTMLDivElement;
	private initialized: boolean = false;
	private occupied: boolean = false;
	private updateQueue: ReturnPlayer[] = [];
	private handPlay: HandPlay | null;

	// Game logic
	private players: PlayerFrame[] = [];
	private turnOf: number = -1;
	private phase: number = 0;
	private subphase: number = 0;
	private table: Table;
	private tileSelection?: (tile: number) => boolean;
	private cardSelection?: (cardType: string | number) => void;
	private diceState = [1, 1];
	// Player holds move by 0 or 3-4 cards
	private has0: boolean = false;
	private has34: boolean = false;

	constructor(
		private root: HTMLBodyElement,
		private wsUser: WSUser,
		private playerCount: number,
		private playerKey: number | typeof PLAYER_SPECTATOR_KEY,
	) {
		this.frameRoot = addElementClass(root, 'div', undefined, 'game-frame');
		this.initializeFrame();
	}

	addBelowRow() {
		this.belowRow = addElementClass(this.frameRoot, 'div', `game-row below-row has-subrows`);
		this.belowRowPlayers = addElementClass(this.belowRow, 'div', `subrow player-container`);
	}

	initializeFrame() {
		this.frameRoot.classList.add('player-count-' + this.playerCount);
		this.mainRow = addElementClass(this.frameRoot, 'div', `game-row main-row`);
		this.table = new Table(this.mainRow, this, this.playerKey);
		// Players below table
		this.addBelowRow();
		this.initializePlayerFrame(this.belowRowPlayers, this.playerKey === 0 ? 0 : 1);
		this.initializePlayerFrame(this.belowRowPlayers, this.playerKey === 0 ? 1 : 0);
		// Handplay
		if (this.playerKey !== PLAYER_SPECTATOR_KEY) {
			this.handPlay = new HandPlay(this.belowRow, (cards) =>
				this.playHand(cards)
			);
		}
		this.updateTurnDisplay();
	}

	onTileClick(tile: number): boolean {
		if (this.turnOf === this.playerKey && this.tileSelection)
			return this.tileSelection(tile);
		else
			return true;
	}

	onCardClick(cardType: string) {
		if (this.turnOf === this.playerKey && this.cardSelection) {
			return this.cardSelection(cardType)
		}
		return true;
	}

	onMosqueClick(cardType: number) {
		if (this.turnOf === this.playerKey && this.cardSelection) {
			return this.cardSelection(cardType)
		}
		return true;
	}

	updateTurnDisplay(display?: string) {
		if (this.handPlay) {
			this.handPlay?.turnUpdate(
				this.turnOf === this.playerKey ? true : undefined,
				this.players[this.turnOf]?.username
			);
		}
	}

	initializePlayerFrame(parent: HTMLElement, pId: number) {
		const playerFrame = addElementClass(parent, 'div',
			`player player-${pId+1}` + (pId === this.playerKey ? ' you' : ''), `player-${pId+1}`
		);
		this.players[pId] = {
			id: pId,
			username: 'Waiting',
			hand: [],
			diamonds: 0,
			maxDiamonds: 0,
			money: 0,
			merchantPos: 0,
			mosques: [false, false, false, false],
			capacity: 0,
			resources: [0, 0, 0, 0],
			assistants: 4,
			frame: playerFrame,
			nameElem: addElementClass(playerFrame, 'div', 'nametag'),
			board: undefined,
		};
		this.players[pId].board = new PlayerBoard(
			this.players[pId].frame,
			pId === this.playerKey ? this : null,
			this.players[pId], pId === this.playerKey
		);
		if (pId === this.playerKey) {
			(window as any).gboard = this;
			(window as any).pboard = this.players[pId].board;
		}
		else {
			(window as any).otherboard = this.players[pId].board;
		}
	}

	async drawPlayer(player: PlayerFrame, animate: boolean) {
		this.drawName(player);
		if (player.board) {
			player.board.redrawBoard();
		}
		await this.table.movePlayer(player, animate);
	}

	drawName(player: PlayerFrame) {
		player.nameElem.innerText = `${player.username}`;
	}

	playHand(cards: Card[]) {
		this.wsUser.send('play:hand:' + cards.join(','));
	}

	renderUpdate(updates: ReturnPlayer[]) {
		if (updates.length >= 1) {
			this.updateQueue.push(...updates);
			if (!this.occupied) {
				this.renderLoop(this.initialized);
				this.initialized = true;
			}
		}
	}

	activateMoveSelection() {
		if (typeof this.playerKey === 'number' && this.players[this.playerKey]) {
			const player = this.players[this.playerKey];
			const board = player.board;
			const has0 = board?.activateGlow([Cards.Move0], false, 'red') ?? false;
			const has34 = board?.activateGlow([Cards.Move3to4], false, 'red') ?? false;
			this.tileSelection = (tile: number) => {
				const distance = taxiDistance(player.merchantPos, tile);
				if (
					distance >= 1 && distance <= 2
					|| distance === 0 && has0
					|| distance >= 3 && distance <= 4 && has34
				) {
					this.wsUser.send(`play:move:${tile}`);
					return true;
				}
				else {
					return false;
				}
			}
			this.table.activateSelection(true, this.players[this.playerKey].merchantPos, has0, has34);
		}
	}

	deactivateSelection() {
		delete this.tileSelection;
		if (typeof this.playerKey === 'number' && this.players[this.playerKey]) {
			this.players[this.playerKey].board?.deactivateGlow();
		}
		this.table.activateSelection(false);
	}

	activateCardSelection() {
		if (typeof this.playerKey === 'number' && this.players[this.playerKey]) {
			const player = this.players[this.playerKey];
			const board = player.board;
			const isMemberInJail = this.table.isMemberInJail(this.playerKey);
			let tableAssistants = this.table.getAllAssistants(this.playerKey);
			const moneyForMosque = player.money >= 2;
			const glowCards = [Cards.Resource, Cards.Money];
			if (!isMemberInJail)
				glowCards.push(Cards.JailMember);
			if (tableAssistants.length >= 1) {
				glowCards.push(Cards.CollectAssistant)
				if (moneyForMosque)
					board?.activateMosqueGlow([M_YELLOW], true, 'blue');
			}
			board?.activateGlow(glowCards, true, 'blue');
			this.cardSelection = (cardType: string | number) => {
				if (cardType === Cards.Resource) {
					this.cardResourcePrompt();
				} else if (cardType === Cards.Money) {
					this.wsUser.send(`play:card:${Cards.Money}`);
					player.money += 5;
					this.activateCardSelection(); // might afford Yellow Mosque
				} else if (cardType === Cards.JailMember && !isMemberInJail) {
					this.wsUser.send(`play:card:${Cards.JailMember}`);
					board?.deactivateGlow([Cards.JailMember]);
				} else if (tableAssistants.length >= 1 && (
					cardType === Cards.CollectAssistant
					|| cardType === M_YELLOW && moneyForMosque
				)) {
					this.collectAssistantPrompt();
				}
			}
		}
	}

	collectAssistantPrompt() {
		if (typeof this.playerKey === 'number' && this.players[this.playerKey]) {
			const player = this.players[this.playerKey];
			const board = player.board;
			board?.deactivateGlow('all');
			delete this.cardSelection;
			this.handPlay?.prompt('collectAss', () => {
				this.activateMoveSelection();
				this.activateCardSelection();
				return true;
			});
			const assistantList = this.table.getAllAssistants(this.playerKey)
			this.tileSelection = (tile: number) => {
				if (assistantList.includes(tile)) {
					this.wsUser.send(`play:card:${Cards.CollectAssistant}:${tile}`);
					this.activateMoveSelection();
					this.activateCardSelection();
					return true;
				}
				else {
					return false;
				}
			}
			this.table.activateSelection(true, assistantList, 'red');
		}
	}

	cardResourcePrompt() {
		if (typeof this.playerKey === 'number' && this.players[this.playerKey]) {
			const player = this.players[this.playerKey];
			const board = player.board;
			board?.deactivateGlow('all');
			delete this.cardSelection;
			this.handPlay?.prompt('cardResource', () => {
				this.activateCardSelection();
				return true;
			});
			this.singleResourceSelection(player, 1, true, (resource) => {
				this.wsUser.send(`play:card:${Cards.Resource}:${resource}`);
				this.handPlay?.hidePrompt();
				this.activateCardSelection();
			});
		}
	}

	async renderLoop(animate: boolean) {
		this.occupied = true;
		const playerRedraws: Dict<boolean> = {};
		while (this.updateQueue.length > 0) {
			const update = this.updateQueue.shift()!;
			console.log(update);
			const [command, tail] = splitTail(update, ':');
			if ('names' === command) {
				(JSON.parse(update.match(/:(.+)/)?.[1] ?? '[]') as string[]).forEach((name, i) => {
					this.players[i].username = name;
					this.drawName(this.players[i]);
				});
			}
			else if ('turnOf' === command) {
				[this.turnOf, this.phase, this.subphase] = splitParse(tail, ':', 'number', 'number', 'number');
				this.updateTurnDisplay();
				if (this.phase === PHASE_MOVEMENT) {
					this.table.hideDice(animate);
				}
				if (this.turnOf !== this.playerKey) {
					this.deactivateSelection();
					if (this.playerKey !== 's') {
						this.handPlay?.hidePrompt();
						const board = this.players[this.playerKey].board;
						board?.cancelResourceSelection();
					}
					delete this.tileSelection;
				} else if (this.turnOf === this.playerKey && this.phase === PHASE_MOVEMENT) {
					const board = this.players[this.playerKey].board;
					this.activateMoveSelection();
					this.activateCardSelection();
				}
			}
			else if ('tiles' === command) {
				const tiles: Tile[] = JSON.parse(tail);
				this.table.initialize(tiles);
			}
			else if ('tile' === command) {
				const [tile, action, detail] = splitParse(tail, ':', 'number', 'string', 'number');
				if (action === 'postFlip') {
					await this.table.postFlip(tile, detail, animate);
				} else if (action === 'marketFlip') {
					await this.table.marketFlip(tile, detail, animate);
				} else if (action === 'mosqueDeplete') {
					await this.table.mosqueDeplete(tile, detail, animate);
				} else if (action === 'diamond') {
					await this.table.diamondTrack(tile, detail, animate);
				}
			}
			else if ('dice' === command) {
				const [tile, dice1, dice2] = splitParse(tail, ':', 'number', 'number', 'number');
				if (dice1 >= 1) this.diceState[0] = dice1;
				if (dice2 >= 1) this.diceState[1] = dice2;
				await this.table.rollDice(tile, [dice1, dice2], animate);
			}
			else if ('shuffle' === command) {
				await this.table.shuffle(parseInt(tail), animate);
			}
			else if ('draw' === command) {
				const [pId, type, card] = splitParse(tail, ':', 'number', 'string', 'string');
				const player = this.players[pId];
				const [sourceCard, sourcePos] = await this.table.cardDeckDeplete(type as any, animate);
				await player.board?.drawDeckCard(card, sourceCard, sourcePos, animate);
			}
			else if ('discard' === command) {
				const [pId, card] = splitParse(tail, ':', 'number', 'string');
				const player = this.players[pId];
				const targetPos = animate ? this.table.cardDeckDrawingBox('discard') : undefined;
				await player.board?.discardDeckCard(card, card, targetPos, animate);
				this.table.addDeckCard('discard', card);
			}
			else if ('player' === command) {
				const [pId, newPlayerObj] = splitIntoNumberJson(tail, ':');
				for (const key in newPlayerObj) {
					(this.players[pId] as any)[key] = newPlayerObj[key];
				}
				this.drawPlayer(this.players[pId], animate);
			}
			else if ('move' === command) {
				const [pId, merchantPos] = splitParse(tail, ':', 'number', 'number');
				const player = this.players[pId];
				player.merchantPos = merchantPos;
				await this.table.movePlayer(player, animate);
			}
			else if ('member' === command) {
				const [pId, pos] = splitParse(tail, ':', 'number', 'number');
				await this.table.moveFamily(pos, pId, animate);
			}
			else if ('helper' === command) {
				const [type, pos] = splitParse(tail, ':', 'string', 'number');
				if (type !== GOVERNOR && type !== SMUGGLER) {
					throw new Error(`Unknown helper "${type}"`);
				}
				await this.table.moveHelper(pos, type, animate);
			}
			else if ('assTile' === command) {
				const [tile, action, pId] = splitParse(tail, ':', 'number', 'string', 'number');
				if (action === 'add') {
					await this.table.addAssistant(tile, pId, animate);
				} else {
					await this.table.removeAssistant(tile, pId, animate);
				}
			}
			else if ('assStack' === command) {
				const [pId, assistants] = splitParse(tail, ':', 'number', 'number');
				const player = this.players[pId];
				player.assistants = assistants;
				await this.table.renderPlayerStack(player);
			}
			else if ('money' === command) {
				const [pId, money] = splitParse(tail, ':', 'number', 'number');
				this.players[pId].money = money;
				await this.players[pId].board?.setMoney(animate);
			}
			else if ('res' === command) {
				const [pId, resources] = splitIntoNumberJson(tail, ':');
				const player = this.players[pId];
				player.resources = resources;
				await player.board?.moveResourceStones(animate);
			}
			else if ('capacity' === command) {
				const [pId, capacity] = splitParse(tail, ':', 'number', 'number');
				this.players[pId].capacity = capacity;
				await this.players[pId].board?.redrawResourceTable();
			}
			else if ('diamonds' === command) {
				const [pId, amount] = splitParse(tail, ':', 'number', 'number');
				const player = this.players[pId];
				await player.board?.setDiamonds(amount, animate);
			}
			else if ('mosque' === command) {
				const [pId, type, cost] = splitParse(tail, ':', 'number', 'number', 'number');
				this.players[pId].mosques[type] = true;
				// after purchase, cost is visual so it doesn't matter so it doesn't matter that it's only in display
				this.players[pId].board?.addMosque(type, cost);
			}
			else if ('prompt' === command) {
				const [pId, type, extraStr] = splitParse(tail, ':', 'number', 'string', 'string');
				if (pId === this.playerKey) {
					const player = this.players[this.playerKey];
					let extra: any = extraStr;
					let response: null | ((confirm: any) => boolean) = null;
					if (type === 'pay') {
						response = (doPay) => {
							this.wsUser.send(`play:pay:` + (doPay ? '1' : '0'));
							return true;
						};
						extra = parseInt(extraStr);
					}
					else if (type === 'moveMember') {
						response = (_) => {
							this.wsUser.send(`play:action:-1`);
							this.deactivateSelection();
							return true;
						}
						this.tileSelection = (tile: number) => {
							if (this.playerKey !== 's' && tile === this.players[this.playerKey].merchantPos) {
								alert(`Already in jail`);
								return false;
							} else {
								this.wsUser.send(`play:action:${tile}`);
								this.handPlay?.hidePrompt();
								return true;
							}
						}
						this.table.activateSelection(true, player.merchantPos, 'all');
					}
					else if (type === 'upgrade') {
						response = (doAction) => {
							this.wsUser.send(`play:action:` + (doAction ? '1' : '0'));
							return true;
						};
					}
					else if (type === 'palace') {
						const [canAfford, diamondStart] = splitParse(extraStr, ':', 'number', 'number');

						const chosenAmounts = [0, 0, 0, 0];
						let buy2 = false;
						const cost1 = getPalaceCost(diamondStart, 1);
						const cost2 = getPalaceCost(diamondStart, 2);

						if (!cost1) {
							alert(`Unable to find cost for palace ${diamondStart}!`);
							throw new Error(`Unable to find cost for palace ${diamondStart}!`);
						}

						let promptExtra: string = 'notEnough';
						if (cost2) {
							player.board?.activateGlow([Cards.DoublePalace], true, 'red');
							this.cardSelection = (cardType: number | string) => {
								if (cardType === Cards.DoublePalace) {
									buy2 = !buy2;
									redrawPrompt();
								}
							}
						}
						const redrawPrompt = () =>
							this.handPlay?.prompt('palace', submit, [buy2 ? 2 : 1,
								buy2 && cost2 ? cost2 : cost1, promptExtra]);

						const selectionRanges: [number, number][] = [0, 1, 2, 3].map(i => [- (cost1[i] + cost1.any), 0]);
						const submit = (doAction: boolean) => {
							if (doAction) {
								this.wsUser.send(`play:action:${buy2 ? 2 : 1}:${chosenAmounts.join(':')}`);
							} else {
								this.wsUser.send(`play:action:0`);
							}
							player.board?.cancelResourceSelection();
							player.board?.deactivateGlow([Cards.DoublePalace]);
							return true;
						}
						const onResourceChange = (resource: number, change: number): true => {
							chosenAmounts[resource] = -change;
							if (buy2 && !cost2) {
								throw new Error('');
							}
							const canPay = buy2 && cost2
								? checkPalacePayment(player.resources, cost2, chosenAmounts)
								: checkPalacePayment(player.resources, cost1, chosenAmounts);
							
							if (canPay === 'over') {
								promptExtra = 'over';
							} else if (canPay === true) {
								promptExtra = 'buy';
							} else {
								promptExtra = 'notEnough'
							}
							redrawPrompt();
							
							return true;
						}
						redrawPrompt();
						player.board?.resourceSelection(true, selectionRanges, onResourceChange);
					}
					else if (type === 'dealer') {
						const [canAfford, diamondStart] = splitParse(extraStr, ':', 'number', 'number');

						const chosenAmounts = [0, 0, 0, 0];
						let buy2 = false;
						const cost1 = getDealerCost(diamondStart, 1);
						const cost2 = getDealerCost(diamondStart, 2);

						if (!cost1) {
							alert(`Unable to find cost for dealer ${diamondStart}!`);
							throw new Error(`Unable to find cost for dealer ${diamondStart}!`);
						}
						if (cost2) {
							player.board?.activateGlow([Cards.DoubleDealer], true, 'red');
							this.cardSelection = (cardType: number | string) => {
								if (cardType === Cards.DoublePalace) {
									buy2 = !buy2;
									redrawPrompt();
								}
							}
						}
						const redrawPrompt = () =>
							this.handPlay?.prompt('palace', submit, [buy2 ? 2 : 1,
								buy2 && cost2 ? cost2 : cost1]);
						
						const submit = (doAction: boolean) => {
							if (doAction) {
								this.wsUser.send(`play:action:${buy2 ? 2 : 1}`);
							} else {
								this.wsUser.send(`play:action:0`);
							}
							player.board?.deactivateGlow([Cards.DoubleDealer]);
							return true;
						}

						this.handPlay?.prompt('dealer', submit, [1, cost1]);
					}
					else if (type === 'market') {
						const chosenAmounts = [0, 0, 0, 0];
						const [type, card] = splitParse(extraStr, ':', 'number', 'number');
						const requirements = MARKET_COST[type][card];
						const rewards = MARKET_REWARD[type];
						const submit = (doAction: boolean) => {
							this.wsUser.send(`play:action:${doAction ? chosenAmounts.join(':') : '0:0:0:0'}`);
							player.board?.cancelResourceSelection();
							return true;
						}
						const onResourceChange = (resource: number, change: number): true => {
							chosenAmounts[resource] = -change;
							const total = sum(chosenAmounts);
							const reward = rewards[total - 1] ?? 0;
							this.handPlay?.prompt('market', submit, reward);
							return true;
						}
						this.handPlay?.prompt('market', submit, 0);
						player.board?.resourceSelection(true, requirements.map(i => [-i, 0]), onResourceChange);
					}
					else if (type === 'reroll') {
						response = (number) => {
							this.wsUser.send(`play:action:${number}`);
							return true;
						}
						extra = [...this.diceState];
					}
					else if (type === 'teahouseBet') {
						response = (number) => {
							this.wsUser.send(`play:action:${number}`);
							return true;
						}
					}
					else if (type === 'blackMarketBonus' || type === 'warehouseMosqueBonus') {
						response = (_) => {
							this.wsUser.send(`play:action:-1`);
							player.board?.cancelResourceSelection();
							return true;
						}
						this.singleResourceSelection(player, 1, type === 'warehouseMosqueBonus', (resource) => {
							this.wsUser.send(`play:action:${resource}`);
							this.handPlay?.hidePrompt();
						});
					}
					else if (type === 'mosque') {
						const [type1, type2, canAfford] = splitParse(extraStr, ':', 'number', 'number', 'number');
						extra = [
							canAfford & 1 ? type1 : false,
							canAfford & 2 ? type2 : false,
						];
						response = (column) => {
							this.wsUser.send(`play:action:${column}`);
							return true;
						}
					}
					else if (type === 'memberGain') {
						response = (currency: string | false) => {
							if (currency)
								this.wsUser.send(`play:helper:gain:${currency}`);
							else
								this.wsUser.send(`play:helper:reject`);
							return true;
						}
					}
					else if (type === GOVERNOR + 'Gain') {
						response = (gain: boolean) => {
							if (gain) {
								this.wsUser.send(`play:helper:gain:card`);
							} else {
								this.wsUser.send(`play:helper:reject`);
							}
							return true;
						}
					}
					else if (type === GOVERNOR + 'Payment') {
						extra = player.money >= 2;
						response = (gain: boolean) => {
							this.wsUser.send(`play:helper:payment:money`);
							return true;
						}
						// TODO select card
					}
					else if (type === SMUGGLER + 'Gain') {
						response = (_) => {
							this.wsUser.send(`play:helper:reject`);
							player.board?.cancelResourceSelection();
							return true;
						}
						this.singleResourceSelection(player, 1, true, (resource) => {
							this.wsUser.send(`play:helper:gain:${resource}`);
							this.handPlay?.hidePrompt();
						});
					}
					else if (type === SMUGGLER + 'Payment') {
						extra = player.money >= 2;
						response = (gain: boolean) => {
							this.wsUser.send(`play:helper:payment:money`);
							player.board?.cancelResourceSelection();
							return true;
						}
						this.singleResourceSelection(player, -1, true, (resource) => {
							this.wsUser.send(`play:helper:payment:${resource}`);
							this.handPlay?.hidePrompt();
						});
					}
					else {
						alert(`Unknown prompt ${type}`);
					}
					if (response)
						this.handPlay?.prompt(type, response, extra);
				}
			}
			else {
				console.log(`^ Unknown!`);
				//alert(`Unknown: ${update}`);
			}
		}
		if (!animate) {
		}
		this.occupied = false;
	}

	singleResourceSelection(player: PlayerFrame, change: number, allowRing: boolean, callback: (resource: number) => void) {
		const chArr: [number, number] = [change, change];
		player.board?.resourceSelection(false, [allowRing ? chArr : false, chArr, chArr, chArr], (resource, _) => {
			callback(resource);
			return 'cancel';
		});
	}

	async testDrawCard(pId: number, type: string, card: string, animate: boolean = true) {
		const player = this.players[pId];
		const [sourceCard, sourcePos] = await this.table.cardDeckDeplete(type as any, animate);
		await player.board?.drawDeckCard(card, sourceCard, sourcePos, animate);
	}

	async testDiscardCard(pId: number, card: string, animate: boolean = true) {
		const player = this.players[pId];
		const targetPos = animate ? this.table.cardDeckDrawingBox('discard') : undefined;
		await player.board?.discardDeckCard(card, card, targetPos, animate);
		this.table.addDeckCard('discard', card);
	}
}