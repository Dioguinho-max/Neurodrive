const fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync('output/neurodrive-menu-music.js','utf8');
function wav(name,samples){
  const out=Buffer.alloc(44+2*samples.length);
  out.write('RIFF');out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8);out.writeUInt32LE(16,16);
  out.writeUInt16LE(1,20);out.writeUInt16LE(1,22);out.writeUInt32LE(22050,24);out.writeUInt32LE(44100,28);
  out.writeUInt16LE(2,32);out.writeUInt16LE(16,34);out.write('data',36);out.writeUInt32LE(out.length-44,40);
  for(let i=0;i<samples.length;i++)out.writeInt16LE(Math.round(32000*samples[i]),44+i*2);
  fs.writeFileSync(path.join(process.argv[2],name+'.wav'),out);
}
const context={createBuffer(_,n){const a=new Float32Array(n);return {getChannelData:()=>a}}};
wav('menu',new Function('context',src.slice(src.indexOf('  function compose()'),src.indexOf('  function stop()'))+'return compose()')(context).getChannelData(0));
wav('engine',Float32Array.from({length:22050*6},(_,i)=>{
 const p=Math.PI*2*i/22050,cycle=106.66666667*p+.26*Math.sin(3*p);
 return Math.min(1,i/270,(132300-i)/270)*Math.tanh(.74*Math.sin(cycle)+.42*Math.sin(2*cycle)+.22*Math.sin(3*cycle)+.18*Math.sin(4.5*cycle)+.052*(2*Math.random()-1));
}));