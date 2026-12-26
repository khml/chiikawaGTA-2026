import assert from "node:assert/strict";
import { on, once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { WebSocket } from "ws";
import { COUNTDOWN, LAPS } from "../src/race/race.ts";
import { JoinLimit } from "./admission.ts";
import { Match, STEP } from "./match.ts";
import { attachRooms } from "./rooms.mjs";

function readyMatch() {
  const match = new Match();
  match.setReady(match.join(), true);
  match.setReady(match.join(), true);
  return match;
}

test("2人の3周分の順位はゴール順で、再戦は両者の同意後に同じグリッドから始まる", () => {
  const match = readyMatch();
  const start = match.snapshot();
  const laps = [new Set(), new Set()];
  for (let i = 0; match.active && i < 120 / STEP; i++) {
    match.step();
    match.snapshot().racers.forEach((r, j) => laps[j].add(r.lap));
  }
  const end = match.snapshot();
  assert.equal(end.phase, "results");
  for (const seen of laps) assert.deepEqual([...seen], [1, 2, 3]);
  const [first, second] = end.racers.sort((a, b) => a.rank - b.rank);
  assert.equal(first.rank, 1);
  assert.equal(second.rank, 2);
  assert.ok(first.finished > 0 && second.finished >= first.finished);
  assert.deepEqual(end.players, [{ ready: false }, { ready: false }]);
  match.setReady(0, true);
  match.step();
  assert.equal(match.phase, "results");
  match.setReady(1, true);
  assert.deepEqual(match.snapshot(), start);
});

test("先着から20秒後に未完走が決まり、止まった相手を待ち続けない", () => {
  const match = readyMatch();
  for (let i = 0; match.active && i < 120 / STEP; i++) {
    match.input(1, { steer: 0, brake: true });
    match.step();
  }
  const { phase, time, racers } = match.snapshot();
  assert.equal(phase, "results");
  assert.equal(racers[0].lap, LAPS);
  assert.ok(Math.abs(time - racers[0].finished - 20) <= STEP);
  assert.equal(racers[1].finished, null);
  assert.equal(racers[1].rank, 2);
});

async function openServer(t, creationKey) {
  const server = createServer();
  attachRooms(server, creationKey);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const host = `127.0.0.1:${server.address().port}`;
  const sockets = [];
  t.after(async () => {
    sockets.forEach((socket) => socket.terminate());
    await new Promise((resolve) => server.close(resolve));
  });
  return async (room = "", origin = `http://${host}`, key) => {
    const socket = new WebSocket(`ws://${host}/race`, { origin });
    sockets.push(socket);
    await once(socket, "open");
    const messages = on(socket, "message", { close: ["close"] });
    const send = (message) => socket.send(JSON.stringify(message));
    const receive = async (accept = () => true) => {
      for (;;) {
        const { value, done } = await messages.next();
        assert.ok(!done, "必要な応答の前に接続が閉じた");
        const message = JSON.parse(value[0]);
        if (accept(message)) return message;
      }
    };
    send({ type: "join", room, key });
    return { socket, send, receive, reply: await receive() };
  };
}

test("入室待ちと短時間の接続には送信元別の上限があり、ほかの人の枠は残る", () => {
  const limit = new JoinLimit();
  const pending = Array.from({ length: 4 }, () => limit.reserve("A", 0));
  assert.equal(limit.reserve("A", 0), null);
  assert.ok(limit.reserve("B", 0));
  for (const release of pending) release();
  for (let i = 0; i < 12; i++) limit.reserve("A", 500)();
  assert.equal(limit.reserve("A", 9999), null);
  assert.ok(limit.reserve("B", 9999));
  assert.ok(limit.reserve("A", 10000));
});

test("外部向けのルームは合言葉を知る人だけが作れ、相手は招待だけで入れる", async (t) => {
  const key = "example-only-for-test";
  const connect = await openServer(t, key);
  assert.deepEqual((await connect()).reply, { type: "error", reason: "locked" });
  assert.deepEqual((await connect("", undefined, key.toUpperCase())).reply, { type: "error", reason: "denied" });
  const { room } = (await connect("", undefined, key)).reply;
  assert.match(room, /^[A-Za-z0-9_-]{16}$/);
  assert.deepEqual((await connect(room)).reply, { type: "welcome", room, slot: 1 });
});

test("別端末の2人だけが同じ合図と操作結果を受け、途中で空いた席に次の参加者が入れる",
  { timeout: 12_000 }, async (t) => {
    const connect = await openServer(t);
    const a = await connect();
    const { room } = a.reply;
    assert.match(room, /^[A-Za-z0-9_-]{16}$/);
    assert.deepEqual(a.reply, { type: "welcome", room, slot: 0 });
    const b = await connect(room);
    assert.deepEqual(b.reply, { type: "welcome", room, slot: 1 });
    assert.deepEqual((await connect(room)).reply, { type: "error", reason: "full" });

    async function shared(accept) {
      const [left, right] = await Promise.all([a.receive(accept), b.receive(accept)]);
      assert.deepEqual(left, right);
      return left;
    }

    a.send({ type: "ready", ready: true });
    const lobby = await shared((s) => s.players[0].ready && s.players[1]);
    assert.equal(lobby.phase, "lobby");
    assert.equal(lobby.players[1].ready, false);
    b.send({ type: "ready", ready: true });
    const start = await shared((s) => s.phase === "countdown");
    assert.equal(start.countdown, COUNTDOWN);
    assert.deepEqual(start.racers, lobby.racers);
    const grid = await shared((s) => s.phase === "countdown" && s.countdown < 1);
    assert.deepEqual(grid.racers, start.racers);
    const controls = setInterval(() => {
      a.send({ type: "input", steer: 0, brake: true, drift: false });
      b.send({ type: "input", slot: 0, x: 999, pace: 0, steer: 1, brake: false, drift: false });
    }, 150);
    t.after(() => clearInterval(controls));
    const race = await shared((s) => s.phase === "racing" && s.time > 0.4);
    clearInterval(controls);
    assert.equal(race.racers[0].speed, 0);
    assert.equal(race.racers[0].x, grid.racers[0].x);
    assert.equal(race.racers[1].rank, 1);
    assert.ok(race.racers[1].heading > grid.racers[1].heading);
    assert.ok(Math.abs(race.racers[1].x) < 10);
    const recovered = await shared((s) => s.time > 1.5);
    assert.ok(recovered.racers[0].speed > 0, "届かなくなったブレーキは自動解除");

    a.socket.close();
    const waiting = await b.receive((s) => s.phase === "lobby");
    assert.deepEqual(waiting.players, [null, { ready: false }]);
    assert.deepEqual(waiting.racers, grid.racers);
    const c = await connect(room);
    assert.deepEqual(c.reply, { type: "welcome", room, slot: 0 });
    b.send({ type: "ready", ready: true });
    c.send({ type: "ready", ready: true });
    const countdown = (s) => s.phase === "countdown";
    assert.deepEqual(await b.receive(countdown), await c.receive(countdown));
  });

test("他サイトの接続、不明な招待と不正操作を拒否し、最後の退室で部屋がなくなる",
  { timeout: 5000 }, async (t) => {
    const connect = await openServer(t);
    await assert.rejects(connect("", "https://other.invalid"));
    assert.deepEqual((await connect("short")).reply, { type: "error", reason: "invalid" });
    const a = await connect();
    a.send({ type: "input", steer: 2, brake: false, drift: false });
    assert.deepEqual(await a.receive((s) => s.type === "error"), { type: "error", reason: "invalid" });
    await once(a.socket, "close");
    assert.deepEqual((await connect(a.reply.room)).reply, { type: "error", reason: "missing" });
  });
