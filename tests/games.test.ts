import assert from "node:assert/strict";
import test from "node:test";

import { flagMine, newMines, newSnake, revealMine, stepSnake } from "../src/os/games.ts";

const fixed = (v: number) => () => v;
/** A small seeded generator, so mines spread over the field. */
const seeded = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

test("snake moves, grows on food, ignores reversing, dies on the wall", () => {
  let s = newSnake(10, 5, fixed(0));
  const head = s.body[0];
  s = { ...s, food: { x: head.x + 1, y: head.y } };
  s = stepSnake(s, "left", fixed(0)); // reversing is ignored
  assert.deepEqual(s.body[0], { x: head.x + 1, y: head.y });
  assert.equal(s.body.length, 4);
  assert.equal(s.score, 1);
  for (let i = 0; i < 20 && !s.over; i++) s = stepSnake(s, null, fixed(0));
  assert.ok(s.over, "hits the right wall");
});

test("snake may move into the cell its tail is leaving", () => {
  let s = newSnake(10, 10, fixed(0.99));
  s = { ...s, body: [{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 4, y: 6 }, { x: 4, y: 5 }], dir: "up", food: { x: 0, y: 0 } };
  s = stepSnake(s, "left", fixed(0));
  assert.equal(s.over, false);
});

test("mines: first reveal is safe and floods, flags, win and loss", () => {
  let m = newMines(9, 9, 10);
  m = revealMine(m, 40, seeded(7));
  assert.equal(m.status, "playing");
  assert.equal(m.cells.filter((c) => c.mine).length, 10);
  assert.ok(!m.cells[40].mine && m.cells[40].open);
  const closed = m.cells.findIndex((c) => !c.open && !c.mine);
  if (closed >= 0) {
    const f = flagMine(m, closed);
    assert.ok(f.cells[closed].flag);
    assert.equal(revealMine(f, closed), f, "a flagged cell does not open");
  }
  let won = m;
  m.cells.forEach((c, i) => {
    if (!c.mine && !c.open) won = revealMine(won, i);
  });
  assert.equal(won.status, "won");
  const mine = m.cells.findIndex((c) => c.mine);
  assert.equal(revealMine(m, mine).status, "lost");
});
