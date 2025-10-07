import { diceEmoji, inlineAny, moneySymbol, packageEmoji, resourceEmoji } from "constancio/Constants";
const repeatEmoji = String.fromCodePoint(128260);
import { addElementClass, createElementClass } from "./lib";
import { createAssistantStack, createPlayerStack } from "./PlayerStack";

function resourceSlot(parent: HTMLElement, resource: number) {
    const elem = addElementClass(parent, 'div', `resource-slot resource-${resource}`);
    elem.innerText = resourceEmoji[resource];
}

export default function createMosqueCard(type: number, cost: number): HTMLDivElement {
    if (cost <= 0) {
        return createElementClass('div', 'mosque-card empty');
    }
    const card = createElementClass('div', `mosque-card mosque-${type} resource-${type}`);
    const mainContent = addElementClass(card, 'div', 'mosque-content');
    const priceContent = addElementClass(card, 'div', 'mosque-price');
    const tooltipContent = addElementClass(card, 'div', 'tooltip');
    if (type === 0) {
        addElementClass(mainContent, 'div', 'text').innerText = '5th ';
        createAssistantStack(mainContent, 'neutral', 1);
        tooltipContent.innerHTML = `Gain 5th assistant`;
    }
    else if (type === 1) {
        addElementClass(mainContent, 'div', 'text').innerText = `${repeatEmoji}${diceEmoji}`;
        tooltipContent.innerHTML =
            `When rolling dice,<br>`
            + `You can change one<br>`
            + `to 4 or reroll both.`;
    }
    else if (type === 2) {
        addElementClass(mainContent, 'div', 'text').innerHTML =
            `in ${packageEmoji}<br>`
            + `<div class="inline-coin">2</div>: +${inlineAny}`;
        tooltipContent.innerHTML =
            `When gaining resource<br>`
            + `in a warehouse, you may<br>`
            + `pay 2 ${moneySymbol} to gain one<br>`
            + `of any other resource`;
    }
    else if (type === 3) {
        addElementClass(mainContent, 'div', 'text').innerHTML =
            `<div class="inline-coin">2</div>:`;
        createAssistantStack(mainContent, 'neutral', 1);
        mainContent.append(document.createTextNode(' -> '));
        createPlayerStack(mainContent, 'neutral', 2);
        tooltipContent.innerHTML =
            `At the start of a round<br>`
            + `you may pay 2 ${moneySymbol} to move<br>`
            + `one assistant to your stack`;
    }
    if (cost <= 3) {
        for (let i = 0; i < cost; i++) {
            resourceSlot(priceContent, type);
        }
    } else {
        priceContent.append(document.createTextNode(`${cost}x `));
        resourceSlot(priceContent, type);
    }
    return card;
}