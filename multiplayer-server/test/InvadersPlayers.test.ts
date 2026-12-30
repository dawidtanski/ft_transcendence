import assert from "node:assert/strict";
import type { Client } from "colyseus";
import { InvadersRoom } from "../src/rooms/InvadersRoom.js";

// Test player state without starting timers, matchmaking or a WebSocket server.
class PlayerRoom extends InvadersRoom {
  override setSimulationInterval() {}
  override async lock() {}
}

const client = (sessionId: string) => ({ sessionId }) as Client;

describe("Invaders player identity and slots", () => {
  for (const size of [2, 3]) {
    it(`preserves all ${size} nicknames and scores after a player leaves`, () => {
      const room = new PlayerRoom();
      room.onCreate({ players: size });
      const names = [" Alice ", "Bob", "Carol"].slice(0, size);
      names.forEach((name, index) => {
        room.onJoin(client(String(index)), { name });
      });

      const players = [...room.state.players.values()];
      assert.deepEqual(players.map(p => p.name), names.map(name => name.trim()));
      assert.equal(new Set(players.map(p => p.slot)).size, size);
      assert.deepEqual(players.map(p => p.x), size === 2 ? [260, 540] : [160, 400, 640]);
      assert.ok(players.every(p => p.lives === 3));

      room.state.players.get("1")!.score = 20;
      room.state.players.get("1")!.lives = 1;
      room.onLeave(client("1"));

      const serialized = room.state.toJSON();
      assert.equal(serialized.phase, "abandoned");
      assert.equal(Object.keys(serialized.players).length, size);
      assert.equal(serialized.players["1"].name, "Bob");
      assert.equal(serialized.players["1"].score, 20);
      assert.equal(serialized.players["1"].lives, 1);
    });
  }

  it("reuses the vacant slot while another player stays in the lobby", () => {
    const room = new PlayerRoom();
    room.onCreate({ players: 3 });
    room.onJoin(client("a"), { name: "Alice" });
    room.onJoin(client("b"), { name: "Bob" });
    room.onLeave(client("a"));
    room.onJoin(client("c"), { name: "Carol" });

    assert.equal(room.state.phase, "waiting");
    assert.equal(room.state.players.get("b")!.x, 400);
    assert.equal(room.state.players.get("c")!.x, 160);
    assert.equal(room.state.players.get("c")!.name, "Carol");
  });
});
