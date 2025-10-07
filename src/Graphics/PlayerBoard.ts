import { Player } from "Game/Game";
import { addElementClass, wait } from "./lib";
import { diamondEmoji, moneySymbol, resourceEmoji } from "constancio/Constants";
import { Dict, sum } from "commonLib";
import createMosqueCard from "./MosqueCard";
import { createDeckCard, getCardOrder } from "./DeckCard";
import { Card, Cards } from "Game/Card";
import { DrawingBox } from "./Table";

const STONE_OFFSET_LEFT = 6;
const STONE_STEP_LEFT = 36;
const STONE_OFFSET_TOP = 0;
const STONE_STEP_TOP = 36;

type ClickListener = {
    onCardClick: (type: string) => void,
    onMosqueClick: (type: number) => void,
};

export default class PlayerBoard {
    private boardRoot: HTMLDivElement;
    private resourceTable: HTMLTableElement;
    private resourceStones: HTMLDivElement[];
    private resourceStoneGhosts: (HTMLDivElement | undefined)[] = [];
    private resourceClickListener?: (event: Event) => void;

    private diamondContainer: HTMLDivElement;
    private moneyContainer: HTMLDivElement;
    private mosqueContainer: HTMLDivElement;
    private cardContainer: HTMLDivElement;

	constructor(
		private root: HTMLDivElement,
		private cardClickListener: ClickListener | null,
		private player: Player,
        private isYou: boolean,
	) {
		this.boardRoot = addElementClass(root, 'div', 'player-board');
	}

    redrawBoard() {
        this.boardRoot.replaceChildren();
        // Resources
        this.resourceTable = addElementClass(this.boardRoot, 'table');
        this.redrawResourceTable();
        this.resourceStones = [];
        for (let i = 0; i < 4; i++) {
            this.resourceStones.push(addElementClass(this.boardRoot, 'div', 'resource-stone resource-' + i));
        }
        this.moveResourceStones(false);

        const secondColumn = addElementClass(this.boardRoot, 'div', 'player-board-column');
        this.drawDiamondTrack(secondColumn);

        const secondRow = addElementClass(secondColumn, 'div', 'row');
        this.moneyContainer = addElementClass(secondRow, 'div', 'money-frame');
        this.setMoney(false);
        this.mosqueContainer = addElementClass(secondRow, 'div', 'mosque-frame');
        this.cardContainer = addElementClass(secondRow, 'div', 'card-frame');
    }

    drawDiamondTrack(parent: HTMLDivElement) {
        // Diamond track
        const diamondTrack = addElementClass(parent, 'div', 'diamond-track');
        for (let i = 0; i < 6; i++) {
            addElementClass(diamondTrack, 'div', 'diamond-slot '
                + (i < this.player.maxDiamonds ? 'active' : 'inactive'));
        }
        this.diamondContainer = addElementClass(diamondTrack, 'div', 'diamond-container');
    }

    redrawResourceTable() {
        this.resourceTable.className = 'resource-table capacity-' + this.player.capacity;
        this.resourceTable.replaceChildren();
        for (let i = 0; i < 4; i++) {
            const resourceRow = addElementClass(this.resourceTable, 'tr', 'resource-row resource-' + i);
            const zero = addElementClass(resourceRow, 'td', 'resource-count');
            zero.dataset.resource = i.toString();
            zero.dataset.amount = '0';
            zero.innerText = this.player.resources[i].toString();
            for (let j = 0; j < 5; j++) {
                const slot = addElementClass(resourceRow, 'td', 'resource-slot');
                slot.dataset.resource = i.toString();
                slot.dataset.amount = (j + 1).toString();
                if (j < this.player.capacity) {
                    slot.classList.add('valid');
                    slot.innerText = resourceEmoji[i];
                } else {
                    slot.classList.add('invalid');
                }
            }
        }
    }

    // Activates resource selection
    resourceSelection(render: boolean, resourceChange: true | ([number, number] | boolean)[],
        onChange: (resource: number, change: number) => (true | 'block' | 'cancel'),
        defaultChange?: number[],
    ) {
        this.cancelResourceSelection();
        // Add ghosts (selection)
        if (render) {
            for (let i = 0; i < this.resourceStones.length; i++) {
                if (resourceChange === true || resourceChange[i]) {
                    const clone = this.resourceStones[i].cloneNode(true) as typeof this.resourceStones[number];
                    clone.classList.add('ghost');
                    if (defaultChange && defaultChange[i]) {
                        clone.style.setProperty('--stone-left', (
                            parseInt(clone.style.getPropertyValue('--stone-left') || '0') + defaultChange[i]
                        ).toString());
                    }
                    this.resourceStoneGhosts.push(clone);
                    this.boardRoot.appendChild(clone);
                } else {
                    this.resourceStoneGhosts.push(undefined);
                }
            }
        }
        const changeSelection = (event: MouseEvent) => {
            if (!(event.target instanceof HTMLElement) || !event.target.dataset.resource || !event.target.dataset.amount)
                return;
            const resource = parseInt(event.target.dataset.resource);
            const amount = parseInt(event.target.dataset.amount);
            const change = amount - this.player.resources[resource];
            if (resourceChange !== true && resourceChange[resource] === false)
                return;
            if (resourceChange !== true && typeof resourceChange[resource] !== 'boolean') {
                if (change > resourceChange[resource][1]
                    || change < resourceChange[resource][0]
                ) {
                    return;
                }
            }
            switch(onChange(resource, change)) {
                case true: if (render && this.resourceStoneGhosts[resource]) {
                    this.resourceStoneGhosts[resource].style.setProperty('--stone-left', amount.toString());
                    //this.resourceStoneGhosts[resource].classList.remove('hidden');
                } break;
                case 'cancel':
                    this.cancelResourceSelection();
                break;
            }
        };
        let perResource = resourceChange;
        if (perResource === true) {
            perResource = this.player.resources.map((_, i) => true);
        }
        for (const [i, maxChange] of perResource.entries()) {
            if (maxChange === false)
                continue;
            const min = maxChange === true ? 0 : this.player.resources[i] + maxChange[0];
            const max = maxChange === true ? this.player.capacity : this.player.resources[i] + maxChange[1];
            for (let j = 0; j <= this.player.capacity; j++) {
                const elem = this.resourceTable.children[i]?.children[j] as HTMLElement;
                if (elem instanceof HTMLElement && j >= min && j <= max) {
                    elem.classList.add(`p${this.player.id}-resource-clickable`, `selecting`);
                    elem.addEventListener('click', changeSelection);
                }
            }
        }
        this.resourceClickListener = changeSelection;
    }

    cancelResourceSelection() {
        for (const ghost of this.resourceStoneGhosts)
            ghost?.remove();
        this.resourceStoneGhosts = [];
        for (const elem of Array.from(document.body.getElementsByClassName(`p${this.player.id}-resource-clickable`))) {
            if (this.resourceClickListener)
                elem.removeEventListener('click', this.resourceClickListener);
            elem.classList.remove(`p${this.player.id}-resource-clickable`, `selecting`);
        }
        delete this.resourceClickListener;
    }

    async setMoney(animate: boolean) {
        this.moneyContainer.innerText = this.player.money + ' ' + moneySymbol;
    }

    getMoney(): number {return this.player.money;}

    async setDiamonds(diamonds: number, animate: boolean) {
        while (this.diamondContainer.children.length < diamonds) {
            this.addDiamond();
        }
        this.player.diamonds = diamonds;
    }

    async addDiamond() {
        addElementClass(this.diamondContainer, 'div', 'diamond').innerText = diamondEmoji;
    }

    async addMosque(type: number, cost: number) {
        const mosque = createMosqueCard(type, cost);
        this.mosqueContainer.appendChild(mosque);
        if (this.isYou) {
            mosque.addEventListener('click', _ => {
                if (this.cardClickListener) {
                    this.cardClickListener.onMosqueClick(type);
                }
            });
        }
    }

    activateGlow(types: 'all' | string[], clickable: boolean, color: 'blue' | 'red'): boolean {
        let hasAny = false;
        for (const elem of this.cardContainer.children) {
            if (elem instanceof HTMLElement && (types === 'all' || types.includes(elem.dataset.type ?? 'never'))) {
                elem.classList.remove('blue', 'red');
                elem.classList.add('tile-selecting', color);
                if (elem.classList.contains('tile-pointer') !== clickable) {
                    elem.classList.toggle('tile-pointer');
                }
                hasAny = true;
            }
        }
        return hasAny;
    }

    activateMosqueGlow(types: 'all' | number[], clickable: boolean, color: 'blue' | 'red') {
        for (const elem of this.mosqueContainer.children) {
            const mosqueType = elem.className.match(/mosque-(\d)+/);
            if (types === 'all' || mosqueType?.[1] && types.includes(parseInt(mosqueType?.[1]))) {
                elem.classList.remove('blue', 'red');
                elem.classList.add('tile-selecting', color);
                if (elem.classList.contains('tile-pointer') !== clickable) {
                    elem.classList.toggle('tile-pointer');
                }
            }
        }
    }

    deactivateGlow(types: 'all' | (string | number)[] = 'all') {
        for (const elem of this.cardContainer.children) {
            if (elem instanceof HTMLElement && (types === 'all' || types.includes(elem.dataset.type ?? 'never'))) {
                elem.classList.remove('tile-selecting', 'tile-pointer', 'blue', 'red');
            }
        }
        for (const elem of this.mosqueContainer.children) {
            const mosqueType = elem.className.match(/mosque-(\d)+/);
            if (types === 'all' || mosqueType?.[1] && types.includes(parseInt(mosqueType?.[1]))) {
                elem.classList.remove('tile-selecting', 'tile-pointer', 'blue', 'red');
            }
        }
    }

    async drawDeckCard(cardType: Card, flipFrom: Card | undefined, source: DrawingBox | undefined, animate: boolean) {
        const finalCard = createDeckCard(cardType);
        if (this.isYou) {
            finalCard.addEventListener('click', _ => {
                if (this.cardClickListener) {
                    this.cardClickListener.onCardClick(cardType);
                }
            });
        }
        const newOrder = getCardOrder(cardType);
        const before = [...this.cardContainer.children].find(elem => {
            if (!(elem instanceof HTMLElement))
                return true;
            const order = parseInt(elem.dataset.order ?? '-1');
            return order > newOrder;
        }) ?? null;
        if (animate && source) {
            const targetRect = this.cardContainer.getBoundingClientRect();
            const target = [targetRect.left, targetRect.top];
            if (this.isYou) {
                if (!before) {
                    const last = this.cardContainer.children[this.cardContainer.children.length - 1];
                    if (last) {
                        const rect = last.getBoundingClientRect();
                        target[0] = rect.left + rect.width * 0.75;
                    }
                }
                else if (before && before.previousElementSibling) {
                    const leftRect = before.previousElementSibling.getBoundingClientRect();
                    const rightRect = before.getBoundingClientRect();
                    target[0] = (leftRect.left + rightRect.left) / 2;
                }
            }
            let startCard = finalCard;
            if (flipFrom && flipFrom !== cardType) {
                startCard = createDeckCard(flipFrom);
            }
            startCard.classList.add('moving');
            startCard.style.setProperty('--start-height', source.height + 'px');
            startCard.style.setProperty('--end-height', targetRect.height + 'px');
            startCard.style.setProperty('--start-x', (source.left - targetRect.left) + 'px');
            startCard.style.setProperty('--start-y', (source.top - targetRect.top) + 'px');
            startCard.style.setProperty('--end-x', (target[0] - targetRect.left) + 'px');
            startCard.style.setProperty('--end-y', (target[1] - targetRect.top) + 'px');
            this.cardContainer.appendChild(startCard);
            await wait(1000);
            if (this.isYou) {
                if (startCard !== finalCard) {
                    startCard.classList.add('flip');
                    await wait(150);
                    finalCard.classList.add('unflip');
                    finalCard.classList.remove('flip');
                }
                startCard.remove();
                finalCard.classList.remove('moving');
                this.cardContainer.insertBefore(finalCard, before);
                await wait(150);
                finalCard.classList.remove('unflip');
            } else {
                // Flip if in wrong direction, or we have a counter pile we're adding to
                if (startCard !== finalCard || this.cardContainer.children[1]) {
                    startCard.classList.add('flip');
                    await wait(150);
                    finalCard.classList.remove('flip');
                    if (!this.cardContainer.children[1]) {
                        finalCard.classList.add('unflip');
                    }
                }
                startCard.remove();
                finalCard.classList.remove('moving');
                this.incrementCardCounter(finalCard);
                await wait(150);
                finalCard.classList.remove('unflip');
            }
        } else {
            if (this.isYou) {
                this.cardContainer.insertBefore(finalCard, before);
            } else {
                this.incrementCardCounter(finalCard);
            }
        }
        this.player.hand.push(cardType);
    }

    async discardDeckCard(cardType: Card, flipTo: Card | undefined, target: DrawingBox | undefined, animate: boolean) {
        let movedCard: HTMLElement | undefined = ([...this.cardContainer.children] as HTMLElement[]).findLast(elem => {
            if (!(elem instanceof HTMLElement))
                return false;
            return elem.dataset.type === cardType;
        });
        if (animate && target) {
            let start: DrawingBox = {left: 0, top: 0, height: target.height};
            if (this.cardContainer.children[0]) {
                start.height = this.cardContainer.children[0].getBoundingClientRect().height;
            }
            const sourceRect = this.cardContainer.getBoundingClientRect();
            const applyTarget = (elem: HTMLElement) => {
                elem.style.setProperty('--start-height', start.height + 'px');
                elem.style.setProperty('--end-height', target.height + 'px');
                elem.style.setProperty('--start-x', start.left + 'px');
                elem.style.setProperty('--start-y', start.top + 'px');
                elem.style.setProperty('--end-x', (target.left - sourceRect.left) + 'px');
                elem.style.setProperty('--end-y', (target.top - sourceRect.top) + 'px');
            };
            if (!this.isYou) {
                // Flip if this is last card and we are flipping
                movedCard = this.decrementCardCounter();
                if (movedCard && flipTo && flipTo !== movedCard.dataset.type) {
                    movedCard.classList.add('flip');
                    await wait(150);
                    movedCard.remove();
                }
                // Create and unflip new card
                if (!movedCard || (movedCard && flipTo && flipTo !== movedCard.dataset.type)) {
                    movedCard = createDeckCard(flipTo ?? Cards.Back);
                    applyTarget(movedCard);
                    movedCard.classList.add('unflip');
                    this.cardContainer.appendChild(movedCard);
                    await wait(150);
                    movedCard.classList.remove('unflip');
                }
                // If card exists and we are not flipping, just move
                else {
                    applyTarget(movedCard);
                    movedCard.remove();
                    this.cardContainer.appendChild(movedCard);
                }
                movedCard.classList.add('moving');
                await wait(1000);
                movedCard.remove();
            }
            else if (!movedCard) {
                return;
            }
            else {
                movedCard.classList.remove('tile-selecting', 'tile-pointer');
                if (flipTo && flipTo !== movedCard.dataset.type) {
                    // Flip out card
                    movedCard.classList.add('flip');
                    await wait(150);
                    movedCard.remove();
                    // Unflip new card
                    movedCard = createDeckCard(flipTo);
                    applyTarget(movedCard);
                    movedCard.classList.add('unflip');
                    this.cardContainer.appendChild(movedCard);
                    await wait(150);
                    movedCard.classList.remove('unflip');
                } else {
                    movedCard.remove();
                    applyTarget(movedCard);
                    this.cardContainer.appendChild(movedCard); // Replace to the end of the list
                }
                movedCard.classList.add('moving');
                await wait(1000);
                movedCard.remove();
            }
        } else {
            if (!this.isYou) {
                this.decrementCardCounter();
            } else if (movedCard) {
                movedCard.remove();
            }
        }
        if (this.isYou) {
            this.player.hand.pop();
        } else {
            const index = this.player.hand.findIndex(card => card === (flipTo ?? cardType));
            if (index !== -1) this.player.hand.splice(index, 1);
        }
    }

    incrementCardCounter(cardBack: HTMLElement) {
        const textElem = this.cardContainer.children[1];
        if (textElem instanceof HTMLElement) {
            textElem.innerText = (parseInt(textElem.innerText) + 1).toString();
        } else {
            if (this.cardContainer.children[0] !== cardBack) {
                this.cardContainer.replaceChildren();
                this.cardContainer.appendChild(cardBack);
            }
            addElementClass(this.cardContainer, 'div', 'card-counter').innerText = '1';
        }
    }

    decrementCardCounter(): HTMLElement | undefined {
        const textElem = this.cardContainer.children[1];
        if (textElem instanceof HTMLElement) {
            const newCount = parseInt(textElem.innerText) - 1;
            if (newCount <= 0) {
                textElem.remove();
                return (this.cardContainer.children[0] as HTMLElement | null) ?? undefined;
            } else {
                textElem.innerText = newCount.toString();
            }
        }
    }

    getResourceStoneLeft(amount: number) {
        return STONE_OFFSET_LEFT + STONE_STEP_LEFT*amount;
    }

    async moveResourceStones(animate: boolean) {
        for (let i = 0; i < 4; i++) {
            const resourceAmount = this.player.resources[i];
            const countElem = this.resourceTable.children[i]?.children[0];
            if (countElem instanceof HTMLElement) {
                countElem.innerText = resourceAmount.toString();
            }
            this.resourceStones[i].style.setProperty('--stone-top', i.toString());
            this.resourceStones[i].style.setProperty('--stone-left', resourceAmount.toString());
        }
    }
}
