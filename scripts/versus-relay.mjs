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
  // socket.seat changes if this connection resumes an earlier seat.
  socket.seat = randomUUID().slice(0, 8);
  sockets.set(socket.seat, socket);
  socket.alive = true;
  socket.on('pong', () => (socket.alive = true));
  socket.on('message', (data) => {
    if (String(data) === 'pong') return;
    if (!socket.seat) return;
    try {
      const message = JSON.parse(String(data));
      if (message?.type !== 'resume') return hub.handle(socket.seat, message);
      const id = hub.seatFor(message.code, message.token);
      if (!id) return socket.send(JSON.stringify({ type: 'error', code: 'expired', message: 'Your seat in that room has expired.' }));
      if (socket.seat !== id) hub.drop(socket.seat); // one connection, one seat
      const old = sockets.get(id);
      if (old && old !== socket) {
        old.seat = null;
        old.terminate();
      }
      sockets.delete(socket.seat);
      socket.seat = id;
      sockets.set(id, socket);
      hub.back(id);
    } catch (error) {
      console.warn('bad message', error.message);
    }
  });
  socket.on('error', () => {});
  socket.on('close', () => {
    if (!socket.seat) return;
    sockets.delete(socket.seat);
    hub.lost(socket.seat);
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
