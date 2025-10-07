import { Card } from "Game/Card";
import { addElementClass, createElementClass } from "./lib";
import { MERCHANT_PAYMENT, R_RING } from "Game/Game";
import { cardEmoji, diamondEmoji, inlineAny, moneySymbol, MOSQUE_NAME, resourceEmoji } from "constancio/Constants";
import { CART_UPGRADE_PRICE } from "Game/Tile";

export default class HandPlay {
	private frameRoot: HTMLDivElement;
	private chosen: Card[] = [];
	private handPlayable: boolean = false;
	private promptShown: boolean = false;
	isPromptShown() { return this.promptShown; }
	private handInfo: HTMLElement;
	private storedTurn: Parameters<typeof this.turnUpdate>;

	constructor(
		private root: HTMLDivElement,
		private onPlay: (chosenCards: Card[]) => void,
	) {
		this.frameRoot = createElementClass('div', 'hand-play');
		root.insertBefore(this.frameRoot, root.children[0]);
	}

	hidePrompt() {
		if (this.promptShown) {
			this.promptShown = false;
			if (this.storedTurn)
				this.turnUpdate(...this.storedTurn)
		}
	}

	prompt(type: string, onResponse: (confirm: any) => boolean, extra?: any) {
		this.promptShown = true;
		this.frameRoot.replaceChildren();
		const infoContainer = addElementClass(this.frameRoot, 'div', 'hand-prompt');
		if (type === 'pay') {
			const payment: number = extra * MERCHANT_PAYMENT;
			infoContainer.innerText = `Pay ${extra} merchants ${payment} ${moneySymbol}`;
			this.addButton('End turn', () => onResponse(false));
			this.addButton(`Pay ${payment} ${moneySymbol}`, () => onResponse(true));
		}
		else if (type === 'moveMember') {
			infoContainer.innerText = `Send family member`;
			this.addButton('Reject', () => onResponse(false));
		}
		else if (type === 'upgrade') {
			infoContainer.innerText = `Upgrade cart for ${CART_UPGRADE_PRICE} ${moneySymbol}?`;
			this.addButton('Reject', () => onResponse(false));
			this.addButton('Upgrade', () => onResponse(true));
		}
		else if (type === 'palace') {
			const [num, cost, display] = extra;
			infoContainer.innerText = `Buy ${num} for: `;
			for (const resource of [0, 1, 2, 3, 'any']) {
				if (cost[resource]) {
					infoContainer.innerHTML += ` ${cost[resource]}x `;
					if (typeof resource !== 'number') {
						infoContainer.innerHTML += inlineAny;
					} else {
						const elem = addElementClass(infoContainer, 'div', `inline-resource resource-${resource}`);
						elem.innerText = resourceEmoji[resource];
					}
				}
			}
			let buttonText: string;
			switch (display) {
				case 'buy': buttonText = `Gain {e:${diamondEmoji}}`; break;
				case 'over': buttonText = `Too much`; break;
				case 'notEnough':
				default: buttonText = `Not enough`; break;
			}
			this.addButton('Reject', () => onResponse(false));
			const buyButton = this.addButton(buttonText, () => onResponse(true));
			buyButton.disabled = display != 'buy';
		}
		else if (type === 'dealer') {
			const [num, cost] = extra;
			infoContainer.innerText = `Buy ${num} for: ${cost} ${moneySymbol}`;
			this.addButton('Reject', () => onResponse(false));
			const buyButton = this.addButton(`Gain {e:${diamondEmoji}}`, () => onResponse(true));
		}
		else if (type === 'market') {
			infoContainer.innerText = `Sell chosen resources for ${extra} ${moneySymbol}?`;
			this.addButton('Reject', () => onResponse(false));
			this.addButton('Sell', () => onResponse(true));
		}
		else if (type === 'reroll') {
			infoContainer.innerText = `Change dice?`;
			this.addButton('Reject', () => onResponse(-1));
			this.addButton(`Turn ${extra[0]} > 4`, () => onResponse(0));
			this.addButton(`Turn ${extra[1]} > 4`, () => onResponse(1));
			this.addButton(`Reroll both`, () => onResponse(2));
		}
		else if (type === 'teahouseBet') {
			infoContainer.innerText = `Bet how much you will roll`;
			const numberInput = addElementClass(this.frameRoot, 'input', 'hand-play-input', 'number-input');
			numberInput.type = 'number';
			numberInput.min = '3';
			numberInput.max = '12';
			this.addButton('Bet', () => {
				const number = parseInt(numberInput.value);
				if (number >= 3 && number <= 12) {
					return onResponse(number);
				}
				return false;
			});
		}
		else if (type === 'blackMarketBonus') {
			infoContainer.innerText = `Gain 1 resource other than ${resourceEmoji[R_RING]}`
			this.addButton('Reject', () => onResponse(false));
		}
		else if (type === 'warehouseMosqueBonus') {
			infoContainer.innerText = `Gain 1 resource for 2 ${moneySymbol}`;
			this.addButton('Reject', () => onResponse(false));
		}
		else if (type === 'mosque') {
			infoContainer.innerText = `Gain mosque tile`
			this.addButton('Reject', () => onResponse(-1));
			for (const [i, type] of (extra as (number | false)[]).entries()) {
				if (type !== false) {
					this.addButton(`${MOSQUE_NAME[type]} for 1 {e:${resourceEmoji[type]}}`, () => onResponse(i));
				}
			}
		}
		else if (type === 'memberGain') {
			infoContainer.innerText = `Gain 3 ${moneySymbol} or 1 ${cardEmoji}`;
			this.addButton('Reject', () => onResponse(false));
			this.addButton(`+3 ${moneySymbol}`, () => onResponse('money'));
			this.addButton(`+1 ${cardEmoji}`, () => onResponse('card'));
		}
		else if (type === 'govGain') {
			infoContainer.innerText = `Gain 1 ${cardEmoji} from the governor`;
			this.addButton('Reject', () => onResponse(false));
			this.addButton(`+1 ${cardEmoji}`, () => onResponse(true));
		}
		else if (type === 'govPayment') {
			infoContainer.innerText = `Discard 1 ${cardEmoji} or pay 2 ${moneySymbol}`;
			this.addButton('Reject', () => onResponse(false));
			const pay = this.addButton(`Pay 2 ${moneySymbol}`, () => onResponse(true));
			pay.disabled = !pay;
		}
		else if (type === 'smuGain') {
			infoContainer.innerHTML = `Gain 1x ${inlineAny} from the smuggler`;
			this.addButton('Reject', () => onResponse(false));
		}
		else if (type === 'smuPayment') {
			infoContainer.innerHTML = `Pay 1x ${inlineAny} or pay 2 ${moneySymbol}`;
			const pay = this.addButton(`Pay 2 ${moneySymbol}`, () => onResponse(true));
			pay.disabled = !pay;
		}
		else if (type === 'collectAss') {
			infoContainer.innerHTML = `Choose assistant to collect`;
			this.addButton(`Cancel`, () => onResponse(false));
		}
		else if (type === 'cardResource') {
			infoContainer.innerText = `Choose 1 resource to gain`;
			this.addButton('Cancel', () => onResponse(false));
		}
		else {
			infoContainer.innerText = `Unknown prompt ${type}`;
			this.addButton('Reject', () => onResponse(false));
		}
	}

	private addButton(text: string, onClick: () => boolean, hide: boolean = true): HTMLButtonElement {
		const button = addElementClass(this.frameRoot, 'button', 'hand-button');
		button.innerHTML = text.replaceAll(/{e:([^}]+)}/g, '<span class="inline-emoji">$1</span>');
		button.type = 'button';
		button.addEventListener('click', () => {
			if (onClick() && hide)
				this.hidePrompt()
		});
		return button;
	}

	turnUpdate(yourTurn: true | undefined | string, playerTurnName: string | undefined) {
		this.storedTurn = [yourTurn, playerTurnName];
		if (this.promptShown) {
			return;
		}
		this.frameRoot.replaceChildren();
		const infoContainer = addElementClass(this.frameRoot, 'div', 'hand-turn-info' + (yourTurn === true ? ' your-turn' : ''));
		infoContainer.innerText =
			!playerTurnName ? 'Waiting for players' :
			yourTurn === true ? 'Your turn' :
			`${playerTurnName}'s turn`;
	}
}