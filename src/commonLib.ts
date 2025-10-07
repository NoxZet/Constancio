export type Dict<T> = {[key: string]: T};
export type ExactDict<K extends string, T> = {[key in K]: T};
export type ExactOptionalDict<K extends string, T> = {[key in K]?: T};

export function randomInt(min: number, max: number): number {
    return min + Math.floor(Math.random() * (max - min));
}

export function sum(nums: number[]): number {
    return nums.reduce((prev, curr) => prev + curr, 0);
}

export function splitTail(strIn: string, splitter: string): [string, string] {
    const splitterPos = strIn.indexOf(splitter);
    if (splitterPos === -1) {
        return [strIn, ''];
    } else {
        return [strIn.substring(0, splitterPos), strIn.substring(splitterPos + 1)];
    }
}

export function splitIntoNumberString(strIn: string, splitter: string): [number, string] {
    const [num, str] = splitTail(strIn, splitter);
    return [parseInt(num), str];
}

type TypeMap = {
    'string': string;
    'number': number;
    'boolean': boolean;
};
type MapTypes<T extends (keyof TypeMap)[]> = {
    // K in keyof T = for every numerical index i of the input array (0, 1, ... n)
    // T[K] extends keyof TypeMap = check whether tuple[i] exists
    // TypeMap[T[K]] = TypeMap[tuple[i]]
    [K in keyof T]: T[K] extends keyof TypeMap ? TypeMap[T[K]] : never;
};
/**
 * `splitParse('12:test:34:false', ':', 'number', 'string', 'string', 'boolean')` => `[12, 'test', '34', false]`
 * @param strIn String to be split eg `'12:test:34:false'`
 * @param splitter String to split by eg `':'`
 * @param typeName String representation of types eg `'number', 'string', 'string', 'boolean'`
 * @returns inputStr split by splitter and parsed according to typeNames, eg `[12, 'test', '34', false]`
 */
export function splitParse<T extends (keyof TypeMap)[]>(strIn: string, splitter: string, ...typeNames: T): MapTypes<T> {
    const fragments = strIn.split(splitter);
    return typeNames.map((type, i) => {
        switch (type) {
            case 'string': return i + 1 === typeNames.length
                ? fragments.slice(i).join(':')
                : fragments[i];
            case 'number': return parseInt(fragments[i]);
            case 'boolean': return fragments[i] === 'true' || fragments[i] === '1';
            default: throw new Error('Unknown type ' + type);
        }
    }) as MapTypes<T>;
}

export function taxiDistance(start: number, target: number) {
    return (
        Math.abs(start % 4 - target % 4)
        + Math.abs(Math.floor(start / 4) - Math.floor(Math.floor(target / 4)))
    );
}