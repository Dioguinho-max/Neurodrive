const assert=require('node:assert/strict'),fs=require('node:fs'),{PGlite}=require('@electric-sql/pglite'),records=require('../../server/records.cjs');
const host={};for(const f of ['neuro-pista-track.js','neurodrive-hud.js'])new Function('window',fs.readFileSync('output/'+f,'utf8'))(host);
for(const id of ['urbano','costa','canion','boreal']){
 const track=host.createNeuroTrack(id);assert.equal(track.id,id);assert.equal(track.experimental,false);
 assert(track.length>4000);assert(track.halfWidth>=52);
 for(let d=0;d<track.length;d+=20){const p=track.pointAt(d);assert(track.contains(p.x,p.y));assert(Number.isFinite(track.heightAt(p.x,p.y)));}
 assert(host.createNeuroCareer().record(id,45));assert(host.createNeuroDriftCareer().goals[id]);
 records.filters(new URLSearchParams({track:id}));
 for(const file of ['corrida.html','online.html'])assert(fs.readFileSync('output/'+file,'utf8').includes('value="'+id+'"'));
}
(async()=>{const db=new PGlite();try{
 const schema=fs.readFileSync('server/cloud-schema.sql','utf8');await db.exec(schema);
 await db.exec("INSERT INTO neurodrive.players(username,password_hash,salt) VALUES('test','hash','salt'); INSERT INTO neurodrive.lap_records VALUES('beta-1','serra',1,40000,1,'original');");
 await db.exec(schema);
 for(const id of ['urbano','costa','canion','boreal']){
  await db.query("INSERT INTO neurodrive.lap_records VALUES('beta-1',$1,1,40000,1,'original')",[id]);
  await db.query("INSERT INTO neurodrive.drift_records VALUES(1,$1,1000,500,'stable',1)",[id]);
 }
 assert.equal((await db.query('SELECT count(*)::int AS count FROM neurodrive.lap_records')).rows[0].count,5);
 console.log('OK: official circuits, road geometry, local progression, menus and repeatable SQL migration preserving prior records.');
}finally{await db.close();}})().catch(e=>{console.error(e);process.exitCode=1});
