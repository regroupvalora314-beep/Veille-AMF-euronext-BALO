const $=id=>document.getElementById(id);
const CATALOG={'LVMH':'FR0000121014','TotalEnergies':'FR0000120271','Sanofi':'FR0000120578','Schneider Electric':'FR0000121972','Air Liquide':'FR0000120073','BNP Paribas':'FR0000131104','Airbus':'NL0000235190',"L'Oréal":'FR0000120321','Hermès International':'FR0000052292','Stellantis':'NL00150001Q9','Danone':'FR0000120644','Kering':'FR0000121485'};
const AMF='https://www.info-financiere.gouv.fr/api/explore/v2.1/catalog/datasets/flux-amf-new-prod/records';
const BALO='https://journal-officiel-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/balo/records';
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{$('status').textContent='Enregistrement impossible sur cet appareil.'}};
let companies=load('companies',[]),items=load('items',[]),busy=false,again=false;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const txt=v=>Array.isArray(v)?v.join(', '):v||'';
function validIsin(s){
  if(!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(s))return false;
  const d=[...s].map(c=>parseInt(c,36)).join('');
  let sum=0;
  [...d].reverse().forEach((c,i)=>{let n=+c*(i%2?2:1);sum+=n>9?n-9:n});
  return sum%10===0;
}
async function get(base,params){
  const r=await fetch(base+'?'+new URLSearchParams(params),{signal:AbortSignal.timeout(20000),cache:'no-store'});
  if(!r.ok)throw Error('erreur '+r.status);
  return (await r.json()).results;
}
const sources={
  AMF:async c=>(await get(AMF,{where:`identificationsociete_iso_cd_isi="${c.isin}"`,order_by:'uin_dat_amf desc',limit:30})).map(r=>({
    date:(r.uin_dat_amf||'').slice(0,10),title:txt(r.informationdeposee_inf_tit_inf)||txt(r.sous_type_d_information),type:txt(r.sous_type_d_information),url:r.url_de_recuperation})),
  BALO:async c=>(await get(BALO,{where:`search(societes_noms,"${c.name.replace(/["\\]/g,' ')}")`,order_by:'dateparution desc',limit:30})).map(r=>({
    date:(r.dateparution||'').slice(0,10),title:txt(r.facette_categorie_libelle)||'Annonce BALO',type:txt(r.societes_noms),
    url:'https://www.journal-officiel.gouv.fr/pages/balo-recherche/?sort=dateparution&q='+encodeURIComponent(c.name)}))
};
async function sync(){
  if(busy){again=true;return}
  if(!companies.length){$('status').textContent='Ajoutez une société pour voir ses publications.';return}
  busy=true;$('status').textContent='Actualisation en cours…';
  const errors=[],next=[];
  for(const c of [...companies])for(const [source,fn] of Object.entries(sources)){
    try{next.push(...(await fn(c)).map(x=>({...x,source,isin:c.isin,company:c.name})))}
    catch(e){errors.push(`${source}, ${c.name} : ${e.message}`);next.push(...items.filter(i=>i.isin===c.isin&&i.source===source))}
  }
  items=next.filter(i=>companies.some(c=>c.isin===i.isin)).sort((a,b)=>b.date.localeCompare(a.date));
  save('items',items);busy=false;
  $('status').textContent=errors.length?'Échec partiel, anciens résultats conservés.\n'+errors.join('\n'):'Actualisé le '+new Date().toLocaleString('fr-FR');
  render();
  if(again){again=false;sync()}
}
const shown=()=>{const q=$('q').value.toLowerCase();return items.filter(i=>(!$('who').value||i.isin===$('who').value)&&(!$('src').value||i.source===$('src').value)&&(i.title+' '+i.type).toLowerCase().includes(q))};
function render(){
  $('companies').innerHTML=companies.map(c=>`<span class="chip">${esc(c.name)} <button data-del="${c.isin}" aria-label="Retirer ${esc(c.name)}">Retirer</button></span>`).join('')||'Aucune société.';
  const who=$('who').value;
  $('who').innerHTML='<option value="">Toutes les sociétés</option>'+companies.map(c=>`<option value="${c.isin}">${esc(c.name)}</option>`).join('');
  $('who').value=companies.some(c=>c.isin===who)?who:'';
  const words=$('words').value.toLowerCase().split(',').map(w=>w.trim()).filter(Boolean);
  $('feed').innerHTML=shown().map(i=>`<article class="${i.source}${words.some(w=>(i.title+' '+i.type).toLowerCase().includes(w))?' hit':''}">
<small>${esc(i.date)}, ${i.source}, ${esc(i.company)}</small><strong>${esc(i.title)}</strong><small>${esc(i.type)}</small>
${/^https?:\/\//.test(i.url)?`<a href="${esc(i.url)}" target="_blank" rel="noopener">Ouvrir la source</a>`:''}</article>`).join('')||'<p>Aucune publication à afficher.</p>';
}
$('catalog').innerHTML=Object.keys(CATALOG).map(n=>`<option value="${esc(n)}">`).join('');
$('name').oninput=()=>{if(CATALOG[$('name').value])$('isin').value=CATALOG[$('name').value]};
$('add').onsubmit=e=>{
  e.preventDefault();
  const name=$('name').value.trim(),isin=$('isin').value.replace(/\s/g,'').toUpperCase();
  if(!name||!validIsin(isin)){$('status').textContent='Société non ajoutée : vérifiez le nom et les 12 caractères du code ISIN.';return}
  if(companies.some(c=>c.isin===isin)){$('status').textContent='Cette société est déjà suivie.';return}
  companies.push({name,isin});save('companies',companies);e.target.reset();render();sync();
};
$('companies').onclick=e=>{const d=e.target.dataset.del;if(!d)return;
  companies=companies.filter(c=>c.isin!==d);items=items.filter(i=>i.isin!==d);save('companies',companies);save('items',items);render()};
$('words').value=load('words','Dividende, convocation, franchissement');
$('words').oninput=()=>{save('words',$('words').value);render()};
$('who').onchange=$('src').onchange=$('q').oninput=render;
$('sync').onclick=sync;
$('csv').onclick=()=>{
  const cell=v=>{v=String(v??'');if(/^[=+\-@]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
  const rows=[['date','source','societe','titre','lien'],...shown().map(i=>[i.date,i.source,i.company,i.title,i.url])];
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(';')).join('\n')],{type:'text/csv'}));
  a.download='veille.csv';a.click();
};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
setInterval(()=>{if(!document.hidden)sync()},15*60*1000);
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
render();sync();
