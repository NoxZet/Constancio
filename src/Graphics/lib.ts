import { splitIntoNumberString } from "commonLib";

export function addElementClass<T extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tagName: T, className?: string, idName?: string) {
    return parent.appendChild(createElementClass(tagName, className, idName));
}

export function createElementClass<T extends keyof HTMLElementTagNameMap>(tagName: T, className?: string, idName?: string) {
    const elem = document.createElement(tagName);
    if (className)
        elem.className = className;
    if (idName)
        elem.id = idName;
    return elem;
}

export async function wait(ms: number) {
    return new Promise(res =>
        setTimeout(res, ms)
    );
}

/**
 * 
 * @param strIn 
 * @param splitter 
 */
export function splitIntoNumberJson(strIn: string, splitter: string) {
    const [num, str] = splitIntoNumberString(strIn, splitter);
    try {
        return [num, JSON.parse(str)];
    } catch (error) {
        console.log("Invalid JSON: " + str);
        alert("Received invalid message!");
        throw error;
    }
}
