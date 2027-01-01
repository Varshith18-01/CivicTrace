// ---------------------------------------------------------------------------
// REAL-TIME DATA FLOW (read this first)
//
//   1. A client (browser) opens a Socket.io connection to this server.
//      The server automatically puts it in the "public" room.
//      A client may also ask to join "authority:<id>" or "department:<id>" rooms
//      by emitting a "subscribe" event.
//
//   2. A REST request arrives (e.g. POST /api/complaints). The route calls the
//      MySQL stored procedure, which writes the data. MySQL stays the single
//      source of truth.
//
//   3. Only AFTER MySQL confirms the write, the route calls publish(). That
//      pushes a small event ("complaint:created") to every connected browser
//      in the target rooms. Browsers update instantly, with no page refresh.
//
//   Events sent in Phase 1: complaint:created, complaint:updated
//   (Phase 4 adds pattern:alert and escalation:created through this same publish().)
// ---------------------------------------------------------------------------
const { Server } = require('socket.io');

let io = null;

function initRealtime(httpServer, corsOrigin) {
  io = new Server(httpServer, { cors: { origin: corsOrigin } });

  io.on('connection', (socket) => {
    // Everyone receives public-safe complaint events.
    socket.join('public');
    socket.emit('realtime:ready', { socketId: socket.id, rooms: ['public'] });

    // Optional: join the room of an authority or department to receive targeted events later.
    // Example from a browser: socket.emit('subscribe', { authId: 2 }, (res) => console.log(res));
    socket.on('subscribe', (payload, ack) => {
      const { authId, deptId } = payload || {};
      const joined = [];
      if (Number.isInteger(authId) && authId > 0) {
        socket.join(`authority:${authId}`);
        joined.push(`authority:${authId}`);
      }
      if (Number.isInteger(deptId) && deptId > 0) {
        socket.join(`department:${deptId}`);
        joined.push(`department:${deptId}`);
      }
      if (typeof ack === 'function') ack({ ok: true, joined });
    });
  });

  return io;
}

// Send an event to one or more rooms. Safe to call even if Socket.io is not started.
// Chaining .to() sends to the union of rooms, and a socket in several rooms gets it once.
function publish(event, payload, rooms = ['public']) {
  if (!io) return;
  let target = io;
  for (const room of rooms) target = target.to(room);
  target.emit(event, payload);
}

module.exports = { initRealtime, publish };
