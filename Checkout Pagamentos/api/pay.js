import {store} from './admin.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[char]));
const jsString=value=>JSON.stringify(String(value)).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
const colorOrDefault=(value,fallback)=>/^#[\da-f]{6}$/i.test(value||'')?value:fallback;

export default async function(req,res){
 try{
  let id=String(req.query.id);
  if(!/^[a-f0-9]{36}$/.test(id))return res.status(404).end();
  let bill=await store(`bills/${id}.json`);
  if(!bill)return res.status(404).end();
  let product=bill.product;
  let photos=Array.isArray(product.photos)?product.photos.filter(src=>/^data:image\/jpeg;base64,/.test(src)):[];
  let price=Number(product.price).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  if(req.query.photo==='1'){
   if(!photos.length)return res.status(404).end();
   res.setHeader('Content-Type','image/jpeg');
   return res.send(Buffer.from(photos[0].split(',')[1],'base64'));
  }
  const buttonColor=colorOrDefault(product.buttonColor,'#087d65');
  const buttonTextColor=colorOrDefault(product.buttonTextColor,'#ffffff');
  const productName=esc(product.name);
  const images=photos.length
   ?`<section class="product-gallery" aria-label="Fotos do produto"><img class="product-hero" src="${esc(photos[0])}" alt="${productName}">${photos.length>1?`<div class="product-thumbnails">${photos.slice(1).map((src,index)=>`<img src="${esc(src)}" alt="${productName} - foto ${index+2}">`).join('')}</div>`:''}</section>`
   :'';
  const description=product.desc?`<p class="product-description">${esc(product.desc)}</p>`:'';
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag','noindex');
  res.send(`<!doctype html>
<html lang="pt-BR">
<head>
 <meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1">
 <meta name="theme-color" content="#f5f6f5">
 <title>${productName} — Pagamento</title>
 <meta property="og:title" content="${productName} — ${esc(price)}">
 ${photos.length?`<meta property="og:image" content="${esc(process.env.PUBLIC_URL||'https://'+req.headers.host)}/api/pay?id=${id}&amp;photo=1">`:''}
 <link rel="stylesheet" href="/style.css">
</head>
<body class="payment-page" style="--button-color:${buttonColor};--button-text-color:${buttonTextColor}">
 <main class="payment-card">
  <header class="payment-header">Resumo do pedido</header>
  ${images}
  <section class="product-details">
   <h1>${productName}</h1>
   ${description}
   <div class="price-row"><span>Valor total</span><strong>${esc(price)}</strong></div>
  </section>
  <section class="payment-action" aria-labelledby="payment-title">
   <h2 id="payment-title">Pagamento via Pix</h2>
   <p>Copie a chave Pix e finalize o pagamento no aplicativo do seu banco.</p>
   <button id="copy" class="copy-button" type="button">Copiar chave Pix</button>
   <p id="copy-feedback" class="copy-feedback" role="status" aria-live="polite"></p>
   <p class="payment-note">Confira o valor e o destinatário antes de confirmar.</p>
  </section>
 </main>
 <script>
  const pix=${jsString(bill.pix)};
  const button=document.querySelector('#copy');
  const feedback=document.querySelector('#copy-feedback');
  let feedbackTimer;
  button.addEventListener('click',async()=>{
   try{
    if(navigator.clipboard&&window.isSecureContext){
     await navigator.clipboard.writeText(pix);
    }else{
     const temporary=document.createElement('textarea');
     temporary.value=pix;
     temporary.setAttribute('readonly','');
     temporary.style.position='fixed';
     temporary.style.opacity='0';
     document.body.append(temporary);
     temporary.select();
     const copied=document.execCommand('copy');
     temporary.remove();
     if(!copied)throw Error('Falha ao copiar');
    }
    feedback.textContent='Pix copiado com sucesso';
    feedback.classList.add('visible');
    clearTimeout(feedbackTimer);
    feedbackTimer=setTimeout(()=>feedback.classList.remove('visible'),2600);
   }catch{
    feedback.textContent='Não foi possível copiar. Tente novamente.';
    feedback.classList.add('visible');
   }
  });
 </script>
</body>
</html>`);
 }catch(error){
  return res.status(500).send('Erro ao carregar cobrança');
 }
}
