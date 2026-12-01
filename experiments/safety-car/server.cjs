const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),port=Number(process.env.PORT||3010);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=http.createServer((req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(pathname==='/'){res.writeHead(302,{Location:'/experiments/safety-car/index.html'});res.end();return;}
  const relative=pathname==='/'?'experiments/safety-car/index.html':pathname.replace(/^\/+/,''),file=path.resolve(root,relative);
  const allowed=[path.join(root,'output')+path.sep,__dirname+path.sep].some(base=>file.startsWith(base));
  if(!allowed||!['GET','HEAD'].includes(req.method)){res.writeHead(404);res.end();return;}
  const data=fs.readFileSync(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:data);
 }catch{res.writeHead(404);res.end('Arquivo indisponivel');}
});
server.listen(port,'127.0.0.1',()=>console.log(`Safety Car experimental: http://127.0.0.1:${port}\nSomente local; jogo principal intacto. Ctrl+C para encerrar.`));
