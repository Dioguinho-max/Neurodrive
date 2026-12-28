'use strict';
const {app,BrowserWindow,Menu,dialog,shell}=require('electron');
const path=require('node:path');
const modes=require('node:url').pathToFileURL(path.join(__dirname,'modes.html')).href;
const site='https://neurodrive-chi.vercel.app';
const smoke=process.argv.includes('--smoke');
let win,server,origin=site,exiting=false;
if(!app.requestSingleInstanceLock())app.quit();
app.on('second-instance',()=>win?.focus());
app.on('window-all-closed',()=>app.quit());
app.on('before-quit',()=>server?.close());

async function openGame(offline){
  if(offline&&!server){
    server=require('./server/server.cjs').createApp({
      database:smoke?':memory:':path.join(app.getPath('userData'),'neurodrive.sqlite')
    });
    await new Promise((resolve,reject)=>server.once('error',reject).listen(47962,'127.0.0.1',resolve));
  }
  origin=offline?'http://127.0.0.1:47962':site;
  try{await win.loadURL(origin+'/corrida.html')}
  catch(err){
    if(offline||smoke)throw err;
    const {response}=await dialog.showMessageBox(win,{message:'Não foi possível abrir o site.',buttons:['Jogar offline','Sair']});
    if(response===0)await openGame(true);else app.quit();
  }
}
function fail(err){console.error(err);if(!smoke)dialog.showErrorBox('NeuroDrive',err.message);app.exit(1)}
app.whenReady().then(async()=>{
  Menu.setApplicationMenu(null);
  win=new BrowserWindow({title:'NeuroDrive',icon:path.join(__dirname,'icon.png'),backgroundColor:'#09141f',
    fullscreen:!smoke,show:!smoke,webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true}});
  const wc=win.webContents;
  wc.session.setPermissionRequestHandler((_wc,p,cb)=>cb(p==='fullscreen'));
  wc.on('before-input-event',(event,key)=>{
    if(key.type==='keyDown'&&!key.isAutoRepeat&&key.key==='F11'){
      event.preventDefault();win.setFullScreen(!win.isFullScreen());
    }
  });
  wc.setWindowOpenHandler(({url})=>{
    const u=new URL(url);
    if(origin && u.origin===origin)win.loadURL(url).catch(fail);
    else if(u.origin==='https://github.com'&&u.pathname.startsWith('/Dioguinho-max/neurodrive/'))shell.openExternal(url);
    return {action:'deny'};
  });
  function guard(e,url){
    const u=new URL(url);
    if(origin===null){
      e.preventDefault();
      if(url==='https://mode.invalid/online'||url==='https://mode.invalid/offline'){
        origin=site;
        openGame(u.pathname==='/offline').catch(fail);
      }
      return;
    }
    if(u.origin!==origin){e.preventDefault();return}
    if(origin!==site&&u.pathname==='/online.html'){
      e.preventDefault();
      if(dialog.showMessageBoxSync(win,{message:'Entrar no site oficial? O progresso offline fica neste computador.',buttons:['Cancelar','Conectar']})===1)
        openGame(false).catch(fail);
    }
  }
  wc.on('will-navigate',guard);wc.on('will-redirect',guard);
  wc.on('did-finish-load',()=>{
    if(!origin||new URL(wc.getURL()).origin!==origin)return;
    wc.executeJavaScript(`(()=>{
      for(const host of document.querySelectorAll('.dash-profile,.pause-actions,.online-home-link')){
        const b=document.createElement('button');
        b.className='btn nd-exit';b.type='button';b.style.color='#ffaca8';
        const label=()=>b.textContent=window.NeuroI18n?.language==='en-US'?'Exit':'Sair';
        label();window.addEventListener('neurodrive:language',label);
        b.onclick=()=>window.close();
        if(host.matches('a'))host.after(b);else host.append(b);
      }
    })()`).catch(console.error);
  });
  win.on('close',e=>{
    if(exiting||smoke)return;
    if(dialog.showMessageBoxSync(win,{message:'Sair do NeuroDrive?',detail:'Uma corrida em andamento será perdida.',buttons:['Continuar','Sair'],cancelId:0})!==1)e.preventDefault();
    else exiting=true;
  });
  if(process.argv.includes('--offline'))await openGame(true);
  else {
    origin=null;
    await win.loadURL(modes);
    if(smoke)await wc.executeJavaScript("document.links[1].click()");
  }
  if(smoke){
    for(let i=0;i<40;i++){
      if(await wc.executeJavaScript("!!(window.THREE && document.querySelector('#race-menu .nd-exit') && document.querySelector('#home-car-canvas'))")){
        console.log('OK: offline, menu, Three.js, saída');app.exit(0);return;
      }
      await new Promise(resolve=>setTimeout(resolve,500));
    }
    throw Error('Menu indisponível');
  }
}).catch(fail);
