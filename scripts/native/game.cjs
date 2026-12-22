'use strict';
// Native Windows edition. Node runs only the simulation and raylib bindings.
const path=require('node:path'), fs=require('node:fs'), k=require('koffi');
process.chdir(__dirname);
const core={};
for(const file of ['neurodrive-rally','neuro-pista-track','neurodrive-race-engine']){
  new Function('window',fs.readFileSync('engine/'+file+'.js','utf8'))(core);
}
const lib=k.load(path.resolve('raylib.dll'));
k.struct('Point',{x:'float',y:'float'});
k.struct('Texture',{id:'uint',w:'int',h:'int',mips:'int',format:'int'});
k.struct('Font',{size:'int',count:'int',pad:'int',texture:'Texture',recs:'void *',glyphs:'void *'});
const V=k.struct('Vec3',{x:'float',y:'float',z:'float'});
k.struct('Cam',{position:V,target:V,up:V,fovy:'float',projection:'int'});
k.struct('Color',{r:'uint8',g:'uint8',b:'uint8',a:'uint8'});
k.struct('Stream',{buffer:'void *',processor:'void *',rate:'uint',size:'uint',channels:'uint'});
k.struct('Sound',{stream:'Stream',frames:'uint'});
const r={};
for(const decl of [
 'void SetConfigFlags(uint)','void InitWindow(int,int,str)','void CloseWindow()','bool WindowShouldClose()',
 'void SetExitKey(int)','int GetScreenWidth()','int GetScreenHeight()','void ToggleBorderlessWindowed()',
 'void SetWindowMinSize(int,int)','bool IsWindowFocused()','void SetTargetFPS(int)','float GetFrameTime()','int GetFPS()',
 'bool IsKeyDown(int)','bool IsKeyPressed(int)','int GetMouseX()','int GetMouseY()','bool IsMouseButtonPressed(int)',
 'void BeginDrawing()','void EndDrawing()','void ClearBackground(Color)','void BeginMode3D(Cam)','void EndMode3D()',
 'Font LoadFontEx(str,int,void *,int)','void DrawTextEx(Font,str,Point,float,float,Color)','Point MeasureTextEx(Font,str,float,float)','void SetTextureFilter(Texture,int)','int MeasureText(str,int)','void DrawRectangle(int,int,int,int,Color)',
 'void DrawLine(int,int,int,int,Color)','void DrawCircle(int,int,float,Color)','void DrawCube(Vec3,float,float,float,Color)',
 'void DrawCylinderEx(Vec3,Vec3,float,float,int,Color)','void DrawTriangle3D(Vec3,Vec3,Vec3,Color)',
 'void rlPushMatrix()','void rlPopMatrix()','void rlTranslatef(float,float,float)','void rlRotatef(float,float,float,float)',
 'void rlDrawRenderBatchActive()','void rlDisableBackfaceCulling()','void rlEnableBackfaceCulling()','void TakeScreenshot(str)',
 'void InitAudioDevice()','bool IsAudioDeviceReady()','Sound LoadSound(str)','void PlaySound(Sound)',
 'void StopSound(Sound)','void SetSoundVolume(Sound,float)','void SetSoundPitch(Sound,float)','bool IsSoundPlaying(Sound)',
 'void CloseAudioDevice()','void SetTraceLogLevel(int)'
])r[decl.split(' ')[1].split('(')[0]]=lib.func(decl);
const vec=(x,y,z)=>({x,y,z}), color=(n,a=255)=>({r:n>>16,g:n>>8&255,b:n&255,a});
const mint=color(0x95f4c9),white=color(0xf3f7ff),ink=color(0x091520),black=color(0x0b1017),grey=color(0x94b4c5),red=color(0xff604e),gold=color(0xffcc71);
const paints=[mint,red,gold,color(0x54b4ff),color(0xb998ff),white],metal=color(0x8796aa);
const circuits=['serra','veloz','costa','boreal','urbano','canion','tecnico','arena','rally'];
const names=['Serra Verde','Autódromo Veloz','Costa Aurora','Pico Boreal','Distrito Neon','Cânion Rubro','Vale Técnico','Arena Drift','Trilha da Mata Alta'];
const modes=['race','drift','rally','survival','overtake','defense','drag'];
const modeNames=['Corrida','Drift','Rali','Sobrevivência','Ultrapassagem','Defesa','Arrancada 402 m'];
const test=process.argv.includes('--smoke'), save=path.join(process.env.LOCALAPPDATA,'NeuroDriveNative');
fs.mkdirSync(save,{recursive:true});
let best={};try{best=JSON.parse(fs.readFileSync(path.join(save,'records.json'),'utf8'))}catch{}
let W,H,scale,menu=0,choice=[0,0,1,0,0,0],state='menu',track,race,road,theme,car,lag=0,cam,fps=false,mute=false,time=0,record=false;
const mode=()=>modes[choice[0]],pressed=r.IsKeyPressed,down=r.IsKeyDown;
const options=[modeNames,names,['Fácil','Normal','Difícil'],['1 volta','3 voltas','5 voltas'],['Seco','Chuva','Variável'],['Menta','Coral','Ouro','Azul','Violeta','Neve']];
function change(delta){
 if(menu===1&&['rally','drag'].includes(mode())||menu===3&&mode()!=='race'||menu===4&&['drift','survival','drag'].includes(mode()))return;
 const len=menu===1?(mode()==='drift'?8:7):options[menu].length;
 choice[menu]=(choice[menu]+delta+len)%len;
 if(menu===0){
   choice[1]=mode()==='rally'?8:mode()==='drift'?7:mode()==='drag'?4:0;
   if(['drift','survival','drag'].includes(mode()))choice[4]=0;
 }
 if(menu<=1)loadTrack();
}
function loadTrack(){
 track=core.createNeuroTrack(circuits[choice[1]]);
 theme=track.theme;
 const count=Math.ceil(track.length/12);
 road=Array.from({length:count},(_,i)=>{
   const s=i*track.length/count,p=track.pointAt(s),w=track.widthAt(s);
   const at=(l,h=0)=>{const x=p.x-Math.sin(p.angle)*l,z=p.y+Math.cos(p.angle)*l;return vec(x,track.heightAt(x,z)+h,z)};
   const edge=side=>[at(w*side),at((w+4)*side),at((w+37)*side),at((w+37)*side,4),at((w+60+16*Math.sin(i))*side),at((w+140)*side,-14),at((w+250)*side,-96)];
   return {x:p.x,z:p.y,a:edge(-1),b:edge(1),l:at(-.65,.13),r:at(.65,.13)};
 });
}
function start(){
 race=core.createNeuroRace(track,['easy','normal','hard'][choice[2]],{mode:mode(),laps:[1,3,5][choice[3]],weather:['dry','rain','changing'][choice[4]],tyreWear:'normal'});
 car=race.cars[0];cam=car.angle;lag=0;state='run';record=false;
}
const key=()=>[mode(),track.id,...choice.slice(2,5)].join('/');
function finish(){
 state='result';
 if(!['race','rally','drift','drag'].includes(mode())||car.engineFailure)return;
 const val=race.drift?Math.floor(race.driftScore.total):car.finishTime;
 if(val>0&&(!best[key()]||(race.drift?val>best[key()]:val<best[key()]))){
   best[key()]=val;record=true;
   if(!test)fs.writeFileSync(path.join(save,'records.json'),JSON.stringify(best));
 }
}
function simulate(dt){
 if(pressed(82))race.recoverPlayer();
 if(pressed(66))race.requestPit(1,car.wetness>.4?'wet':'dry');
 const cmd={left:down(65)||down(263),right:down(68)||down(262),accelerate:test||down(87)||down(265),brake:down(83)||down(264),handbrake:down(32)};
 lag+=dt;
 while(lag>=1/60){race.step(cmd);lag-=1/60;}
 cam+=Math.atan2(Math.sin(car.angle-cam),Math.cos(car.angle-cam))*(1-Math.exp(-dt*11));
 if(race.phase==='finished')finish();
}
function quad(a,b,c,d,col){r.DrawTriangle3D(a,b,c,col);r.DrawTriangle3D(a,c,d,col)}
const box=(x,y,z,w,h,d,c)=>r.DrawCube(vec(x,y,z),w,h,d,c);
const asphalt=color(0x47525e),dirt=color(0xaf7146),curb=color(0xdf524d);
const ground=()=>color(({alpine:0xd9e6eb,desert:0xd69459,urban:0x536778,coast:0xe3c88b,rally:0x718845})[theme]||0x81a85c);
function scenery(p,i){
 const {x,y,z}=p,h=18+(i*71)%34;
 if(theme==='urban'){
  box(x,y+1.5*h,z,35,h*3,34,color(0x3a5468));
  for(let j=1;j<6;j++)box(x,y+.48*h*j,z,36,3,35,j%2?grey:mint);
 }else if(theme==='desert'||theme==='alpine'){
  r.DrawCylinderEx(p,vec(x,y+h*1.7,z),25,theme==='alpine'?0:15,6,theme==='alpine'?white:color(0xb55e3f));
 }else{
  box(x,y+6,z,3,14,3,color(0x634632));
  r.DrawCylinderEx(vec(x,y+8,z),vec(x,y+h,z),12,1,8,i%3?color(0x205e48):color(0x408458));
 }
}
function course(focus){
 const c=ground(),rally=theme==='rally',surface=rally?dirt:car.rainIntensity>.4?color(0x354553):asphalt;
 box(focus.x,-65,focus.z,3800,3,3800,c);
 r.rlDisableBackfaceCulling();
 for(let i=0;i<road.length;i++){
  const a=road[i],b=road[(i+1)%road.length];
  if((a.x-focus.x)**2+(a.z-focus.z)**2>850**2)continue;
  quad(a.a[0],b.a[0],b.b[0],a.b[0],surface);
  if(!rally&&i%4<2)quad(a.l,b.l,b.r,a.r,white);
  for(const side of ['a','b']){
   const x=a[side],y=b[side];
   quad(x[0],x[1],y[1],y[0],rally?dirt:i%4<2?curb:white);
   quad(x[1],x[2],y[2],y[1],c);
   quad(x[2],x[5],y[5],y[2],c);quad(x[5],x[6],y[6],y[5],c);
   if(!rally&&!(side==='b'&&i<71))quad(x[2],x[3],y[3],y[2],i%9?metal:mint);
   if(i%5===(side==='a'?2:0)&&!(side==='b'&&i<71))scenery(x[4],i);
  }
 }
 r.rlDrawRenderBatchActive();r.rlEnableBackfaceCulling();
 const start=race.drag?{x:798,y:-650,angle:0}:track.pointAt(0),y=track.heightAt(start.x,start.y);
 r.rlPushMatrix();r.rlTranslatef(start.x,y,start.y);r.rlRotatef(-start.angle*57.2958,0,1,0);
 for(let n=-12;n<12;n++)for(let j=0;j<2;j++)box(j*4,.23,n*4,4,.24,4,(n+j)%2?white:black);
 for(const z of [-58,58])box(0,14,z,3,28,3,black);
 box(0,28,0,4,7,122,ink);
 for(let i=-4;i<=4;i++)box(-2.2,28,i*11,1,3,8,i%2?mint:white);
 r.rlPopMatrix();
 if(race.drag||race.drift||race.rally)return;
 for(let i=0;i<6;i++){
  const g=track.pit.garage(i),p=track.pointAt(g.distance,g.lane);
  r.rlPushMatrix();r.rlTranslatef(p.x,track.heightAt(p.x,p.y),p.y);r.rlRotatef(-p.angle*57.2958,0,1,0);
  box(0,0,-18,26,.3,80,asphalt);box(0,7,16,26,14,2,ink);box(0,15,0,26,2,34,metal);box(0,14,-17,25,2,1,paints[i]);r.rlPopMatrix();
 }
}

function model(p,tint,show=false){
 const y=show?0:track.heightAt(p.x,p.y)+(p.rally?.air||0),a=p.angle;
 r.rlPushMatrix();r.rlTranslatef(p.x,y,p.y);r.rlRotatef(-a*57.2958,0,1,0);
 if(!show){
   const dx=Math.cos(a)*6,dz=Math.sin(a)*6;
   r.rlRotatef(57.2958*Math.atan2(track.heightAt(p.x+dx,p.y+dz)-track.heightAt(p.x-dx,p.y-dz),12),0,0,1);
 }
 box(0,.2,0,16,.2,8,black);
 for(const x of [-5,5])for(const z of [-4,4]){
   const s=Math.sign(z);
   r.DrawCylinderEx(vec(x,1.95,z-s),vec(x,1.95,z+s),1.95,1.95,16,black);
   r.DrawCylinderEx(vec(x,1.95,z+s),vec(x,1.95,z+1.12*s),1.36,1.36,12,metal);
   for(let i=0;i<5;i++){
     const angle=i*1.257-(p.progress||0)/2;
     r.DrawCylinderEx(vec(x,1.95,z+s*1.17),vec(x+1.25*Math.cos(angle),1.95+1.25*Math.sin(angle),z+s*1.17),.14,.12,5,black);
   }
 }
 r.rlRotatef((p.bodyRoll||0)*15,1,0,0);
 box(0,3,0,16,3.2,8.2,tint);box(0,1.35,0,16.2,.8,8.4,ink);
 box(-1,5.7,0,8,2.6,7.6,color(0x142536));box(-1,7.12,0,8,.4,7.7,tint);
 box(5.6,4.66,0,5,.12,1.55,ink);box(-1,7.35,0,7.95,.12,1.55,ink);
 for(const s of [-1,1]){
  box(-7,5.4,3*s,.4,2,.5,black);box(-8.06,3.46,2.7*s,.26,1.03,2.2,p.brake?red:color(0xcd4042));
  box(8.06,3.5,2.7*s,.28,1,2.4,white);box(2.4,5.4,4.5*s,1,.65,1.2,tint);
  box(0,3,4.14*s,3,.8,.1,ink);
 }
 box(-7,6.35,0,2,.5,10,ink);box(-8.23,2.38,0,.25,.9,2.8,white);box(8.17,2.45,0,.3,1.6,4,ink);
 r.rlPopMatrix();
}
function camera(position,target,fovy){
 r.BeginMode3D({position,target,up:vec(0,1,0),fovy,projection:0});
}
function rect(x,y,w,h,c){r.DrawRectangle(Math.round(x*scale),Math.round(y*scale),Math.ceil(w*scale),Math.ceil(h*scale),c)}
function text(s,x,y,size,c=white,center=false){
 const f=Math.round(size*scale);s=String(s);
 const spacing=f*.018;
 r.DrawTextEx(font,s,{x:Math.round(x*scale-(center?r.MeasureTextEx(font,s,f,spacing).x/2:0)),y:Math.round(y*scale)},f,spacing,c);
}
function clock(v){return Math.floor(v/60)+':'+(v%60).toFixed(2).padStart(5,'0')}
const panel=color(0x081724,230);
function home(){
 r.ClearBackground(ink);
 camera(vec(25,11,24),vec(-4.6,4,4.6),34);
 box(0,-1,0,150,1.8,150,color(0x193041));
 for(let j=-6;j<=6;j++){box(j*10,0,0,.08,.08,120,metal);box(0,0,j*10,120,.08,.08,metal)}
 box(-24,14,0,1,32,120,ink);box(0,14,-26,130,32,1,ink);
 for(let j=0;j<3;j++){box(-23,3+j*7,0,.4,.22,100,mint);box(0,3+j*7,-25,110,.22,.4,mint)}
 model({x:0,y:0,angle:-.5+time*.17},paints[choice[5]],true);r.EndMode3D();
 rect(0,0,466,H,panel);rect(0,0,6,H,mint);
 text('NEURO',38,40,53);text('DRIVE',200,40,53,mint);
 text('WINDOWS    /    EDIÇÃO NATIVA',40,108,18,grey);
 const x=r.GetMouseX()/scale,y=r.GetMouseY()/scale;
 for(let i=0;i<7;i++){
   const top=169+i*64,over=x>=36&&x<430&&y>top&&y<top+51;
   if(over&&r.IsMouseButtonPressed(0)){menu=i;if(i===6)start();else change(x<225?-1:1)}
   rect(36,top,394,51,i===6?mint:color(over||menu===i?0x264759:0x142936));
   if(i===menu)rect(29,top,4,51,i===6?white:mint);
   if(i===6)text('LARGAR   >',232,top+15,22,ink,true);
   else{
    text(['MODO','PISTA','NÍVEL','VOLTAS','CLIMA','PINTURA'][i],50,top+18,16,grey);
    text(i===3&&mode()!=='race'?'Prova fixa':options[i][choice[i]],282,top+15,20,white,true);
    text('<',147,top+15,19,mint);text('>',406,top+15,19,mint);
   }
 }
 text('SETAS   Escolher     ENTER   Largar',39,639,18,grey);
 text('F11   Tela cheia     M   Som     ESC   Sair',39,671,16,grey);
 rect(W-394,H-104,368,78,panel);
 text(names[choice[1]],W-374,H-91,23,mint);
 text(best[key()]?'Recorde  '+(mode()==='drift'?best[key()]+' pts':clock(best[key()])):mode()==='drag'?'402 metros':(track.length/4000).toFixed(2)+' km',W-374,H-57,18);
}
function map(){
 if(race.drag)return;
 const b=track.bounds, ratio=scale*152/Math.max(b.maxX-b.minX,b.maxY-b.minY);
 const X=x=>(W-114)*scale+(x-(b.minX+b.maxX)/2)*ratio;
 const Y=y=>114*scale+(y-(b.minY+b.maxY)/2)*ratio;
 rect(W-204,24,180,180,panel);
 const step=Math.max(1,Math.floor(road.length/190));
 for(let i=0;i<road.length;i+=step){
  const a=road[i],p=road[i+step]||road[0];
  r.DrawLine(X(a.x),Y(a.z),X(p.x),Y(p.z),white);
  r.DrawLine(X(a.x)+1,Y(a.z),X(p.x)+1,Y(p.z),grey);
 }
 for(const p of race.cars)if(p!==car&&!p.eliminated)r.DrawCircle(X(p.x),Y(p.y),3*scale,gold);
 r.DrawCircle(X(car.x),Y(car.y),7*scale,ink);
 r.DrawCircle(X(car.x),Y(car.y),5*scale,mint);
}
function drive(){
 const h=track.heightAt(car.x,car.y),dx=Math.cos(cam),dz=Math.sin(cam),wet=car.rainIntensity;
 r.ClearBackground(wet>.35?color(0x849cae):color(0xadddf4));
 const back=down(67)?1:-1;
 camera(vec(car.x+dx*47*back,h+18+(car.rally?.air||0)*.55,car.y+dz*47*back),
 vec(car.x-dx*22*back,h+4,car.y-dz*22*back),53);
 course({x:car.x,z:car.y});
 if(race.safetyCar.controlled)model(race.safetyCar.car,gold);
 for(const p of race.cars)if(!p.eliminated||p.player)model(p,paints[(p.id-1+choice[5])%6]);
 r.EndMode3D();
 for(let i=0;i<240*wet;i++){
  let x=(i*171.51+time*57)%W,y=(i*53+time*870)%H;
  r.DrawLine(x*scale,y*scale,(x+2)*scale,(y+14)*scale,color(0xdbefff,120));
 }
 map();
 const pos=race.standings().indexOf(car)+1,score=race.driftScore;
 rect(22,22,281,92,panel);rect(22,22,4,92,mint);
 text(modeNames[choice[0]].toUpperCase(),39,37,20,mint);
 text(race.drift?Math.floor(score.total)+' pts  x'+score.multiplier.toFixed(1):race.rally?clock(race.elapsed):'P'+pos+' / '+race.cars.length+'     '+clock(race.elapsed),39,72,22);
 rect(W-267,H-156,242,131,panel);
 text(Math.abs(Math.round(car.speed*54)),W-251,H-142,52);
 text('KM/H',W-139,H-116,16,grey);text(car.speed<0?'R':car.gear,W-76,H-141,41,mint);
 rect(W-250,H-83,206,6,grey);rect(W-250,H-83,Math.max(0,Math.min(206,206*car.rpm/8000)),6,car.rpm>7100?red:mint);
 text(Math.round(car.rpm)+' RPM',W-250,H-63,16);text(race.drift?'+'+Math.round(score.combo):'V '+Math.min(car.completedLaps+1,race.laps)+'/'+race.laps,W-110,H-63,16,mint);
 if(car.fuelLevel!=null)rect(W-267,H-195,242,39,panel);
 if(car.fuelLevel!=null)text('Gasolina '+Math.ceil(car.fuelLevel*100)+'%    Pneu '+Math.round(car.tyreLife*100)+'%',W-253,H-185,17);
 if(race.safetyCar.controlled)text('SAFETY CAR',W/2,92,23,gold,true);
 if(car.pitRequested||car.pitState)text('BOXES',W/2,50,24,gold,true);
 text('WASD   Pilotar    ESPAÇO   Freio de mão    R   Voltar à pista    B   Boxes    ESC   Pausa',25,H-41,16);
 if(race.drag&&race.phase==='racing')text(core.neuroDragLabel(car,race.elapsed),W/2,120,20,white,true);
 if(race.countdown>0&&race.phase==='countdown')text(race.countdown,W/2,190,89,gold,true);
 if(state==='pause'||state==='result'){
  rect(0,0,W,H,color(0x03121c,181));rect(W/2-300,205,600,295,ink);rect(W/2-300,205,600,5,mint);
  text(state==='pause'?'PAUSA':race.drift?Math.floor(score.total)+' PONTOS':race.overtake||race.defense?(race.timedChallenge.success?'DESAFIO CONCLUÍDO':'TENTE DE NOVO'):'P'+pos+'    '+clock(car.finishTime??race.elapsed),W/2,255,42,mint,true);
  text(state==='pause'?'ESC   Continuar':record?'Novo recorde pessoal':'Prova encerrada',W/2,337,23,white,true);
  text('ENTER   Reiniciar      TAB   Menu',W/2,424,20,grey,true);
 }
}

r.SetTraceLogLevel(4);r.SetConfigFlags(4|32|(test?128:0));
r.InitWindow(1280,720,'NeuroDrive  |  Windows Nativo');
r.SetExitKey(0);r.SetWindowMinSize(960,540);r.SetTargetFPS(test?0:60);
const font=r.LoadFontEx(path.join(process.env.WINDIR,'Fonts','segoeuib.ttf'),64,null,224);r.SetTextureFilter(font.texture,1);
const sounds=[];
if(!test||fs.existsSync('menu.wav')){
 r.InitAudioDevice();
 if(r.IsAudioDeviceReady())for(const name of ['menu','engine']){
   const sound=r.LoadSound(name+'.wav');sounds.push(sound);r.SetSoundVolume(sound,test?0:name==='menu'?.55:.34);
 }
}
loadTrack();
let frame=0,current=-1;
while(!r.WindowShouldClose()){
 const dt=test?1/60:Math.min(.1,r.GetFrameTime());time+=dt;
 scale=Math.min(r.GetScreenWidth()/1280,r.GetScreenHeight()/720);W=r.GetScreenWidth()/scale;H=r.GetScreenHeight()/scale;
 if(pressed(300))r.ToggleBorderlessWindowed();
 if(pressed(77))mute=!mute;
 if(pressed(70))fps=!fps;
 if(test&&frame>=2){
   const n=frame-2;
   choice[4]=n>=9?1:0;
   choice[1]=n%9;choice[0]=n<9?(n===8?2:n===7?1:0):(n-9)%7;
   if(n>=9)choice[1]=[0,7,8,1,2,3,4][choice[0]];
   loadTrack();start();
   for(let i=0;i<265;i++)race.step({accelerate:i>=180});
   if(!(car.speed>0))throw Error('Sem movimento: '+mode());
 }
 if(state==='menu'){
  if(pressed(256))break;
  if(pressed(264))menu=(menu+1)%7;if(pressed(265))menu=(menu+6)%7;
  if(menu<6&&(pressed(262)||pressed(263)))change(pressed(262)?1:-1);
  if(pressed(257))start();
 }else if(state==='run'){
  if(!test&&(pressed(256)||!r.IsWindowFocused()))state='pause';
  else simulate(dt);
 }else if(pressed(258))state='menu';
 else if(pressed(257))start();
 else if(pressed(256))state=state==='pause'?'run':'menu';
 const sound=mute||(!test&&!r.IsWindowFocused())?-1:state==='menu'?0:state==='run'?1:-1;
 if(sounds.length){
  if(current!==sound&&current>=0)r.StopSound(sounds[current]);
  current=sound;
  if(sound===1)r.SetSoundPitch(sounds[1],Math.max(.4,car.rpm/3200));
  if(sound>=0&&!r.IsSoundPlaying(sounds[sound]))r.PlaySound(sounds[sound]);
 }
 r.BeginDrawing();
 if(state==='menu')home();else drive();
 if(fps)text(r.GetFPS()+' FPS',W-95,4,18,mint);
 r.EndDrawing();
 if(test){r.TakeScreenshot('shot'+frame+'.png');if(++frame===18)break;}
}
if(sounds.length)r.CloseAudioDevice();
r.CloseWindow();
