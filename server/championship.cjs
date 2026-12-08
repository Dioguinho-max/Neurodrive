'use strict';
// Only called with server-owned standings; never accept points or winners from clients.
const gold={arena:5500,serra:4000,veloz:3500,tecnico:5000,urbano:4500,costa:4000,boreal:4600,canion:5000};
function winners(state){
 if(state.round!==state.calendar.length||!state.scored)return [];
 const scores=[...state.scores].sort((a,b)=>b.points-a.points||b.wins-a.wins);
 const leader=scores[0];
 return leader?.points>0?scores.filter(p=>p.points===leader.points&&p.wins===leader.wins).map(p=>p.id):[];
}
function local(db){
 db.exec("CREATE TABLE IF NOT EXISTS championships(id TEXT PRIMARY KEY,owner TEXT NOT NULL,state TEXT NOT NULL,updated INTEGER NOT NULL)");
 return {
  saveChampionship(owner,state){
   if(String(state.owner)!==String(owner))throw new Error('Championship owner mismatch');
   const prior=db.prepare('SELECT owner FROM championships WHERE id=?').get(state.id);
   if(prior&&prior.owner!==String(owner))throw new Error('Championship owner mismatch');
   db.exec('BEGIN IMMEDIATE');
   try{
    db.prepare('INSERT INTO championships VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state,updated=excluded.updated WHERE championships.owner=excluded.owner').run(state.id,String(owner),JSON.stringify(state),Date.now());
    for(const id of winners(state))db.prepare("INSERT OR IGNORE INTO inventory VALUES(?,'champion-exclusive')").run(id);
    db.exec('COMMIT');
   }catch(error){db.exec('ROLLBACK');throw error;}
  },
  listChampionships(owner){return db.prepare('SELECT state FROM championships WHERE owner=? ORDER BY updated DESC LIMIT 20').all(String(owner)).map(r=>JSON.parse(r.state));},
  loadChampionship(owner,id){const row=db.prepare('SELECT state FROM championships WHERE id=? AND owner=?').get(id,String(owner));return row?JSON.parse(row.state):null;}
 };
}
module.exports={gold,winners,local};
