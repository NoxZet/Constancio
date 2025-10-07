export const Cards = {
	Back: 'back',
	Resource: 'res',
	Money: 'money',
	DoublePalace: 'palace',
	DoubleDealer: 'dealer',
	DoublePost: 'post',
	JailMember: 'member',
	Move0: 'move0',
	Move3to4: 'move34',
	CollectAssistant: 'ass',
	FreeMarket: 'market',
}
export type Card = string;

export function shuffle<T>(items: T[]): T[] {
	const shuffled = [];
	while (items.length > 0) {
		shuffled.push(...items.splice(Math.floor(Math.random() * items.length), 1));
	}
	return shuffled;
}
