import assert from 'node:assert/strict';
import {Maze} from '../maze.js';
const signatures=new Set();
for(let i=0;i<500;i++){
  const {maze,points}=Maze.create();
  assert.ok(points.key && points.exit,'key and exit exist');
  assert.notDeepEqual(points.start,points.key,'key is not at start');
  assert.notDeepEqual(points.start,points.exit,'exit is not at start');
  assert.notDeepEqual(points.key,points.exit,'key and exit differ');
  const fromStart=maze.distances(points.start),fromKey=maze.distances(points.key);
  assert.ok(fromStart[points.key.y][points.key.x]>0,'key is reachable');
  assert.ok(fromKey[points.exit.y][points.exit.x]>0,'exit is reachable from key');
  signatures.add(`${points.key.x},${points.key.y}:${points.exit.x},${points.exit.y}`);
}
assert.ok(signatures.size>450,'placements vary between generated mazes');
console.log(`PASS: 500 solvable mazes; ${signatures.size} distinct key/exit placements.`);
