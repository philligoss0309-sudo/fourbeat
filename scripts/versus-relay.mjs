// Local staging relay for online versus. Not a production service. Run: npm run relay
import { randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { RoomHub } from '../src/online/room.ts';

const port = Number(process.env.VERSUS_PORT || 8787);
const sockets = new Map();
const hub = new RoomHub((id, message) => {
  const socket = sockets.get(id);
  if (socket?.readyState === 1) socket.send(JSON.stringify(message));
});

const server = new WebSocketServer({ port, maxPayload: 4096 });
server.on('connection', (socket) => {
  const id = randomUUID().slice(0, 8);
  sockets.set(id, socket);
  socket.alive = true;
  socket.on('pong', () => (socket.alive = true));
  socket.on('message', (data) => {
    if (String(data) === 'pong') return;
    try {
      hub.handle(id, JSON.parse(String(data)));
    } catch (error) {
      console.warn('bad message', error.message);
    }
  });
  socket.on('error', () => {});
  socket.on('close', () => {
    sockets.delete(id);
    hub.drop(id);
  });
});
setInterval(() => hub.tick(), 1000);
setInterval(() => {
  for (const socket of server.clients) {
    if (!socket.alive) socket.terminate();
    else {
      socket.alive = false;
      socket.ping();
      // Browsers cannot see protocol pings; the client's silence timeout needs a text frame.
      socket.send('ping');
    }
  }
}, 5000);
server.on('listening', () => console.log(`versus relay on ws://0.0.0.0:${port}`));
