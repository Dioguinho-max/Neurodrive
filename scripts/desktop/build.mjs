import {packager} from '@electron/packager';
import fs from 'node:fs';
import path from 'node:path';
const dir=path.resolve('desktop-stage');
fs.mkdirSync(dir);
fs.copyFileSync('LICENSE',dir+'/LICENSE');
for(const f of ['main.cjs','icon.png','modes.html'])fs.copyFileSync('scripts/desktop/'+f,dir+'/'+f);
fs.writeFileSync(dir+'/package.json',JSON.stringify({name:'neurodrive',productName:'NeuroDrive',version:'2.0.1',main:'main.cjs',license:'SEE LICENSE IN LICENSE'}));
fs.cpSync('dist',dir+'/output',{recursive:true});
fs.cpSync('node_modules/ws',dir+'/node_modules/ws',{recursive:true});
fs.mkdirSync(dir+'/server');
for(const f of fs.readdirSync('server')){
  if(f.endsWith('.cjs')&&!f.startsWith('cloud'))fs.copyFileSync('server/'+f,dir+'/server/'+f);
}
await packager({dir,out:'packages',name:'NeuroDrive',appBundleId:'app.neurodrive.game',electronVersion:'45.8.2',
  prune:false,asar:false});
