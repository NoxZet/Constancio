import WebSocket, { WebSocketServer } from 'ws';

type MessageListener = (message: string) => void
type ErrorListener = () => void;
type ClosingListener = () => void;

type MessageEvent = {
    data: string | {toString: () => string}
}
declare class AnyWebSocket {
    addEventListener(
        method: 'message',
        cb: (event: MessageEvent) => void,
    ): void;
    addEventListener(
        method: 'error',
        cb: (event: {}) => void,
    ): void;
    addEventListener(
        method: 'close',
        cb: (event: {}) => void,
    ): void;
    close(code?: number): void;
    send(message: string): void;
};

export default class WSUser {
    protected expectDisconnect: boolean = false;
    protected messageListeners: MessageListener[] = [];
    protected errorListeners: ErrorListener[] = [];
    protected closingListeners: { listener: ClosingListener,
        triggerByManualClosure: boolean, triggerByError: boolean
    }[] = [];

    addMessageListener(listener: MessageListener) {
        this.messageListeners.push(listener);
    }

    removeMessageListener(listener: MessageListener) {
        const index = this.messageListeners.indexOf(listener);
        if (index >= 0)
            this.messageListeners.splice(index, 1);
    }

    addErrorListener(listener: ErrorListener) {
        this.errorListeners.push(listener);
    }

    addClosingListener(listener: ClosingListener,
        triggerByManualClosure: boolean = true, triggerByError: boolean = false
    ) {
        this.closingListeners.push({listener, triggerByManualClosure, triggerByError});
    }

    constructor(
        protected ws: AnyWebSocket,
        public readonly userId: number,
    ) {
        this.ws.addEventListener('message', event => {
            const data = event.data;
            if (typeof data !== 'string') {
                this.errorListeners.forEach(errorListener =>
                    errorListener()
                )
            } else {
                this.messageListeners.forEach(messageListener =>
                    messageListener(data)
                )
            }
        });
        this.ws.addEventListener('error', event => {
            this.errorListeners.forEach(errorListener => errorListener());
            this.closingListeners.forEach(closingListener =>
                closingListener.triggerByError && closingListener.listener()
            );
        });
        this.ws.addEventListener('close', event =>
            this.closingListeners.forEach(closingListener =>
                (closingListener.triggerByManualClosure || !this.expectDisconnect) && closingListener.listener()
            )
        );
    }

    close(code?: number) {
        this.expectDisconnect = true;
        this.ws.close(code);
    }

    send(message: string): void {
        this.ws.send(message);
    }
}