'use strict';
// One predictable formula for all completed activities, with a shared UTC daily cap.
const DAILY_LIMIT=3000,EVENT_LIMIT=600;
function reward({mode='race',laps=1,place=6,difficulty='normal',score=0}={}){
 const base=({survival:120,overtake:85,defense:85,'lap-challenge':90,'drift-challenge':90,drift:90,sprint:65})[mode]
   ?? (50+20*Math.min(20,Math.max(1,laps)));
 const podium=({1:60,2:35,3:20})[place]||0;
 const skill=(mode==='drift'||mode==='drift-challenge')?Math.min(60,Math.floor(Math.max(0,score)/100)):0;
 return Math.min(EVENT_LIMIT,Math.round((base+podium+skill)*({easy:1,normal:1.4,hard:1.8}[difficulty]||1.4)));
}
module.exports={reward,DAILY_LIMIT,EVENT_LIMIT};
