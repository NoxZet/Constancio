import WSClient from "Network/WSClient";
import { addElementClass } from "Graphics/lib";
import JoinFrame from "Graphics/JoinFrame";
import GameFrame from "Graphics/GameFrame";
import { PLAYER_SPECTATOR_KEY, ReturnPlayer } from "Game/Game";

const PING_PERIOD = 5 * 1000;

window.onload = () => {
    const root = document.getElementById('root') as HTMLBodyElement;
    const wsClient = new WSClient();
    wsClient.addConnectionListener(user => {
        let gameFrame: GameFrame | null = null;
        let joinFrame: JoinFrame | null = new JoinFrame(root, user);
        let connected = false;
        user.addMessageListener(message => {
            const header = message.split(':', 2)[0];
            if (joinFrame) {
                if (header === 'joinfail') {
                    joinFrame.reactivate();
                    alert(message.substring(9));
                }
                else if (header === 'joined') {
                    const parts = message.split(':', 4);
                    root.removeChild(root.children[0]);
                    joinFrame = null;
                    gameFrame = new GameFrame(root, user, parseInt(parts[2]),
                        parts[3] === PLAYER_SPECTATOR_KEY ? PLAYER_SPECTATOR_KEY : parseInt(parts[3])
                    );
                    connected = true;
                    setInterval(() => {
                        connected && user.send('ping');
                    }, PING_PERIOD);
                }
                else {
                    alert(`Unexpected message type "${header}"`);
                }
            }
            else if (gameFrame) {
                if (header === 'update') {
                    const updates = JSON.parse(message.substring(7)) as ReturnPlayer[];
                    gameFrame.renderUpdate(updates);
                }
                else if (header === 'error') {
                    alert(message.split(':', 2)[1]);
                }
                else if (header === 'timeout') {
                    alert('You were timed out by the server');
                    connected = false;
                }
                else if (header === 'pong') {}
                else {
                    alert(`Unexpected message type "${header}"`);
                }
            }
        });
    });
    wsClient.connect();
}
