import { Card, Cards } from "Game/Card";
import { addElementClass, createElementClass, wait } from "./lib";
import { CART_UPGRADE_PRICE, DEALER_COSTS, getMarketCost, getMarketReward, MARKET_COST, MARKET_REWARD, mosqueCardTypes, PALACE_COSTS, POST_REWARD, Tile, TileType } from "Game/Tile";
import { Player, PlayerKey, R_CLOTH, R_FRUIT, R_RING, R_SPICE } from "Game/Game";
import { ExactDict, ExactOptionalDict, taxiDistance } from "commonLib";
import { diceEmoji, inlineAny, moneySymbol, resourceEmoji, Helper, GOVERNOR, SMUGGLER, postEmoji, diamondEmoji, cardEmoji, prisonEmoji } from "constancio/Constants";
import { createAssistantStack, createPlayerStack, createTall, fillPlayerStack } from "./PlayerStack";
import createMosqueCard from "./MosqueCard";
import { createDeckCard } from "./DeckCard";

type TileFrame = Tile & {
	frame: HTMLDivElement,
	stacks: PositionedStack[],
	postStones: HTMLDivElement[],
	marketFrame?: HTMLElement,
	mosqueFrame?: HTMLElement,
	diamondFrame?: HTMLElement,
	x: number,
	y: number,
};

type ClickListener = {
	onTileClick: (tile: number) => boolean
};

const BETWEEN_STACKS = 4.2; // % between stacks on single tile
const STACK_LEFT = 0.4;
const MERCHANT_TOP = 8;
const ASSISTANT_TOP = 12.2;

const crossEmoji = String.fromCodePoint(10006);
const questionMarkEmoji = String.fromCodePoint(10068);
const diePips = [
	[false, false, false, false, true, false, false, false, false],
	[false, false, true, false, false, false, true, false, false],
	[false, false, true, false, true, false, true, false, false],
	[true, false, true, false, false, false, true, false, true],
	[true, false, true, false, true, false, true, false, true],
	[true, false, true, true, false, true, true, false, true],
]

const translatedTitles: ExactDict<TileType, string> = {
	fountain: "Fountain",
	jail: "Jail",
	warehouse_1: "Cloth Warehouse",
	warehouse_2: "Spice Warehouse",
	warehouse_3: "Fruit Warehouse",
	post: "Post",
	black_market: "Black Market",
	teahouse: "Teahouse",
	card: "Caravanserai",
	market_small: "Small Market",
	market_large: "Large Market",
	upgrade: "Cartwright",
	mosque_small: "Small Mosque",
	mosque_large: "Large Mosque",
	palace: "King's Palace",
	dealer: "Diamond Dealer",
}

// Stack positioning
type StackRectangle = {left: number, top: number, width: number, height: number};
type SharedPositions = {
	positions: StackRectangle[],
}
const xStart = 1.6;
const xStep = 15.9;
const yStart = 16.2;
const yStep = 16.05;
function addColumn(to: [number, number][], x: number, start: number, step: number, count: number) {
	for (let i = 0; i < count; i++) {
		to.push([x, start + step * i]);
	}
}
const BASIC_POSITIONS: StackRectangle[] = [ {left: xStart, top: yStart, width: 6, height: 4} ];
const MOSQUE_POSITIONS: StackRectangle[] = [
	{left: xStart, top: yStart, width: 6, height: 2},
	{left: xStart, top: yStart + 2*yStep, width: 1, height: 3},
	{left: xStart + 5*xStep, top: yStart + 2*yStep, width: 1, height: 3},
];
const POST_POSITIONS: StackRectangle[] = [
	{left: xStart, top: yStart, width: 6, height: 2},
	{left: xStart, top: yStart + 2*yStep, width: 1, height: 3},
	{left: xStart + 5*xStep, top: yStart + 2*yStep, width: 1, height: 3},
	{left: xStart + xStep, top: yStart + 2*yStep, width: 4, height: 1},
];
const MARKET_POSITIONS: StackRectangle[] = [
	{left: xStart, top: yStart, width: 4, height: 2},
	{left: xStart + 4*xStep, top: yStart - yStep, width: 2, height: 3},
	{left: xStart, top: yStart + 2*yStep, width: 4, height: 2},
	{left: xStart + 5*xStep, top: yStart + 2*yStep, width: 1, height: 1},
];

const STACK_POSITIONS: ExactDict<TileType, SharedPositions> = {
	upgrade: { positions: BASIC_POSITIONS },
	fountain: { positions: BASIC_POSITIONS },
	jail: { positions: BASIC_POSITIONS },
	warehouse_1: { positions: BASIC_POSITIONS },
	warehouse_2: { positions: BASIC_POSITIONS },
	warehouse_3: { positions: BASIC_POSITIONS },
	mosque_small: { positions: MOSQUE_POSITIONS },
	mosque_large: { positions: MOSQUE_POSITIONS },
	post: { positions: POST_POSITIONS },
	black_market: { positions: [
		{left: xStart, top: yStart, width: 1, height: 5},
		{left: xStart + 4*xStep, top: yStart - yStep, width: 2, height: 6},
		{left: xStart + xStep, top: yStart, width: 3, height: 1},
	] },
	palace: { positions: [
		{left: xStart + xStep, top: yStart, width: 3, height: 4},
		{left: xStart + xStep * 4, top: yStart - yStep, width: 2, height: 5},
	] },
	dealer: { positions: [
		{left: xStart + xStep, top: yStart, width: 3, height: 4},
		{left: xStart + 4*xStep, top: yStart - yStep, width: 1, height: 5},
		{left: xStart + 5*xStep, top: yStart - yStep, width: 1, height: 3},
	] },
	card: { // TODO
		positions: BASIC_POSITIONS
	},
	teahouse: { positions: POST_POSITIONS, },
	market_small: { positions: MARKET_POSITIONS, },
	market_large: { positions: MARKET_POSITIONS, },
}

// All stacks (player and helpers)
type PositionedStack = {
	elem: HTMLDivElement,
	tile: number,
	/** rectangle idx, position, height */
	slot: {ri: number, x: number, y: number, height: number},
	x: number, y: number,
};
// Merchant/assistant/family
type PlayerStack = PositionedStack & {
	pId: number, type: 'merchant' | 'assistant' | 'family'
};
// Helper
type HelperStack = PositionedStack & {
	type: string,
}

type CardStack = {
	cards: Card[],
	frame: HTMLDivElement,
};

export type DrawingBox = {left: number, top: number, height: number};

export default class TablePlayed {
	private frameRoot: HTMLDivElement;
	private tileFrames: TileFrame[];
	private merchants: PlayerStack[] = [];
	private family: PlayerStack[] = [];
	private helper: ExactOptionalDict<Helper, HelperStack> = {};
	private dice: HTMLDivElement[] = [];
	private discardDeck: CardStack;
	private drawDeck: CardStack;

	constructor(
		private root: HTMLDivElement,
		private listener: ClickListener,
		private pId: PlayerKey,
	) {
		this.frameRoot = addElementClass(root, 'div', 'all-tiles');
	}

	initialize(tiles: Tile[]) {
		this.tileFrames = [];
		this.merchants = [];
		this.frameRoot.replaceChildren();
		this.drawDeck = {
			cards: [],
			frame: createElementClass('div', 'deck-pile draw-deck'),
		};
		this.discardDeck = {
			cards: [],
			frame: createElementClass('div', 'deck-pile discard-deck'),
		};
		for (const tile of tiles) {
			const id = this.tileFrames.length;
			const frame = addElementClass(this.frameRoot, 'div', `table-tile tile-${tile.type}`);
			frame.addEventListener('click', event => {
				if (this.frameRoot.classList.contains('selecting')) {
					if (this.listener.onTileClick(id)) {
						this.activateSelection(false);
					}
				}
			});
			addElementClass(frame, 'div', `fallback-title`).innerText = translatedTitles[tile.type];
			addElementClass(frame, 'div', `spacer`);
			const tileFrame: TileFrame = {
				...tile,
				frame,
				stacks: [],
				postStones: [],
				mosqueFrame: undefined,
				marketFrame: undefined,
				x: id % 4, y: Math.floor(id / 4),
			};
			this.tileFrames.push(tileFrame);

			if (tile.type === 'upgrade') {
				addElementClass(frame, 'div', `action-hint`).innerText = `Upgrade capacity for ${CART_UPGRADE_PRICE} ${moneySymbol}`;
				tileFrame.diamondFrame = addElementClass(frame, 'div', `corner-diamonds corner-frame`);
				this.renderCornerDiamonds(tileFrame.diamondFrame, tile.diamonds);
			} else if (tile.type === 'warehouse_1') {
				addElementClass(frame, 'div', `action-hint`).innerText = 'Gain max ' + resourceEmoji[1];
			} else if (tile.type === 'warehouse_2') {
				addElementClass(frame, 'div', `action-hint`).innerText = 'Gain max ' + resourceEmoji[2];
			} else if (tile.type === 'warehouse_3') {
				addElementClass(frame, 'div', `action-hint`).innerText = 'Gain max ' + resourceEmoji[3];
			} else if (tile.type === 'fountain') {
				addElementClass(frame, 'div', `action-hint`).innerText = 'Gather all assistants';
			} else if (tile.type === 'jail') {
				addElementClass(frame, 'div', `corner-logo corner-frame`).innerHTML = `<span>${prisonEmoji}</span>`;
				addElementClass(frame, 'div', `action-hint`).innerText = 'Send family member';
			} else if (tile.type === 'black_market') {
				addElementClass(frame, 'div', `action-hint`).innerHTML = 'Roll dice:<br>'
					+ `7-8: 1x ${resourceEmoji[R_RING]}<br>`
					+ `9-10: 2x ${resourceEmoji[R_RING]}<br>`
					+ `11-12: 3x ${resourceEmoji[R_RING]}<br>`
					+ `+${resourceEmoji[R_CLOTH]}/${resourceEmoji[R_SPICE]}/${resourceEmoji[R_FRUIT]}`;
			} else if (tile.type === 'teahouse') {
				addElementClass(frame, 'div', `action-hint`).innerHTML = 'Choose number<br>'
					+ `${diceEmoji} &ge; ${questionMarkEmoji}: +${questionMarkEmoji} ${moneySymbol}<br>`
					+ `${diceEmoji} &lt; ${questionMarkEmoji}: +2 ${moneySymbol}`;
			} else if (tile.type === 'market_small' || tile.type === 'market_large') {
				const marketType = tile.type === 'market_small' ? 0 : 1;
				const rewards = MARKET_REWARD[marketType];
				addElementClass(frame, 'div', `action-hint`).innerHTML = `Sell to gain<br>${rewards.join('/')} ${moneySymbol}`;
				tileFrame.marketFrame = addElementClass(frame, 'div', `market-box`);
				this.renderMarket(tileFrame, false);
			} else if (tile.type === 'mosque_small' || tile.type === 'mosque_large') {
				tileFrame.diamondFrame = addElementClass(frame, 'div', `corner-diamonds corner-frame`);
				this.renderCornerDiamonds(tileFrame.diamondFrame, tile.diamonds);
				const mosqueTypes = mosqueCardTypes(tile);
				tileFrame.mosqueFrame = addElementClass(frame, 'div', `mosque-box`);
				tileFrame.mosqueFrame.appendChild(createMosqueCard(mosqueTypes[0], tile.mosqueTile[0].at(-1)!));
				tileFrame.mosqueFrame.appendChild(createMosqueCard(mosqueTypes[1], tile.mosqueTile[1].at(-1)!));
			} else if (tile.type === 'card') {
				addElementClass(frame, 'div', `action-hint`).innerText = `+2 ${cardEmoji}, 1 ${cardEmoji}${String.fromCharCode(8600)}`;
				const deckFrame = addElementClass(frame, 'div', `card-deck-box`);
				deckFrame.appendChild(this.discardDeck.frame);
				deckFrame.appendChild(this.drawDeck.frame);
			} else if (tile.type === 'post') {
				addElementClass(frame, 'div', `corner-logo corner-frame`).innerHTML = `<span><img src="data/post.svg"></span>`;
				addElementClass(frame, 'div', `action-hint`).innerText = 'Gain uncovered:';
				this.renderPostBox(tileFrame);
			} else if (tile.type === 'palace') {
				addElementClass(frame, 'div', `corner-logo corner-frame`).innerHTML = `<span>${inlineAny}${diamondEmoji}</span>`;
				this.renderTileTrack(frame, [...PALACE_COSTS, 'blank'], tile.diamonds, true);
				addElementClass(frame, 'div', `action-hint`).innerText = 'Pay all uncovered';
			} else if (tile.type === 'dealer') {
				addElementClass(frame, 'div', `corner-logo corner-frame`).innerHTML = `<span><img src="data/money1.svg">${diamondEmoji}</span>`;
				this.renderTileTrack(frame, [...DEALER_COSTS.map(i => i + 100), 'blank'], tile.diamonds, false);
				addElementClass(frame, 'div', `action-hint`).innerText = 'Pay last uncovered';
			}
		}
		for (const tileFrame of this.tileFrames) {
			if (tileFrame.hasHelper[GOVERNOR])
				this.moveHelper(tileFrame.id, GOVERNOR, false);
			if (tileFrame.hasHelper[SMUGGLER])
				this.moveHelper(tileFrame.id, SMUGGLER, false);
			for (const pId of tileFrame.family)
				this.moveFamily(tileFrame.id, pId, false);
			for (const pId of tileFrame.assistants)
				this.addAssistant(tileFrame.id, pId, false);
		}
		(window as any).table = this;
	}

	renderCornerDiamonds(frame: HTMLElement, count: number) {
		for (let i = 0; i < count; i++) {
			const diamond = addElementClass(frame, 'div', 'diamond')
			diamond.innerText = diamondEmoji;
			diamond.style.setProperty('--diamond-i', i.toString());
		}
	}

	renderPostBox(tileFrame: TileFrame) {
		const frame = tileFrame.frame;
		const postBox = addElementClass(frame, 'table', `post-box`);
		const createResource = (resource: number, parent: HTMLElement) => {
			const elem = addElementClass(parent, 'td', `resource-slot resource-${resource}`);
			elem.innerText = resourceEmoji[resource];
		}
		const createCoin = (amount: number, parent: HTMLElement) => {
			const elem = addElementClass(parent, 'td', `resource-slot resource-coin`);
			const coin = addElementClass(elem, 'div', `coin`);
			coin.innerText = amount.toString();
		};
		{
			const row = addElementClass(postBox, 'tr', 'resource-row');
			createResource(R_CLOTH, row);
			createCoin(2, row);
			createResource(R_RING, row);
			createCoin(2, row);
		} {
			const row = addElementClass(postBox, 'tr', 'resource-row');
			createResource(R_SPICE, row);
			createCoin(1, row);
			createResource(R_FRUIT, row);
			createCoin(1, row);
		}
		for (let i = 0; i < 4; i++) {
			const stone = addElementClass(frame, 'div', `post-crate`);
			stone.style.setProperty('--box-id', i.toString());
			stone.style.setProperty('--box-height', '0');
			tileFrame.postStones.push(stone);
		}
	}

	tileTrackContainer(parent: HTMLElement, i: number, trackItem: number | 'any' | 'blank') {
		const container = addElementClass(parent, 'div', `resource-slot track-item item-${i}`);
		if (trackItem === 'any') {
			container.innerHTML = inlineAny;
		}
		else if (trackItem === 'blank') {
			container.classList.add('blank');
		}
		else if (trackItem >= 50) {
			container.classList.add('resource-coin');
			const number = trackItem - 100;
			addElementClass(container, 'div', 'coin').innerText = number.toString();
		}
		else {
			container.classList.add(`resource-${trackItem}`);
			container.innerText = resourceEmoji[trackItem];
		}
	}

	renderTileTrack(frame: HTMLDivElement, trackItems: (number | 'any' | 'blank')[], diamondStart: number, renderPlus: boolean) {
		const track = addElementClass(frame, 'div', `tile-diamond-track ${renderPlus ? 'has-plus' : ''}`);
		for (let i = 0; i < trackItems.length; i++) {
			if (i < 4 || i >= 10) {
				const vertical = addElementClass(track, 'div', 'vertical-track');
				for (; i < 4 || i >= 10 && i < trackItems.length; i++) {
					this.tileTrackContainer(vertical, i, trackItems[i]);
				}
				i--;
			} else {
				this.tileTrackContainer(track, i, trackItems[i]);
			}
		}
		for (let i = trackItems.length - 1; i >= diamondStart; i--) {
			const container = track.getElementsByClassName(`item-${i}`)[0];
			if (container) {
				container.classList.add('has-diamond');
			}
		}
	}

	async rollDice(tile: number, dice: number[], animate: boolean) {
		const tileX = tile % 4;
		const tileY = Math.floor(tile / 4);
		for (let i = 0; i < 2; i++) {
			if (dice[i] >= 1) {
				if (this.dice[i])
					this.dice[i].remove();
				this.dice[i] = createElementClass('div', `dice${animate ? ' rolled' : ''}`, 'dice-' + i);
				const pips = diePips[dice[i] - 1];
				for (let p = 0; p < pips.length; p++) {
					addElementClass(this.dice[i], 'div', `dice-pip ${pips[p] ? 'filled' : 'empty'}`);
				}
				const otherX = parseFloat(this.dice[1 - i]?.style.getPropertyValue('--end-x') ?? '200%');
				const otherY = parseFloat(this.dice[1 - i]?.style.getPropertyValue('--end-y') ?? '200%');
				let dist = 0, retries = 0;
				let baseX = 0, baseY = 0;
				while (retries < 30 && dist < 5) {
					baseX = (Math.random() * 15 + 2.5) + tileX * 25;
					baseY = (Math.random() * 13 + 3) + tileY * 25;
					dist = Math.min(Math.abs(otherX - baseX), Math.abs(otherY - baseY));
					retries++;
				}
				const endRotation = Math.random() * 360;
				this.dice[i].style.setProperty('--end-x', baseX + '%');
				this.dice[i].style.setProperty('--end-y', baseY + '%');
				this.dice[i].style.setProperty('--end-rot', endRotation + 'deg');
				if (animate) {
					retries = 0;
					let throwX = 0, throwY = 0;
					while (retries < 30 && (throwX < 2 || throwY < 2 || throwX > 92 || throwY > 90)) {
						const throwAngle = Math.random() * Math.PI * 2;
						throwX = baseX + Math.cos(throwAngle) * 16;
						throwY = baseY + Math.sin(throwAngle) * 14;
						retries++;
					}
					this.dice[i].style.setProperty('--start-x', throwX + '%');
					this.dice[i].style.setProperty('--start-y', throwY + '%');
					this.dice[i].style.setProperty('--start-rot', (endRotation + Math.random() * 160 - 80) + 'deg');
					this.frameRoot.appendChild(this.dice[i]);
				}
			} else if (this.dice[i]) {
				this.dice[i].classList.remove('seethrough', 'hidden');
			}
		}
		if (animate)
			await wait(500);
	}

	async hideDice(animate: boolean) {
		if (animate)
			await wait(3000);
		for (const dice of this.dice)
			dice?.classList.add(animate ? 'seethrough' : 'hidden');
		if (animate)
			await wait(150);
	}

	async renderMarket(tile: TileFrame, animate: boolean) {
		if (tile.marketFrame) {
			if (animate) {
				tile.marketFrame.classList.add('flip');
				await wait(250);
			}
			const costs = [...getMarketCost(tile)];
			let three = costs.findIndex(amount => amount === 3);
			let finalOrder = [];
			if (three !== -1) {
				finalOrder.push(three, three, three);
				costs[three] = 0;
			}
			for (const [r, amount] of costs.entries()) {
				if (amount === 1)
					finalOrder.push(r);
			}
			for (const [r, amount] of costs.entries()) {
				if (amount === 2)
					finalOrder.push(r, r);
				else if (amount === 4)
					finalOrder.push(r, r, r, r);
				else if (amount === 5)
					finalOrder.push(r, r, r, r, r);
			}
			tile.marketFrame.replaceChildren();
			for (const r of finalOrder) {
				addElementClass(tile.marketFrame, 'div', `resource-slot resource-${r}`)
					.innerText = resourceEmoji[r];
			}
			if (animate) {
				tile.marketFrame.classList.remove('flip');
				await wait(250);
			}
		}
	}

	async marketFlip(tile: number, newTop: number, animate: boolean) {
		const marketTile = this.tileFrames[tile];
		if (marketTile.marketFrame) {
			marketTile.market = [newTop];
			this.renderMarket(marketTile, animate);
		}
	}

	async postFlip(tile: number, postState: number, animate: boolean) {
		const postTile = this.tileFrames[tile];
		if (postTile.type === 'post') {
			postTile.postState = postState;
			for (const [i, stone] of postTile.postStones.entries()) {
				stone.style.setProperty('--box-height', postState > i ? '1' : '0');
			}
		}
		if (animate) {
			await wait(300);
		}
	}

	async diamondTrack(tile: number, count: number, animate: boolean) {
		const tileFrame = this.tileFrames[tile];
		const track = tileFrame.frame.getElementsByClassName('tile-diamond-track')[0];
		const corner = tileFrame.frame.getElementsByClassName('corner-diamonds')[0];
		if (track) {
			if (count > tileFrame.diamonds) {
				for (let i = tileFrame.diamonds; i < count; i++) {
					const container = track.getElementsByClassName(`item-${i}`)[0];
					if (container) {
						container.classList.remove('has-diamond');
					}
				}
			}
		} else if (corner) {
			while (tileFrame.diamonds > count) {
				corner.querySelector('.diamond:nth-last-of-type(1))')?.remove();
				tileFrame.diamonds--;
			}
		}
		tileFrame.diamonds = count;
	}

	async mosqueDeplete(tile: number, columnI: number, animate: boolean) {
		const mosqueTile = this.tileFrames[tile];
		if (mosqueTile.mosqueFrame) {
			const frame = mosqueTile.mosqueFrame;
			const column = mosqueTile.mosqueTile[columnI];
			column.pop();
			const newTop = column.at(-1);
			const newTile = createMosqueCard(mosqueCardTypes(mosqueTile)[columnI], newTop ?? -1);
			const oldTile = frame.children[columnI] as HTMLElement;
			if (animate) {
				oldTile.after(newTile);
				oldTile.style.setProperty('--box-id', columnI.toString());
				oldTile.classList.add('flip');
				await wait(250);
				oldTile.remove();
			} else {
				frame.replaceChild(newTile, oldTile);
			}
		}
	}

	async shuffle(count: number, animate: boolean) {
		this.discardDeck.cards.splice(0);
		this.discardDeck.frame.replaceChildren();
		this.drawDeck.cards.splice(0);
		this.drawDeck.frame.replaceChildren();
		for (let i = 0; i < count; i++) {
			this.drawDeck.cards.push(Cards.Back);
			const cardElem = createDeckCard(Cards.Back);
			cardElem.style.setProperty('--card-i', i.toString());
			this.drawDeck.frame.appendChild(cardElem);
		}
	}

	async addDeckCard(pile: 'draw' | 'discard', card: string) {
		const deck = pile === 'draw' ? this.drawDeck : this.discardDeck;
		deck.cards.push(card);
		const cardElem = createDeckCard(card);
		cardElem.style.setProperty('--card-i', deck.frame.children.length.toString());
		deck.frame.appendChild(cardElem);
	}

	async cardDeckDeplete(pile: 'draw' | 'discard', animate: boolean):
		Promise<[Card | undefined, DrawingBox | undefined]>
	{
		const deck = pile === 'draw' ? this.drawDeck : this.discardDeck;
		const drawnCard = deck.cards.pop();
		if (drawnCard) {
			const frame = deck.frame;
			const oldTile = frame.lastElementChild!;
			if (animate) {
				const box = this.cardDeckDrawingBox(pile);
				oldTile.remove();
				return [drawnCard, box];
			} else {
				oldTile.remove();
			}
		}
		return [undefined, undefined];
	}

	cardDeckDrawingBox(pile: 'draw' | 'discard'): DrawingBox | undefined {
		const deck = pile === 'draw' ? this.drawDeck : this.discardDeck;
		let frame: Element = deck.frame;
		const oldTile = deck.frame.lastElementChild;
		if (oldTile) {
			frame = oldTile;
		}
		const rect = frame.getBoundingClientRect();
		return {left: rect.left, top: rect.top, height: rect.height};
	}

	activateSelection(active: false): void;
	activateSelection(active: true, merchantPos: number, has0: boolean, has34: boolean): void;
	activateSelection(active: true, exclude: number, all: 'all'): void;
	activateSelection(active: true, tiles: number[], color: 'red' | 'blue'): void;
	activateSelection(active: boolean, target: number | number[] = 0, param1: boolean | 'all' | 'red' | 'blue' = false, has34: boolean = false) {
		for (let i = 0; i < 16; i++) {
			this.tileFrames[i].frame.classList.remove('tile-selecting', 'red', 'blue');
			if (active) {
				if (typeof target === 'number') {
					const distance = taxiDistance(target, i);
					if (param1 === 'all') {
						if (distance >= 1) {
							this.tileFrames[i].frame.classList.add('tile-selecting', 'blue');
						}
					}
					else if (distance >= 1 && distance <= 2) {
						this.tileFrames[i].frame.classList.add('tile-selecting', 'blue');
					}
					else if (
						distance === 0 && param1 // has0?
						|| distance >= 3 && distance <= 4 && has34
					) {
						this.tileFrames[i].frame.classList.add('tile-selecting', 'red');
					}
				}
				else if (target.includes(i) && (param1 === 'red' || param1 === 'blue')) {
					this.tileFrames[i].frame.classList.add('tile-selecting', param1);
				}
			}
		}
	}

	findStackSlot(tileFrame: TileFrame, height: number): {ri: number, x: number, y: number} {
		const alreadyStacks = tileFrame.stacks;
		const positions: StackRectangle[] = STACK_POSITIONS[tileFrame.type].positions;
		for (const [ri, rectangle] of positions.entries()) {
			for (let x = 0; x < rectangle.width; x++) {
				nextPosition: for (let y = height - 1; y < rectangle.height; y++) {
					// Check if this slot is taken
					for (let already of alreadyStacks) {
						if (ri === already.slot.ri && x === already.slot.x && (
							y === already.slot.y
							|| height >= 2 && y - 1 === already.slot.y
							|| already.slot.height >= 2 && y + 1 === already.slot.y
						)) {
							continue nextPosition;
						}
					}
					// Slot is not taken
					return {ri, x, y};
				}
			}
		}
		// Backup row
		return {
			ri: -1, y: 0,
			x: alreadyStacks.filter(already => already.slot.ri === -1).length,
		}
	}

	positionBackups(tileFrame: TileFrame) {
		const alreadyStacks = tileFrame.stacks.filter(already => already.slot.ri === -1);
		const count = alreadyStacks.length;
		const leftStep = count >= 5 ? xStep * 3.2 / (count - 1) : xStep;
		for (const [i, stack] of alreadyStacks.entries()) {
			stack.x = tileFrame.x * 25 + (xStart + i*leftStep) / 4;
			stack.y = tileFrame.y * 25 + (yStart - yStep) / 4;
			stack.elem.style.left = stack.x + '%';
			stack.elem.style.top = stack.y + '%';
		}
	}

	/**
	 * Remove from tile's stack list - doesn't actually change the stack element
	 */
	removeFromTile(stack: PositionedStack) {
		const tileFrame = this.tileFrames[stack.tile];
		if (tileFrame.stacks.includes(stack)) {
			tileFrame.stacks.splice(tileFrame.stacks.indexOf(stack), 1);
			if (stack.slot.ri === -1) {
				this.positionBackups(tileFrame);
			}
		}
	}

	/**
	 * Add to given tile - finds position in, adds to it, and moves element
	 */
	addToTile(stack: PositionedStack, tileFrame: TileFrame) {
		if (tileFrame.stacks.includes(stack)) {
			tileFrame.stacks.splice(tileFrame.stacks.indexOf(stack), 1);
		}
		stack.tile = tileFrame.id;
		stack.slot = {...stack.slot, ...this.findStackSlot(tileFrame, stack.slot.height)};
		tileFrame.stacks.push(stack);
		if (stack.slot.ri === -1) {
			this.positionBackups(tileFrame);
		} else {
			const rectangle = STACK_POSITIONS[tileFrame.type].positions[stack.slot.ri];
			stack.x = tileFrame.x * 25 + (rectangle.left + stack.slot.x*xStep) / 4;
			stack.y = tileFrame.y * 25 + (rectangle.top + stack.slot.y*yStep) / 4;
			stack.elem.style.left = stack.x + '%';
			stack.elem.style.top = stack.y + '%';
		}
	}

	async moveStack(stack: PositionedStack, tile: number, animate: boolean) {
		if (animate) {
			stack.elem.classList.add('animate-position');
		} else {
			stack.elem.classList.remove('animate-position');
		}
		this.removeFromTile(stack);
		this.addToTile(stack, this.tileFrames[tile]);
		if (animate) {
			await wait(1000);
		}
	}

	async movePlayer(player: Player, animate: boolean) {
		if (!this.merchants[player.id]) {
			this.merchants[player.id] = {
				elem: createPlayerStack(this.frameRoot, player.id, player.assistants + 1),
				pId: player.id, type: 'merchant',
				tile: player.merchantPos,
				x: 0, y: 0,
				slot: {ri: -2, x: 0, y: 0, height: 2},
			};
		}
		await this.moveStack(this.merchants[player.id], player.merchantPos, animate);
	}

	async moveFamily(tile: number, pId: number, animate: boolean) {
		if (!this.family[pId]) {
			this.family[pId] = {
				elem: createTall(this.frameRoot, pId),
				pId: pId, type: 'family',
				tile: tile,
				x: 0, y: 0,
				slot: {ri: -2, x: 0, y: 0, height: 1},
			};
		} else {
			const families = this.tileFrames[this.family[pId].tile].family;
			if (families.includes(pId))
				families.splice(families.indexOf(pId), 1);
		}
		if (!this.tileFrames[tile].family.includes(pId))
			this.tileFrames[tile].family.push(pId);
		await this.moveStack(this.family[pId], tile, animate);
	}

	isMemberInJail(pId: number) {
		const tileFrame = this.tileFrames[this.family[pId]?.tile];
		return tileFrame?.type === 'jail';
	}

	getAllAssistants(pId: number) {
		const tiles = [];
		for (let tile of this.tileFrames) {
			if (tile.assistants.includes(pId)) {
				tiles.push(tile.id);
			}
		}
		return tiles;
	}

	async moveHelper(tile: number, type: Helper, animate: boolean) {
		if (!this.helper[type]) {
			this.helper[type] = {
				elem: createTall(this.frameRoot, type),
				type: type,
				tile: tile,
				x: 0, y: 0,
				slot: {ri: -2, x: 0, y: 0, height: 1},
			};
		} else {
			this.tileFrames[this.helper[type].tile].hasHelper[type] = false;
		}
		this.tileFrames[tile].hasHelper[type] = true;
		await this.moveStack(this.helper[type], tile, animate);
	}

	async addAssistant(tile: number, player: number, animate: boolean) {
		const tileFrame: TileFrame = this.tileFrames[tile];
		tileFrame.assistants.push(player);

		// Create stack element
		const stack: PlayerStack = {
			elem: createAssistantStack(this.frameRoot, player, 1),
			pId: player, type: 'assistant',
			tile: tile,
			x: 0, y: 0,
			slot: {ri: -2, x: 0, y: 0, height: 1},
		};
		this.addToTile(stack, tileFrame);
	}

	async removeAssistant(tile: number, player: number, animate: boolean) {
		const assistants = this.tileFrames[tile].assistants;
		for (let i = assistants.length - 1; i >= 0; i--) {
			if (assistants[i] === player) assistants.splice(i, 1);
		}
		const stacks: PositionedStack[] = this.tileFrames[tile].stacks;
		for (let i = stacks.length - 1; i >= 0; i--) {
			const stack = stacks[i] as PlayerStack;
			if (stack.type === 'assistant' && stack.pId === player) {
				this.removeFromTile(stack);
				stack.elem.remove();
			}
		}
	}

	// Recreates the stack, called when initializing and when height changes
	async renderPlayerStack(player: Player) {
		const stack = this.merchants[player.id].elem;
		fillPlayerStack(stack, player.id, player.assistants + 1);
	}
}