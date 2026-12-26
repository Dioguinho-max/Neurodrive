const assert = require('node:assert/strict');
const handler = require('../../api/[...path].js');
(async()=>{
  const originalFetch = global.fetch, originalOrigin = process.env.BACKEND_ORIGIN;
  try {
    process.env.BACKEND_ORIGIN='https://backend.example';
    let received;
    global.fetch=async (url,options)=>{received={url:String(url),options};return {status:200,headers:{getSetCookie:()=>[]},text:async()=>'{"rows":[]}'};};
    const res={setHeader(){},status(code){this.code=code;return this;},send(body){this.body=body;},json(){},end(){}};
    await handler({url:'/api/drift/board?track=arena',method:'GET',headers:{cookie:'nd_session=test'}},res);
    assert.equal(received.url,'https://backend.example/api/drift/board?track=arena');
    assert.equal(received.options.headers.Cookie,'nd_session=test');
    assert.equal(res.code,200);
    for(const endpoint of ['solo/start','solo/finish','solo/result','drift/start','drift/finish','drift/board','tutorial/complete','races/start','races/finish']){
      const route=require('../../api/'+endpoint+'.js');
      const req={url:'/api/'+endpoint,method:endpoint==='drift/board'?'GET':'POST',headers:{cookie:'nd_session=test'},body:{ticket:'demo'}};
      await route(req,res);
      assert.equal(received.url,'https://backend.example'+req.url);
      if(req.method==='POST')assert.equal(received.options.body,JSON.stringify(req.body));
    }
    res.json=data=>{res.data=data;};
    global.fetch=async()=>({status:404,text:async()=>'The page could not be found'});
    await handler({url:'/api/solo/start',method:'POST',headers:{}},res);
    assert.equal(res.code,502);assert(res.data.error);
    await handler({url:'/api/catalog',method:'GET',headers:{}},res);
    assert.equal(res.code,200);assert(res.data.skins.length);
    const host={NeuroGarage:{getPlayer:()=>({username:'tester'}),refresh:async()=>{}}};
    const source=require('node:fs').readFileSync(require.resolve('../neurodrive-solo-rewards.js'),'utf8');
    let stage='start',submitted=0;
    const mock=async url=>{
      if(url.endsWith('/finish'))submitted++;
      if(url.endsWith('/'+stage))return new Response('The page could not be found',{status:404});
      return Response.json(url.endsWith('/start')?{ticket:'test'}:{reward:100});
    };
    new Function('window','fetch',source)(host,mock);
    const missing=host.createNeuroSoloReward({},{});
    await assert.rejects(missing.finish(),e=>e.retryable===false && !e.message.includes('JSON'));
    assert.equal(submitted,0);
    stage='finish';
    const retry=host.createNeuroSoloReward({},{});
    await assert.rejects(retry.finish(),/Recompensa indisponível/);
    stage='ok';
    assert.equal((await retry.finish()).reward,100);
    assert.equal((await retry.finish()).reward,100);
    assert.equal(submitted,2);
    console.log('OK: Vercel proxy preserves circuit filters and session cookie.');
  } finally {global.fetch=originalFetch;if(originalOrigin===undefined)delete process.env.BACKEND_ORIGIN;else process.env.BACKEND_ORIGIN=originalOrigin;}
})().catch(error=>{console.error(error);process.exitCode=1;});
