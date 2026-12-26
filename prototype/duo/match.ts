import { createKart, type KartInput } from "../src/race/drive.ts";
import { assist, easeSteer } from "../src/race/feel.ts";
import { createRace, lapOf, rankOf, stepRace } from "../src/race/race.ts";
import { course } from "./course.ts";

export const STEP = 1 / 60;
const FINISH_GRACE = 20;
const INPUT_TIMEOUT = 0.75;
const neutral = { steer: 0 };

function grid() {
  const race = createRace(course, 2);
  // 1人用の追い上げ配置では参加順で差がつくため、2台を横一列にそろえる。
  const { s, distance } = race.racers[1];
  race.racers[0] = { s, distance, kart: createKart(course.at(s, -2)), finished: null };
  return race;
}

interface Player {
  ready: boolean;
  input: KartInput;
  steer: number;
  age: number;
}

const player = (): Player => ({ ready: false, input: neutral, steer: 0, age: 0 });

export class Match {
  private race = grid();
  private players: (Player | null)[] = [null, null];
  phase: "lobby" | "countdown" | "racing" | "results" = "lobby";

  get active() {
    return this.phase === "countdown" || this.phase === "racing";
  }

  join() {
    const slot = this.players.indexOf(null);
    if (slot !== -1) this.players[slot] = player();
    return slot;
  }

  leave(slot: number) {
    this.players[slot] = null;
    if (this.players[1 - slot]) this.players[1 - slot] = player();
    this.race = grid();
    this.phase = "lobby";
  }

  setReady(slot: number, ready: boolean) {
    const current = this.players[slot];
    if (!current || this.active || current.ready === ready) return false;
    current.ready = ready;
    if (this.players.every((p) => p?.ready)) {
      this.race = grid();
      this.phase = "countdown";
    }
    return true;
  }

  input(slot: number, { steer, brake, drift }: KartInput) {
    const current = this.players[slot];
    if (!this.active || !current) return;
    current.input = { steer, brake, drift };
    current.age = 0;
  }

  step() {
    if (!this.active) return;
    const inputs = this.race.racers.map(({ kart, finished }, slot) => {
      const current = this.players[slot]!;
      // 通信が止まったまま最後のキー入力だけが効き続けるのを防ぐ。
      current.age += STEP;
      const input = current.age > INPUT_TIMEOUT || finished !== null ? neutral : current.input;
      current.steer = easeSteer(current.steer, input.steer, STEP);
      return assist({ ...input, steer: current.steer }, kart, course);
    });
    this.race = stepRace(this.race, inputs, STEP);
    if (this.race.countdown > 0) return;
    this.phase = "racing";
    const times = this.race.racers.map((r) => r.finished ?? Infinity);
    if (times.every(Number.isFinite) || this.race.time - Math.min(...times) >= FINISH_GRACE) {
      this.phase = "results";
      this.players = [player(), player()];
    }
  }

  snapshot() {
    const { racers, time, countdown } = this.race;
    return {
      type: "state", phase: this.phase, time, countdown,
      players: this.players.map((p) => p && { ready: p.ready }),
      racers: racers.map((r, i) => {
        const { x, z, y, heading, speed, drift, charge, boost } = r.kart;
        return { x, z, y, heading, speed, drift, charge, boost,
          lap: lapOf(this.race, r), rank: rankOf(this.race, i), finished: r.finished };
      }),
    };
  }
}
