import { cardEmoji, diamondEmoji, diceEmoji, inlineAny, moneySymbol, packageEmoji, prisonEmoji, resourceEmoji } from "constancio/Constants";
const repeatEmoji = String.fromCodePoint(128260);
import { addElementClass, createElementClass } from "./lib";
import { createAssistantStack, createPlayerStack, createTall } from "./PlayerStack";
import { Card, Cards } from "Game/Card";
import { Dict } from "commonLib";

function resourceSlot(parent: HTMLElement, resource: number) {
    const elem = addElementClass(parent, 'div', `resource-slot resource-${resource}`);
    elem.innerText = resourceEmoji[resource];
}

const orderDict = ({
    [Cards.Back]: 1,
    [Cards.Resource]: 2,
    [Cards.Money]: 3,
    [Cards.DoublePalace]: 4,
    [Cards.DoubleDealer]: 5,
    [Cards.DoublePost]: 6,
    [Cards.JailMember]: 7,
    [Cards.Move0]: 8,
    [Cards.Move3to4]: 9,
    [Cards.CollectAssistant]: 10,
    [Cards.FreeMarket]: 11,
}) as Dict<number>;

export function getCardOrder(type: Card): number {
    return orderDict[type] ?? orderDict[Cards.Back];
}

export function createDeckCard(type: Card): HTMLDivElement {
    const card = createElementClass('div', `deck-card deck-card-${type}`);
    card.dataset.type = type;
    card.dataset.order = orderDict[type].toString();
    const mainContent = addElementClass(card, 'div', 'card-content');
    const tooltipContent = addElementClass(card, 'div', 'tooltip');
    if (type === Cards.Back) {
        addElementClass(mainContent, 'img', 'card-back').src = 'data/card_back.svg';
        tooltipContent.remove();
    }
    else if (type === Cards.Money) {
        addElementClass(mainContent, 'img', 'money5').src = 'data/money5.svg';
        tooltipContent.innerHTML = `Gain 5 ${moneySymbol}`;
    }
    else if (type === Cards.Resource) {
        mainContent.innerHTML = inlineAny;
        tooltipContent.innerHTML = `Gain any 1 resource`;
    }
    else if (type === Cards.DoublePost) {
        addElementClass(mainContent, 'div', 'text').innerHTML = repeatEmoji;
        addElementClass(mainContent, 'div', `corner-frame corner-logo`).innerHTML = `<span><img src="data/post.svg"></span>`;
        tooltipContent.innerHTML =
            `When gaining reward<br>`
            + `at the post, you may<br>`
            + `repeat the action<br>`
            + `(move boxes each time)`;
    }
    else if (type === Cards.DoublePalace) {
        addElementClass(mainContent, 'div', 'text').innerHTML = repeatEmoji;
        addElementClass(mainContent, 'div', `corner-frame corner-logo`).innerHTML = `<span>${inlineAny}${diamondEmoji}</span>`;
        tooltipContent.innerHTML =
            `When gaining diamonds<br>`
            + `in the palace, you may<br>`
            + `repeat the action<br>`
            + `(if you pay for each)`;
    }
    else if (type === Cards.DoubleDealer) {
        addElementClass(mainContent, 'div', 'text').innerHTML = repeatEmoji;
        addElementClass(mainContent, 'div', `corner-frame corner-logo`).innerHTML = `<span><img src="data/money1.svg">${diamondEmoji}</span>`;
        tooltipContent.innerHTML =
            `When gaining diamonds<br>`
            + `from dealer, you may<br>`
            + `repeat the action<br>`
            + `(if you pay for each)`;
    }
    else if (type === Cards.JailMember) {
        const line1 = addElementClass(mainContent, 'div', 'text');
        createTall(line1, 0);
        addElementClass(line1, 'span').innerHTML = `->${prisonEmoji}`
        const line2 = addElementClass(mainContent, 'div', 'text');
        line2.innerHTML = `+<div class="inline-coin">3</div>/${cardEmoji}`;
        tooltipContent.innerHTML =
            `Send your own family<br>`
            + `member to jail<br>`
            + `and collect reward<br>`
            + `(mustn't already be there)`;
    }
    else if (type === Cards.Move0 || type === Cards.Move3to4) {
        const line = addElementClass(mainContent, 'div', 'text');
        createPlayerStack(line, 'neutral', 3);
        const column = addElementClass(line, 'div', 'text-column');
        addElementClass(column, 'div', 'arrow').innerText = String.fromCodePoint(8631); // clockwise arrow
        const number = addElementClass(column, 'div', 'number');
        number.innerText = type === Cards.Move0 ? '0' : '3-4';
        tooltipContent.innerHTML = type === Cards.Move0
            ?   `In the move phase,<br>`
                + `do not move merchant<br>`
                + `(you have to use an<br>`
                + `assistant to do action)`
            :   `In the move phase,<br>`
                + `move by 3-4 tiles<br>`
                + `instead of by 1-2`;
    }
    else if (type === Cards.CollectAssistant) {
        const line = addElementClass(mainContent, 'div', 'text');
        createAssistantStack(line, 'neutral', 1);
        line.append(document.createTextNode('->'));
        createPlayerStack(line, 'neutral', 2);
        tooltipContent.innerHTML = `Move one assistant<br>to your stack`;
    }
    else if (type === Cards.FreeMarket) {
        const marketBox = addElementClass(mainContent, 'div', `market-box`);
        for (let i = 0; i < 5; i++) {
            marketBox.innerHTML += inlineAny.replace(/class="inline-any"/, 'class="resource-slot inline-any"');
        }
        tooltipContent.innerHTML =
            `In <strong>Small Market</strong>, you<br>`
            + `can sell any resources`;
    }
    return card;
}