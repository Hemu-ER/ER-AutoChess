const assert = require('node:assert/strict');
const { sniperPool } = require('../js/shared/board-effects');
const { collectPrep } = require('../js/client/m1115-board-effects');
const { CombatEngine } = require('../js/shared/combat-engine');
for (let round = 0, previous = []; round < 256; round++) {
  const pool = sniperPool(Math.random, previous);
  assert.equal(pool.length, 2);
  assert.ok(pool.every(p => !previous.some(q => q.x === p.x && q.y === p.y)));
  assert.equal(collectPrep({pool}).length, 0);
  assert.equal(collectPrep({pool, focus:{synergy:'저격수'}}).filter(z=>z.id==='sniper').length, 2);
  previous = pool;
}
function reserveAttack(items) {
  const unit = {characterId:'hyunwoo', x:1,y:1,star:3};
  const engine = new CombatEngine({teamA:[unit],teamB:[unit],augmentsA:['P13'],reservesA:[{characterId:'aya',star:1,items}],masteryA:20,teamMasteryA:{offense:2},seed:124});
  for(let i=0;i<100;i++) {
    engine.step();
    const reserve=engine.runtime.units.find(u=>u.characterId==='aya');
    if(reserve)return reserve.atk;
  }
  throw Error('P13 swap missing');
}
const gear=require('../js/shared/items').all['검집'];
assert.ok(Math.abs((reserveAttack(['검집'])-reserveAttack([]))-gear.stats.atk*1.1)<1e-6);
console.log('M11-18 system regression PASS');
