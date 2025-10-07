import { Dict } from "commonLib";
import Game, { PlayerKey, PLAYER_SPECTATOR_KEY, ReturnPlayer, ReturnPlayerMap } from "Game/Game";
import createHTTPServer from "Network/HTTPServer";
import WSServer from "Network/WSServer";
import WSUser from "Network/WSUser";

// If user is set to undefined, this player is not connected to the game
type Player = {
    user?: WSUser, username: string, roomId: string, playerKey: PlayerKey, lastUpdate: DOMHighResTimeStamp
};

type GameRoom = {
    game: Game, roomId: string, players: Player[], spectators: Player[],
};

const games: Dict<GameRoom> = {};
const replaceTimeOut = 1000 * 10;
const dropTimeOut = 1000 * 300;

const httpServer = createHTTPServer();
const wsServer = new WSServer(httpServer);

function sendUpdate(user: WSUser, updates: ReturnPlayer[]) {
    if (updates.length > 0) {
        user.send('update:' + JSON.stringify(updates));
    }
}

function sendAllUpdates(game: GameRoom, updates: ReturnPlayerMap) {
    for (const player of [...game.players, ...game.spectators]) {
        if (player.user && performance.now() > dropTimeOut + player.lastUpdate) {
            delete player.user;
        }
    }
    for (const player of game.players) {
        if (player.user && updates[player.playerKey as number])
            sendUpdate(player.user, updates[player.playerKey as number]);
    }
    if (updates[game.game.playerCount]) {
        for (const spectator of game.spectators) {
            if (spectator.user)
                sendUpdate(spectator.user, updates[game.game.playerCount]);
        }
    }
}

wsServer.addConnectionListener(user => {
    let player: Player | null = null;
    user.addClosingListener(() => {
        player?.user && delete player.user;
    }, true, true);
    user.addMessageListener(message => {
        if (message !== 'ping')
            console.log(message);
        if (player && player.user !== user) {
            user.send('timeout');
            player = null;
            return;
        }
        const command = message.split(':', 1)[0];
        // Joining
        if ('join' === command) {
            if (player) {
                user.send('joinfail:Already connected, refresh your page');
                return;
            }
            // Parse input
            const parts = message.split(':', 3);
            const roomId = parts[1];
            const username = parts[2];
            if (!parts[1]?.match(/^[A-Z]{4}$/) || !parts[2] || parts[2].length < 3 || parts[2].length > 15 || parts[2].includes(':')) {
                user.send('joinfail:Invalid room or username');
                return;
            }
            // Create room if code doesn't exist
            if (!games[roomId]) {
                games[roomId] = {
                    game: new Game(2),
                    roomId,
                    players: [],
                    spectators: [],
                };
            }
            const gameRoom = games[roomId];
            // Player was connected before
            const alreadyPlayer = (
                gameRoom.players.find(player => player.username === username)
                ?? gameRoom.spectators.find(player => player.username === username)
            );
            if (alreadyPlayer) {
                // Timed out?
                if (alreadyPlayer.user && performance.now() > replaceTimeOut + alreadyPlayer.lastUpdate) {
                    delete alreadyPlayer.user;
                }
                if (alreadyPlayer.user) {
                    user.send('joinfail:Username already in room');
                    return;
                }
                player = alreadyPlayer;
                player.user = user;
                player.lastUpdate = performance.now();
            }
            // Connect new player
            else {
                const joinedKey = gameRoom.game.join(username);
                player = {
                    user: user,
                    lastUpdate: performance.now(),
                    username,
                    roomId: gameRoom.roomId,
                    playerKey: joinedKey,
                }
                if (joinedKey === PLAYER_SPECTATOR_KEY) {
                    gameRoom.spectators.push(player);
                } else {
                    gameRoom.players.push(player);
                }
            }
            // Send room info to the player
            const names = `names:${JSON.stringify(gameRoom.game.usernames)}`;
            user.send(`joined:dp:${gameRoom.game.playerCount}:${player.playerKey}`);
            // The game was started before this player joined, send already generated updates
            if (gameRoom.game.started) {
                const playerIndex = (player.playerKey === PLAYER_SPECTATOR_KEY) ? gameRoom.game.playerCount : player.playerKey;
                sendUpdate(user, [
                    names,
                    ...gameRoom.game.playerProgress[playerIndex],
                ]);
            } else {
                const allUpdates = gameRoom.game.tickGame();
                allUpdates.forEach(update => update.unshift(names));
                sendAllUpdates(gameRoom, allUpdates);
            }
        }
        else {
            if (player) {
                player.lastUpdate = performance.now();
            } else {
                user.send(`error:You aren't connected to a lobby`);
                return;
            }
            if ('play' === command) {
                const gameRoom = games[player.roomId];
                if (player.playerKey === PLAYER_SPECTATOR_KEY) {
                    user.send(`error:You are a spectator`);
                    return;
                }
                const response = gameRoom.game.play(player.playerKey, message.substring(5));
                if (response !== true) {
                    user.send(`error:${response}`);
                    return;
                }
                sendAllUpdates(gameRoom, gameRoom.game.tickGame());
            } else if ('ping' === command) {
                user.send(`pong`);
            } else {
                user.send(`error:Unrecognized joined command ${command}`);
            }
        }
    });
});
wsServer.establish();
