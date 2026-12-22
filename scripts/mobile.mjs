// SPDX-License-Identifier: Apache-2.0
import {createServer} from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const assets=new Map([
 ['/', ['index.html','text/html']], ['/app.js',['app.js','text/javascript']],
 ['/style.css',['style.css','text/css']], ['/sw.js',['sw.js','text/javascript']],
 ['/alerts.js',['alerts.js','text/javascript']], ['/icon.svg',['../public/favicon.svg','image/svg+xml']],
 ['/manifest.webmanifest',['manifest.webmanifest','application/manifest+json']]
].map(([path,[file,type]])=>[path,{type,body:readFileSync(new URL('../mobile/'+file,import.meta.url))}]));
const actions=new Map([
 ['/pause',{monitorOnly:true}],
 ['/repairs',{monitorOnly:false,repairs:true,shepherd:true,contributions:false,rsi:false}]
]);

function port(value){
 const n=Number(value);
 if(!Number.isInteger(n)||n<1||n>65535)throw Error('Invalid port.');
 return n;
}

// No request URLs, headers or bodies from the phone are forwarded to Milo.
export function mobileGateway({origin,miloPort=4317}){
 if(!origin||!origin.startsWith('https://')||new URL(origin).origin!==origin)
  throw Error('Set MILO_MOBILE_ORIGIN to the dedicated private HTTPS origin, e.g. https://your-mac.example.ts.net');
 const host=new URL(origin).host,base='http://127.0.0.1:'+port(miloPort);
 const code=randomBytes(18).toString('base64url');
 let session='',expires=0;
 const server=createServer(async(req,res)=>{
  req.resume();
  const send=(status,body={},type='application/json')=>{
   res.writeHead(status,{
    'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer',
    'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
    'Content-Security-Policy':"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
   });
   res.end(Buffer.isBuffer(body)?body:JSON.stringify(body));
  };
  if(req.headers.host!==host||req.headers.origin&&req.headers.origin!==origin)return send(403);
  const path=req.url,post=req.method==='POST';
  if(!post&&req.method!=='GET')return send(405);
  if(!post&&assets.has(path)){
   const {body,type}=assets.get(path);
   return send(200,body,type);
  }
  if(post&&(req.headers.origin!==origin||req.headers['x-milo-action']!=='1'))return send(403);
  const cookie='__Host-milo=';
  const setSession=value=>{
   session=value;
   expires=Date.now()+12*3600_000;
   res.setHeader('Set-Cookie',cookie+value+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age='+(value?43200:0));
  };
  if(post&&path==='/pair'){
   const input=Buffer.from(req.headers['x-milo-code']||'');
   if(input.length!==code.length||!timingSafeEqual(input,Buffer.from(code)))return send(401);
   setSession(randomBytes(32).toString('base64url'));
   return send(200);
  }
  if(!session||Date.now()>=expires||!req.headers.cookie?.split(/;\s*/).includes(cookie+session))return send(401);
  if(post&&path==='/disconnect'){
   setSession('');
   return send(200);
  }
  if(post?!actions.has(path):path!=='/status')return send(404);
  try{
   const response=await fetch(base+(post?'/api/settings':'/api/mobile/status'),{
    redirect:'error',signal:AbortSignal.timeout(10000),
    ...(post?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({automation:actions.get(path)})}:{})
   });
   // Settings responses contain sensitive paths and account details.
   if(post||!response.ok){
    await response.body?.cancel();
    return send(response.ok?200:502);
   }
   const snapshot=await response.json();
   return send(200,snapshot);
  }catch{return send(502);}
 });
 return {server,code};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {MILO_MOBILE_ORIGIN:origin,PORT=4317,MILO_MOBILE_PORT=4318}=process.env;
 const {server,code}=mobileGateway({origin,miloPort:PORT});
 server.listen(port(MILO_MOBILE_PORT),'127.0.0.1',()=>{
  console.log('Milo mobile listening on 127.0.0.1:'+MILO_MOBILE_PORT+' behind '+origin);
  console.log('Private pairing code (keep secret until shutdown)\n'+code);
 });
}
