import { randomBytes } from "node:crypto";
import { WebSocket, WebSocketServer } from "ws";
import { Match, STEP } from "./match.ts";

const MAX_ROOMS = 32;
const MAX_CONNECTIONS = 3 * MAX_ROOMS;
const ROOM_CODE = /^[A-Za-z0-9_-]{16}$/;

function publish(room) {
  const state = JSON.stringify(room.match.snapshot());
  for (const socket of room.sockets) {
    if (socket.readyState !== WebSocket.OPEN) continue;
    // 受信が追いつかない端末のために、古い座標を際限なく蓄積しない。
    if (socket.bufferedAmount > 64 * 1024) socket.terminate();
    else socket.send(state);
  }
}

function clock(rooms) {
  let previous = performance.now();
  let elapsed = 0;
  let frames = 0;
  return setInterval(() => {
    const now = performance.now();
    elapsed += Math.min(0.25, (now - previous) / 1000);
    previous = now;
    while (elapsed >= STEP) {
      elapsed -= STEP;
      frames++;
      for (const room of rooms.values()) {
        if (!room.match.active) continue;
        room.match.step();
        if (frames % 3 === 0 || !room.match.active) publish(room);
      }
    }
  }, STEP * 1000);
}

function connect(socket, rooms) {
  let room, slot;
  let alive = true;
  const heartbeat = setInterval(() => {
    if (!alive || !room) return socket.terminate();
    alive = false;
    socket.ping();
  }, 10_000);
  socket.on("pong", () => { alive = true; });
  socket.on("error", () => socket.terminate());
  socket.once("close", () => {
    clearInterval(heartbeat);
    if (!room) return;
    room.sockets.delete(socket);
    room.match.leave(slot);
    if (room.sockets.size) publish(room);
    else rooms.delete(room.code);
  });

  function fail(reason) {
    socket.send(JSON.stringify({ type: "error", reason }));
    socket.close(1008);
  }

  function join(code) {
    if (typeof code !== "string" || (code && !ROOM_CODE.test(code))) return fail("invalid");
    if (!code) {
      if (rooms.size >= MAX_ROOMS) return fail("busy");
      code = randomBytes(12).toString("base64url");
      rooms.set(code, { code, match: new Match(), sockets: new Set() });
    }
    const target = rooms.get(code);
    if (!target) return fail("missing");
    slot = target.match.join();
    if (slot === -1) return fail("full");
    room = target;
    room.sockets.add(socket);
    socket.send(JSON.stringify({ type: "welcome", room: code, slot }));
    publish(room);
  }

  let second = 0;
  let count = 0;
  socket.on("message", (data, binary) => {
    if (socket.readyState !== WebSocket.OPEN) return;
    const now = Math.floor(performance.now() / 1000);
    if (second !== now) { second = now; count = 0; }
    if (binary || ++count > 120) return fail("invalid");
    let message;
    try { message = JSON.parse(data.toString()); }
    catch { return fail("invalid"); }

    if (!room) return message?.type === "join" ? join(message.room) : fail("invalid");
    if (message?.type === "ready" && typeof message.ready === "boolean") {
      if (room.match.setReady(slot, message.ready)) publish(room);
    } else if (message?.type === "input" && [-1, 0, 1].includes(message.steer)
        && typeof message.brake === "boolean" && typeof message.drift === "boolean") {
      room.match.input(slot, message);
    } else {
      fail("invalid");
    }
  });
}

export function attachRooms(server) {
  const rooms = new Map();
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 512, closeTimeout: 2000 });
  const timer = clock(rooms).unref();
  server.on("upgrade", (req, socket, head) => {
    const { origin, host } = req.headers;
    if (req.url !== "/race" || !host || (origin !== `http://${host}` && origin !== `https://${host}`)) {
      return socket.destroy();
    }
    if (sockets.clients.size >= MAX_CONNECTIONS) return socket.destroy();
    sockets.handleUpgrade(req, socket, head, (ws) => connect(ws, rooms));
  });
  server.once("close", () => {
    clearInterval(timer);
    sockets.close();
  });
}
