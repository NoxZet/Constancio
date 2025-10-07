export const PHASE_MOVEMENT = 0;
export const PHASE_PAY = 1;
export const PHASE_TILE = 2;
export const PHASE_HELPER = 3;
export const PHASE_END = 10;
export const PHASE_DEBUG_NAME = ['movement', 'merchant payment', 'tile action', 'helper encounter']
export const RESOURCE_NAME = ['Ring', 'Cloth', 'Spice', 'Fruit'];
export const MOSQUE_NAME = ['Blue', 'Red', 'Green', 'Yellow'];
export const moneySymbol = String.fromCodePoint(8378);
export const resourceEmoji = [128141, 129525, 129474, 127821].map(i => String.fromCodePoint(i));
export const packageEmoji = String.fromCodePoint(128230);
export const diceEmoji = String.fromCodePoint(127922);
export const diamondEmoji = String.fromCodePoint(128142);
export const cardEmoji = String.fromCodePoint(127924);
export const postEmoji = String.fromCodePoint(9993);
export const prisonEmoji = String.fromCodePoint(128110);
export const inlineAny = `<div class="inline-any"><div>`
    + `<div class="resource-0"></div><div class="resource-1"></div>`
    + `<div class="resource-2"></div><div class="resource-3"></div></div></div>`;

export const GOVERNOR = 'gov', SMUGGLER = 'smu';
export type Helper = typeof GOVERNOR | typeof SMUGGLER;