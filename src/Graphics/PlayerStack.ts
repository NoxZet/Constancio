import { addElementClass } from "./lib";
import { cardEmoji, Helper, inlineAny } from "constancio/Constants";

// frog, cat, boar, rabbit, fox
const merchantEmoji = [128056, 128049, 128023, 128048, 129418].map(code => String.fromCodePoint(code));
const defaultMerchantEmoji = String.fromCodePoint(128058);

function renderId(pId: number | string): string {
    return typeof pId === 'number' ? (pId + 1).toString() : pId;
}

export function fillAssistants(stack: HTMLDivElement, height: number) {
    for (let i = height - 1; i >= 0; i--) {
        const assistant = addElementClass(stack, 'div', 'cylinder assistant assistant-' + i);
        assistant.style.setProperty('--stack-level', i.toString());
    }
}

export function fillPlayerStack(stack: HTMLDivElement, pId: number | string, height: number) {
    stack.style.setProperty('--stack-height', (height).toString());
    stack.replaceChildren();
    const merchant = addElementClass(stack, 'div', 'cylinder merchant')
    merchant.innerText = (typeof pId === 'number' ? merchantEmoji[pId] : undefined) ?? defaultMerchantEmoji;
    merchant.style.setProperty('--stack-level', (height - 1).toString());
    fillAssistants(stack, height - 1);
}

export function createAssistantStack(parent: HTMLElement, pId: number | string, height: number): HTMLDivElement {
    const stack = addElementClass(parent, 'div', 'stack full-stack assistant-stack player-' + renderId(pId));
    stack.style.setProperty('--stack-height', (height).toString());
    fillAssistants(stack, height);
    return stack;
}

export function createPlayerStack(parent: HTMLElement, pId: number | string, height: number): HTMLDivElement {
    const stack = addElementClass(parent, 'div', 'stack full-stack merchant-stack player-' + renderId(pId));
    fillPlayerStack(stack, pId, height);
    return stack;
}

export function createTall(parent: HTMLElement, type: number | Helper) {
    const stack = addElementClass(parent, 'div', 'stack tall-stack');
    const top = addElementClass(stack, 'div', 'tall-top');
    addElementClass(stack, 'div', 'tall-body');
    addElementClass(stack, 'div', 'tall-bottom');
    if (typeof type === 'string') {
        stack.className += ' helper helper-' + type;
        if (type === 'gov') {
            top.innerText = cardEmoji;
        } else {
            top.innerHTML = inlineAny;
        }
    } else {
        stack.className += ' player-' + renderId(type);
    }
    return stack;
}
