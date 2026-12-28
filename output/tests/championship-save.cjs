const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),{PGlite}=require('@electric-sql/pglite'),{CloudStore}=require('../../server/cloud-store.cjs');
const {local,winners,gold}=require('../../server/championship.cjs');
(async()=>{
const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE players(id TEXT PRIMARY KEY);CREATE TABLE inventory(player_id TEXT,skin TEXT,PRIMARY KEY(player_id,skin));');
const sqlite=local(db), state={id:'cup-one',owner:'a',calendar:['serra','veloz','tecnico'],round:1,scored:'race-one',scores:[{id:'a',points:25,wins:1},{id:'b',points:18,wins:0}]};
sqlite.saveChampionship('a',state);assert.deepEqual(sqlite.loadChampionship('a',state.id),state);assert.equal(sqlite.loadChampionship('b',state.id),null);assert.equal(sqlite.listChampionships('b').length,0);assert.throws(()=>sqlite.saveChampionship('b',{...state,owner:'b'}));
assert.equal(db.prepare('SELECT count(*) n FROM inventory').get().n,0);
const complete={...state,round:3};sqlite.saveChampionship('a',complete);sqlite.saveChampionship('a',complete);assert.equal(db.prepare('SELECT count(*) n FROM inventory').get().n,1);
assert.deepEqual(winners({...complete,scores:[{id:'a',points:25,wins:1},{id:'b',points:25,wins:1}]}),['a','b']);
assert.deepEqual(winners({...complete,scores:[{id:'a',points:0,wins:0}]}),[]);db.close();
const pg=new PGlite();
const pool={async query(sql,params){const r=params?await pg.query(sql,params):(await pg.exec(sql)).at(-1);return {...r,rowCount:r.affectedRows??r.rows?.length??0}},async connect(){return {query:this.query.bind(this),release(){}}}};
const store=new CloudStore(pool);
try{
await store.init();const a=await store.create('save_pilot','hash','salt'),b=await store.create('other_pilot','hash','salt');
const saved={...state,owner:String(a.id),scores:[{id:String(a.id),points:25,wins:1},{id:String(b.id),points:18,wins:0}]};
await store.saveChampionship(a.id,saved);await store.init();assert.deepEqual(await store.loadChampionship(a.id,saved.id),saved);assert.equal(await store.loadChampionship(b.id,saved.id),null);
await assert.rejects(store.saveChampionship(b.id,{...saved,owner:String(b.id)}));
assert(!(await store.profile(a.id)).owned.includes('champion-exclusive'));
await store.saveChampionship(a.id,{...saved,round:3});await store.saveChampionship(a.id,{...saved,round:3});
assert.equal((await store.profile(a.id)).owned.filter(s=>s==='champion-exclusive').length,1);assert(!(await store.profile(b.id)).owned.includes('champion-exclusive'));
await assert.rejects(store.saveDrift(a.id,{track:'serra',score:gold.serra,combo:gold.serra+1,setup:'stable'}));
assert(!(await store.profile(a.id)).owned.includes('drift-gold-exclusive'));
assert.equal((await store.driftBoard(a.id,'serra')).me,null);
await store.saveDrift(a.id,{track:'serra',score:gold.serra-1,combo:10,setup:'stable'});assert(!(await store.profile(a.id)).owned.includes('drift-gold-exclusive'));
await store.saveDrift(a.id,{track:'serra',score:gold.serra,combo:10,setup:'stable'});assert((await store.profile(a.id)).owned.includes('drift-gold-exclusive'));
await assert.rejects(store.buy(b.id,'champion-exclusive',true),e=>e.status===403);
console.log('OK: SQLite/PostgreSQL saved calendar, account isolation, champion/tie rewards, idempotence and drift gold threshold.');
}finally{await pg.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
