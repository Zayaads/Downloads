import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import admin from './api/admin.js';
import pay from './api/pay.js';

const root=dirname(fileURLToPath(import.meta.url));

async function loadLocalEnv(){
 const contents=await readFile(join(root,'.env.local'),'utf8');
 for(const line of contents.split(/\r?\n/)){
  const trimmed=line.trim();
  if(!trimmed||trimmed.startsWith('#'))continue;
  const separator=trimmed.indexOf('=');
  if(separator<1)continue;
  const key=trimmed.slice(0,separator).trim();
  let value=trimmed.slice(separator+1).trim();
  if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'")))value=value.slice(1,-1);
  process.env[key]??=value;
 }
 if(!process.env.ADMIN_PASSWORD||process.env.LOCAL_DEV!=='1')throw Error('Configure ADMIN_PASSWORD e LOCAL_DEV=1 em .env.local');
}

function addVercelResponseMethods(res){
 res.status=function(code){this.statusCode=code;return this};
 res.json=function(value){this.setHeader('Content-Type','application/json; charset=utf-8');this.end(JSON.stringify(value));return this};
 res.send=function(value=''){if(Buffer.isBuffer(value))this.end(value);else this.end(String(value));return this};
}

async function requestBody(req){
 const chunks=[];
 let size=0;
 for await(const chunk of req){
  size+=chunk.length;
  if(size>1_000_000)throw Error('Requisição muito grande');
  chunks.push(chunk);
 }
 if(!size)return undefined;
 try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw Error('JSON inválido')}
}

const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.jpg':'image/jpeg'};
await loadLocalEnv();

const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 addVercelResponseMethods(res);
 try{
  if(url.pathname==='/api/admin'||url.pathname==='/api/pay'){
   const handler=url.pathname==='/api/admin'?admin:pay;
   const body=req.method==='POST'?await requestBody(req):undefined;
   const apiRequest={method:req.method,headers:req.headers,body,query:Object.fromEntries(url.searchParams)};
   await handler(apiRequest,res);
   if(!res.writableEnded)res.end();
   return;
  }
  const payment=url.pathname.match(/^\/p\/([a-f0-9]{36})$/);
  if(payment){
   await pay({method:req.method,headers:req.headers,query:{id:payment[1]}},res);
   if(!res.writableEnded)res.end();
   return;
  }
  const staticFiles={'/':'index.html','/index.html':'index.html','/style.css':'style.css','/default-product.jpg':'default-product.jpg'};
  const file=staticFiles[url.pathname];
  if(file){
   res.setHeader('Content-Type',types[file.slice(file.lastIndexOf('.'))]);
   res.end(await readFile(join(root,file)));
   return;
  }
  res.statusCode=404;
  res.end('Não encontrado');
 }catch(error){
  if(res.headersSent){res.destroy(error);return}
  res.statusCode=error.message==='JSON inválido'||error.message==='Requisição muito grande'?400:500;
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.end(JSON.stringify({error:error.message}));
 }
});

server.listen(Number(process.env.PORT)||3000,'127.0.0.1',()=>{
 console.log(`Painel local disponível em http://127.0.0.1:${server.address().port}`);
});
