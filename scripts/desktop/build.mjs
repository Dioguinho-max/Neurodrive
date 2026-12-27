import {packager} from '@electron/packager';
import fs from 'node:fs';
import path from 'node:path';
const dir=path.resolve('desktop-stage');
fs.mkdirSync(dir);
for(const f of ['main.cjs','icon.png'])fs.copyFileSync('scripts/desktop/'+f,dir+'/'+f);
fs.writeFileSync(dir+'/package.json',JSON.stringify({name:'neurodrive',productName:'NeuroDrive',version:'2.0.0',main:'main.cjs'}));
fs.cpSync('dist',dir+'/output',{recursive:true});
fs.cpSync('node_modules/ws',dir+'/node_modules/ws',{recursive:true});
fs.mkdirSync(dir+'/server');
for(const f of fs.readdirSync('server')){
  if(f.endsWith('.cjs')&&!f.startsWith('cloud'))fs.copyFileSync('server/'+f,dir+'/server/'+f);
}
await packager({dir,out:'packages',name:'NeuroDrive',appBundleId:'app.neurodrive.game',electronVersion:'45.8.2',
  prune:false,asar:false,icon:process.platform==='darwin'?path.resolve('ND.icns'):undefined,osxSign:false});
