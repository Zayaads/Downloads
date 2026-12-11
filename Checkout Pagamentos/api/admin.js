import crypto from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,relative,resolve,sep,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
const projectRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export async function store(path,value){
 if(process.env.LOCAL_DEV==='1'){
  const dataRoot=resolve(projectRoot,'data-local'),file=resolve(dataRoot,path),rel=relative(dataRoot,file);
  if(isAbsolute(rel)||rel==='..'||rel.startsWith(`..${sep}`))throw Error('Caminho de dados inválido');
  if(value===undefined){try{return JSON.parse(await readFile(file,'utf8'))}catch(e){if(e.code==='ENOENT')return null;throw e}}
  await mkdir(dirname(file),{recursive:true});
  await writeFile(file,JSON.stringify(value),'utf8');
  return value;
 }
 const url=`https://api.github.com/repos/${process.env.DATA_REPO}/contents/${path}`,headers={Authorization:`Bearer ${process.env.GITHUB_TOKEN}`,Accept:'application/vnd.github+json','Content-Type':'application/json'};let r=await fetch(url,{headers});let old=r.ok?await r.json():null;if(!r.ok&&r.status!==404)throw Error('Erro GitHub');if(value===undefined)return old?JSON.parse(Buffer.from(old.content,'base64').toString()):null;r=await fetch(url,{method:'PUT',headers,body:JSON.stringify({message:'Atualizar dados',content:Buffer.from(JSON.stringify(value)).toString('base64'),...(old?{sha:old.sha}:{})})});if(!r.ok)throw Error('Erro ao salvar: '+r.status)
}
export default async function(req,res){res.setHeader('Cache-Control','no-store');const a=Buffer.from(req.headers.authorization||''),b=Buffer.from('Bearer '+process.env.ADMIN_PASSWORD);if(!process.env.ADMIN_PASSWORD||a.length!==b.length||!crypto.timingSafeEqual(a,b))return res.status(401).json({error:'Senha inválida'});try{if(req.method==='GET')return res.json(await store('catalog.json')||[]);if(req.method!=='POST')return res.status(405).end();let x=req.body;if(JSON.stringify(x).length>650000)return res.status(400).json({error:'Reduza o tamanho das fotos'});if(x.action==='save'&&Array.isArray(x.products)){await store('catalog.json',x.products);return res.json({ok:true})}if(x.action==='bill'&&x.product?.name&&Number(x.product.price)>0&&typeof x.pix==='string'&&x.pix.trim()){let id=crypto.randomBytes(18).toString('hex');await store(`bills/${id}.json`,{product:x.product,pix:x.pix.trim()});return res.json({url:'/p/'+id})}return res.status(400).json({error:'Dados inválidos'})}catch(e){return res.status(500).json({error:e.message})}}
