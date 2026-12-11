// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {createServer,request as httpRequest} from 'node:http';
import {request as httpsRequest} from 'node:https';
import {randomBytes} from 'node:crypto';

/* Testing runs get a placeholder for each inference key, never the key. A local proxy that only Warp Speed runs puts the
   real key back on requests to an approved host, so the key is not in the agent's environment, its commands or its log.
   A project whose tests need the key itself (NemoClaw's gateway calls NVIDIA from its own container, past any proxy) can
   allow real keys in its factory file; a run's output is then scrubbed of the key's value as it is read. */
export const SECRET_HOSTS=['integrate.api.nvidia.com','inference-api.nvidia.com'];
export const PROXY_ENV=['WARPSPEED_KEY_PROXY','WARPSPEED_NVIDIA_BUILD_URL','WARPSPEED_NVIDIA_INFERENCE_URL'];
const KEY_HEADERS=['authorization','x-api-key','api-key'];
const HOP=new Set(['connection','keep-alive','proxy-authorization','proxy-connection','te','trailer','upgrade','host']);

export const placeholder=()=>`nvapi-warpspeed-placeholder-${randomBytes(12).toString('hex')}`;
export const isPlaceholder=v=>/^nvapi-warpspeed-placeholder-[0-9a-f]{24}$/.test(String(v||''));

export function checkSecrets(s,bad){
 if(!s||typeof s!=='object'||Array.isArray(s)){bad('secrets','an object with real');return;}
 for(const k of Object.keys(s))if(k!=='real')bad(`secrets.${k}`,'unknown key');
 if(s.real!==undefined&&typeof s.real!=='boolean')bad('secrets.real','true or false');
}

// Replaces every real value that is long enough to be a key; shorter strings would scrub ordinary words.
export function scrubber(values){
 const keys=[...new Set(Object.values(values||{}).map(String).filter(v=>v.length>=12))].sort((a,b)=>b.length-a.length);
 if(!keys.length)return t=>t;
 return t=>{let s=String(t??'');for(const k of keys)s=s.split(k).join('[testing key]');return s;};
}

const target=host=>({request:httpsRequest,hostname:host,port:443});
export function createKeyProxy({hosts=SECRET_HOSTS,connect=target}={}){
 const leases=new Map();let server=null,url='';
 const swap=headers=>{
  let lease=null;const out={};
  for(const [k,v] of Object.entries(headers)){
   if(HOP.has(k))continue;
   let value=Array.isArray(v)?v.join(', '):String(v);
   if(KEY_HEADERS.includes(k))for(const [id,l] of leases)for(const [ph,real] of l.map)if(value.includes(ph)){value=value.split(ph).join(real);lease=lease||{id,l};}
   out[k]=value;
  }
  return {headers:out,lease};
 };
 const handle=(req,res)=>{
  const deny=(code,text)=>{res.writeHead(code,{'content-type':'text/plain'});res.end(`${text}\n`);};
  const m=/^\/([^/?#]+)(\/[^#]*)?$/.exec(req.url||'');
  if(!m||!hosts.includes(m[1].toLowerCase()))return deny(403,`Warp Speed adds testing keys only for ${hosts.join(' and ')}. Use ${url}/<host>/<path>.`);
  const host=m[1].toLowerCase(),{headers,lease}=swap(req.headers);
  if(!lease)return deny(403,'This request carries no Warp Speed placeholder key, so the proxy will not send it.');
  lease.l.uses[host]=(lease.l.uses[host]||0)+1;
  const t=connect(host),up=t.request({hostname:t.hostname,port:t.port,method:req.method,path:m[2]||'/',headers:{...headers,host}},r=>{
   const h={...r.headers};for(const k of Object.keys(h))if(HOP.has(k))delete h[k];
   res.writeHead(r.statusCode||502,h);r.pipe(res);
  });
  up.on('error',e=>{if(!res.headersSent)deny(502,`Warp Speed could not reach ${host}: ${e.code||e.message}`);else res.destroy();});
  req.pipe(up);
 };
 return {
  get url(){return url;},
  async start(){
   if(server)return url;
   server=createServer(handle);
   await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
   server.unref();url=`http://127.0.0.1:${server.address().port}`;return url;
  },
  // One run's placeholders: the environment to give the agent and how often each host was sent the key.
  lease(id,secrets){
   const map=new Map(),env={};
   for(const [k,v] of Object.entries(secrets||{})){const ph=placeholder();map.set(ph,v);env[k]=ph;}
   const l={map,uses:{}};leases.set(id,l);
   if(map.size)Object.assign(env,{WARPSPEED_KEY_PROXY:url,WARPSPEED_NVIDIA_BUILD_URL:`${url}/integrate.api.nvidia.com/v1`,WARPSPEED_NVIDIA_INFERENCE_URL:`${url}/inference-api.nvidia.com/v1`});
   return {env,uses:l.uses};
  },
  release(id){const l=leases.get(id);leases.delete(id);return l?.uses||{};},
  leased:()=>leases.size,
  async close(){if(server)await new Promise(r=>server.close(r));server=null;url='';leases.clear();}
 };
}

export const KEYS_NOTE=url=>`\nTesting keys: NVIDIA_INFERENCE_API_KEY and NVIDIA_API_KEY in your environment are Warp Speed placeholders, not keys. A request sent through ${url}/<host>/<path> with the placeholder in its Authorization header reaches the host with the real key; only integrate.api.nvidia.com and inference-api.nvidia.com are allowed. Use $WARPSPEED_NVIDIA_BUILD_URL or $WARPSPEED_NVIDIA_INFERENCE_URL as the OpenAI base URL for hosted inference. A tool that calls NVIDIA directly, such as NemoClaw's gateway in its container, gets a 401 with the placeholder: report that scenario as needing real keys, which the project allows with "secrets": {"real": true} in its factory file. Never print, save or commit these values.`;
export function keysUsed(uses){
 const parts=Object.entries(uses||{}).map(([h,n])=>`${n} ${n===1?'request':'requests'} to ${h}`);
 return parts.length?`The real testing key went out on ${parts.join(' and ')}, through Warp Speed's proxy.`:'No request used the testing key.';
}
