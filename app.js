const D=['Identité & valeurs','Couple & relations','Mes filles / parentalité','Famille & entourage','Travail & carrière','Argent & patrimoine','Logement & cadre de vie','Santé & sommeil','Habitudes & fonctionnement','Loisirs & plaisir','Projets & ambitions','Spiritualité & vision','Avenir & trajectoire','Équilibre global'];
const KEY='cap360_v1'; // ne pas renommer : les données déjà saisies seraient perdues
let S,kidsAsk=false,page='home';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function empty(){return {domains:{},journal:[],goals:[],events:[]}}

// ---- Protection par code (facultative) ----
// Si elle est activée, la clé cap360_v1 contient {enc:1,salt,iv,data} chiffré en AES-GCM 256,
// avec une clé dérivée du code par PBKDF2-SHA256. Le code n'est jamais stocké : la clé ne vit qu'en mémoire.
const BAK=KEY+'_avant_import',BAKD=KEY+'_avant_import_date',ITER=310000;
let CK=null,CSALT=null,CP=null,LOCKED=false,SEQ=0; // CP : code gardé en mémoire uniquement, pour déchiffrer la version synchronisée
const CRYPTO=!!(window.crypto&&crypto.subtle&&window.isSecureContext);
const b64=u=>btoa(String.fromCharCode(...new Uint8Array(u))),unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function derive(pass,salt){let base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:ITER,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function seal(raw,key,salt){let iv=crypto.getRandomValues(new Uint8Array(12)),ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(raw));return {enc:1,salt:b64(salt),iv:b64(iv),data:b64(ct)}}
async function unseal(blob,pass){let salt=unb64(blob.salt),key=await derive(pass,salt),pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(blob.iv)},key,unb64(blob.data));return {key,salt,obj:JSON.parse(new TextDecoder().decode(pt))}}
function isSealed(x){return !!x&&x.enc===1&&typeof x.data==='string'}
function readRaw(){try{return JSON.parse(localStorage.getItem(KEY)||'{}')}catch{return {}}}

function load(){let x=readRaw();if(isSealed(x)){LOCKED=true;return empty()}return {...empty(),...x}}
function save(){if(LOCKED)return Promise.resolve(); // jamais d'écriture tant que les données sont verrouillées
let raw=JSON.stringify(S);if(!CK){localStorage.setItem(KEY,raw);return Promise.resolve()}let n=++SEQ;return seal(raw,CK,CSALT).then(b=>{if(n===SEQ){localStorage.setItem(KEY,JSON.stringify(b));window.Sync&&Sync.onSaved(b)}}).catch(()=>msg(t('Erreur de chiffrement : données non enregistrées.')))}
async function enableLock(pass){CP=pass;CSALT=crypto.getRandomValues(new Uint8Array(16));CK=await derive(pass,CSALT);await save()}
async function unlock(pass){let r=await unseal(readRaw(),pass);CK=r.key;CSALT=r.salt;CP=pass;S={...empty(),...r.obj};LOCKED=false;if(window.Sync)await Sync.pull()}
function lockNow(){CK=null;CSALT=null;CP=null;S=empty();LOCKED=true;render()}
function id(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
let toastT;function msg(t,err){let x=$('#toast');x.textContent=t;x.classList.toggle('err',!!err);x.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>x.classList.remove('show'),Math.min(12000,Math.max(err?6000:3500,t.length*75)))}

// Un domaine est « évalué » dès qu'une note a été enregistrée, même 0/10.
function rated(d){let x=S.domains[d];return !!x&&x.score!==undefined&&x.score!==null&&x.score!==''}
function score(d){return +(S.domains[d]?.score||0)}
function imp(d){return +(S.domains[d]?.importance||0)}
function label(d){return rated(d)?score(d)+'/10':'—'}
function ratedCount(){return D.filter(rated).length}
// Priorité : écart entre l'importance et la satisfaction (plus il est grand, plus le domaine mérite d'attention).
function gap(d){return imp(d)-score(d)}
function priorities(){return D.filter(rated).map(d=>({d,g:gap(d)})).filter(x=>x.g>0).sort((a,b)=>b.g-a.g||imp(b.d)-imp(a.d))}
// Champ mot de passe avec bouton 👁 pour afficher / masquer ce qui est tapé.
function pw(id,extra=''){return `<div class="pw"><input id="${id}" type="password" ${extra}><button type="button" class="eye" data-eye="${id}" title="${t('Afficher')}" aria-label="${t('Afficher')}">👁</button></div>`}
document.addEventListener('click',e=>{let b=e.target.closest('[data-eye]');if(!b)return;let i=document.getElementById(b.dataset.eye);if(!i)return;let show=i.type==='password';i.type=show?'text':'password';b.textContent=show?'🙈':'👁';b.title=b.ariaLabel=t(show?'Masquer':'Afficher')});
function bar(n,c){return `<div class="bar"><span style="width:${n*10}%${c?';background:'+c:''}"></span></div>`}
// Fiche « Ta situation » : adapte les domaines 2 et 3 (les clés enregistrées ne changent pas).
function fam(){let f=S.family;if(!f&&S.kids){let k=S.kids;f={girls:{girl:1,girls:2,mixed:1}[k]||0,boys:{boy:1,boys:2,mixed:1}[k]||0,soon:k==='soon',kskip:k==='skip',done:true}}return f||{girls:0,boys:0}}
function kidsLabel(){let f=fam(),g=f.girls||0,b=f.boys||0;
  if(f.kskip&&!g&&!b)return 'Enfants / parentalité (facultatif)';
  if(g&&b)return 'Mes enfants / parentalité';if(g)return g>1?'Mes filles / parentalité':'Ma fille / parentalité';if(b)return b>1?'Mes fils / parentalité':'Mon fils / parentalité';
  if(f.soon)return 'Mon futur enfant / parentalité';return f.done?'Désir d’enfant & transmission':'Enfants / parentalité'}
function dn(d){if(d===D[2])return t(kidsLabel());if(d===D[1]&&fam().rel==='single')return t('Vie amoureuse & relations');return t(d)}
// Sans réponse sur les enfants, le domaine 3 est facultatif : il ne compte dans le total que s'il est évalué.
function total(){let f=fam();return f.kskip&&!f.girls&&!f.boys&&!rated(D[2])?13:14}
function kidsCard(pg){let f=fam(),chs=(k,l)=>`<button type="button" class="chip${f.sex===k?' on':''}" data-sex="${k}">${t(l)}</button>`,ch=(k,l)=>`<button type="button" class="chip${f.rel===k?' on':''}" data-rel="${k}">${t(l)}</button>`,
  ct=(k,l,ic)=>`<div class="count"><span><img class="fe sm" src="fam/${ic}.svg" alt=""> ${t(l)}</span><button type="button" class="btn alt sm" data-cnt="${k}:-1"${(f[k]||0)?'':' disabled'}>−</button><b>${f[k]||0}</b><button type="button" class="btn alt sm" data-cnt="${k}:1">+</button></div>`,
  pt=f.ptn||({m:'woman',f:'man'}[f.sex])||'neutral',im=k=>`<img class="fe" src="fam/${k}.svg" alt="">`,pic=im({m:'man',f:'woman'}[f.sex]||'neutral')+(f.rel==='couple'?im('heart')+`<img class="fe pt" data-ptn src="fam/${pt}.svg" alt="" title="${t('Clique pour changer')}">`:'')+im('girl').repeat(f.girls||0)+im('boy').repeat(f.boys||0)+(f.soon?im('baby'):'');
  return `<div class="card kids"><div class="head"><b>${t('Ta situation')}</b><span class="family" title="${t('Ta famille')}">${pic}</span></div><p class="muted small">${t('Quelques cases pour adapter ton audit. Rien n’est obligatoire, et tu peux changer à tout moment.')}</p>
  <div class="kidrow"><span class="lbl">${t('Tu es')}</span>${chs('m','Un homme')}${chs('f','Une femme')}${chs('x','Je préfère ne pas répondre')}</div><div class="kidrow"><span class="lbl">${t('En couple ?')}</span>${ch('single','Célibataire')}${ch('couple','En relation')}${ch('skip','Je préfère ne pas répondre')}</div>
  <div class="kidrow"><span class="lbl">${t('Enfants')}</span>${ct('girls','Filles','girl')}${ct('boys','Garçons','boy')}<label class="chk"><input type="checkbox" data-flag="soon"${f.soon?' checked':''}> ${t('Un enfant en route')}</label><label class="chk"><input type="checkbox" data-flag="kskip"${f.kskip?' checked':''}> ${t('Je préfère ne pas répondre')}</label></div>
  ${pg?'':`<div class="actions"><button class="btn sm" data-famok>${t('C’est bon')}</button></div>`}</div>`}
function situation(){return `<div class="head"><div><h2>${t('Ma situation')}</h2><p>${t('Elle adapte les domaines de ton audit de vie. Modifiable à tout moment.')}</p></div></div>${kidsCard(true)}`}
// Personnalisation : images d'arrière-plan de la zone de contenu (gardées sur cet appareil, hors synchronisation).
// Fonds par défaut de l'appli (fichiers du dossier bg/), utilisés tant que l'utilisateur n'a pas remplacé la liste.
const DEFAULT_BGS=['bg/introspection.jpg'];
const BGL='ch_bgs',BGD='ch_bg_dim',BGI='ch_bg_i',BGR='ch_bg_rot';
function bgList(){let l=null;try{l=JSON.parse(localStorage.getItem(BGL)||'null')}catch{}
  if(!l&&localStorage.getItem('ch_bg')){l=[localStorage.getItem('ch_bg')];localStorage.removeItem('ch_bg');saveBgs(l)}
  return l||DEFAULT_BGS.slice()}
function saveBgs(l){localStorage.setItem(BGL,JSON.stringify(l))}
let bgCur=null;
function pickBg(){let l=bgList();if(!l.length)return bgCur=null;let i=+(localStorage.getItem(BGI)||0);
  if(localStorage.getItem(BGR)!=='0'){i=(i+1)%l.length;localStorage.setItem(BGI,i)}bgCur=l[i%l.length]}
// Réglages de cadrage, séparés pour téléphone (m) et PC (d) : position horizontale/verticale et taille en %.
const isMob=()=>matchMedia('(max-width:620px)').matches;
function bgSet(k){let dev=isMob()?'m':'d',v=localStorage.getItem(`ch_bg_${k}_${dev}`);if(v!==null)return +v;
  let def=DEFAULT_BGS.includes(bgCur);return k==='z'?100:k==='x'?50:def?(dev==='m'?35:100):50}
const IMGSZ={};
function applyBg(){let L=$('#bgLayer'),u=bgCur,d=+(localStorage.getItem(BGD)??55)/100;
  if(!L){L=document.createElement('div');L.id='bgLayer';document.body.prepend(L)}
  document.body.classList.toggle('has-bg',!!u);document.body.style.setProperty('--cardop',(+(localStorage.getItem('ch_card_op')??80))/100);
  if(!u){L.style.backgroundImage='';return}
  let def=DEFAULT_BGS.includes(u),mob=isMob(),src=def&&mob?u.replace('.jpg','-portrait.jpg'):u;
  if(!IMGSZ[src]){let im=new Image();im.onload=()=>{IMGSZ[src]=[im.naturalWidth,im.naturalHeight];applyBg()};im.src=src;IMGSZ[src]=0}
  let sz=IMGSZ[src],r=L.getBoundingClientRect(),size='cover';
  if(sz){let [iw,ih]=sz,base=def&&mob?r.width/iw:Math.max(r.width/iw,r.height/ih),k=base*bgSet('z')/100;size=`${Math.round(iw*k)}px ${Math.round(ih*k)}px`}
  let ov=`linear-gradient(rgba(11,14,27,${d}),rgba(11,14,27,${d}))`;
  L.style.backgroundImage=`${ov},url(${src})`;L.style.backgroundSize=`cover,${size}`;
  L.style.backgroundPosition=`center,${bgSet('x')}% ${bgSet('y')}%`;
  L.style.backgroundColor=def?'#e3e4e3':'#0b0e1b'}
function perso(){let l=bgList(),d=localStorage.getItem(BGD)??55,rot=localStorage.getItem(BGR)!=='0';return `<div class="head"><div><h2>${t('Personnalisation')}</h2><p>${t('Choisis tes images d’arrière-plan. Le bandeau du haut et le menu restent inchangés.')}</p></div></div>
<div class="card"><h2>${t('Images d’arrière-plan')}</h2>${l.length?`<div class="bggrid">${l.map((u,i)=>`<div class="bgth${u===bgCur?' on':''}" style="background-image:url(${u})" data-bgshow="${i}" title="${t('Afficher maintenant')}"><button class="btn alt sm" data-bgdel="${i}" title="${t('Retirer')}">✕</button></div>`).join('')}</div>`:`<p class="muted">${t('Aucune image pour l’instant.')}</p>`}
<div class="actions"><label class="btn">${t('Ajouter une image')}<input type="file" id="bgAdd" accept="image/*" multiple hidden></label><label class="btn alt">${t('Remplacer toutes les images')}<input type="file" id="bgRep" accept="image/*" multiple hidden></label>${DEFAULT_BGS.length?`<button class="btn alt" id="bgReset">${t('Revenir aux images d’origine')}</button>`:''}</div>
${l.length>1?`<label class="chk" style="margin-top:14px"><input type="checkbox" id="bgRot"${rot?' checked':''}> ${t('Changer d’image à chaque ouverture')}</label>`:''}
${l.length?`<div class="field" style="margin-top:14px;max-width:420px"><label>${t('Assombrir l’image (pour garder le texte lisible)')} <output id="bgv">${d}%</output></label><input type="range" id="bgDim" min="0" max="90" value="${d}"></div><p class="muted small" style="margin-top:16px">${t(isMob()?'Cadrage sur téléphone (le PC garde ses propres réglages) :':'Cadrage sur ordinateur (le téléphone garde ses propres réglages) :')}</p><div class="field" style="margin-top:14px;max-width:420px"><label>${t('Position horizontale')} <output id="ox">${bgSet('x')}%</output></label><input type="range" data-bgk="x" min="0" max="100" value="${bgSet('x')}"></div><div class="field" style="margin-top:14px;max-width:420px"><label>${t('Position verticale')} <output id="oy">${bgSet('y')}%</output></label><input type="range" data-bgk="y" min="0" max="100" value="${bgSet('y')}"></div><div class="field" style="margin-top:14px;max-width:420px"><label>${t('Taille')} <output id="oz">${bgSet('z')}%</output></label><input type="range" data-bgk="z" min="30" max="200" value="${bgSet('z')}"></div><div class="actions"><button class="btn alt sm" id="bgFrameReset">${t('Cadrage par défaut')}</button></div><div class="field" style="margin-top:14px;max-width:420px"><label>${t('Opacité des cases')} <output id="cov">${localStorage.getItem('ch_card_op')??80}%</output></label><input type="range" id="cardOp" min="20" max="100" value="${localStorage.getItem('ch_card_op')??80}"></div>`:''}
<p class="muted small">${t('Tes images restent sur cet appareil : elles ne sont pas envoyées sur le serveur ni synchronisées.')}</p></div>`}
function readImg(file){return new Promise((ok,ko)=>{let img=new Image(),url=URL.createObjectURL(file);img.onload=()=>{let k=Math.min(1,1920/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);ok(c.toDataURL('image/jpeg',.8))};img.onerror=()=>ko();img.src=url})}
async function addBgs(files,replace){let l=replace?[]:bgList(),n=0;
  for(let f of files){try{l.push(await readImg(f));n++}catch{msg(t('Ce fichier n’est pas une image lisible.'),true)}}
  if(!n)return;try{saveBgs(l)}catch{return msg(t('Plus de place pour les images : retires-en une ou choisis une image plus petite.'),true)}
  localStorage.setItem(BGI,l.length-1);bgCur=l[l.length-1];applyBg();render();msg(t(replace?'Images remplacées.':'Image ajoutée.'))}
function bindPerso(){if(!$('#bgAdd'))return;
  $('#bgAdd').onchange=e=>addBgs([...e.target.files],false);$('#bgRep').onchange=e=>addBgs([...e.target.files],true);
  document.querySelectorAll('[data-bgdel]').forEach(b=>b.onclick=e=>{e.stopPropagation();let l=bgList(),u=l.splice(+b.dataset.bgdel,1)[0];saveBgs(l);if(u===bgCur)bgCur=l[0]||null;applyBg();render()});
  document.querySelectorAll('[data-bgshow]').forEach(b=>b.onclick=()=>{let i=+b.dataset.bgshow;localStorage.setItem(BGI,i);bgCur=bgList()[i];applyBg();render()});
  if($('#bgReset'))$('#bgReset').onclick=()=>{localStorage.removeItem(BGL);localStorage.setItem(BGI,0);bgCur=bgList()[0]||null;applyBg();render()};
  if($('#bgRot'))$('#bgRot').onchange=e=>localStorage.setItem(BGR,e.target.checked?'1':'0');
  document.querySelectorAll('[data-bgk]').forEach(r=>r.oninput=()=>{let k=r.dataset.bgk;localStorage.setItem(`ch_bg_${k}_${isMob()?'m':'d'}`,r.value);$('#o'+k).textContent=r.value+'%';applyBg()});
  if($('#bgFrameReset'))$('#bgFrameReset').onclick=()=>{['x','y','z'].forEach(k=>localStorage.removeItem(`ch_bg_${k}_${isMob()?'m':'d'}`));applyBg();render()};
  if($('#cardOp'))$('#cardOp').oninput=e=>{localStorage.setItem('ch_card_op',e.target.value);$('#cov').textContent=e.target.value+'%';applyBg()};
  if($('#bgDim'))$('#bgDim').oninput=e=>{localStorage.setItem(BGD,e.target.value);$('#bgv').textContent=e.target.value+'%';applyBg()}}
function setFam(ch){S.family={...fam(),...ch,...(page==='situation'?{done:true}:{})};delete S.kids;save();render()}
// Couleur selon le score : rouge (0) → orange → jaune (5) → vert (10).
function scol(n){return `hsl(${Math.round(n*12)},70%,56%)`}
function fmtDate(s){if(!s)return '';let m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s);return m?new Date(+m[1],m[2]-1,+m[3]).toLocaleDateString(LOC()):s}
function opts(list,sel){return list.map(o=>`<option value="${esc(o)}"${o===sel?' selected':''}>${esc(t(o))}</option>`).join('')}
function sortedEvents(){return S.events.slice().sort((a,b)=>((b.date||'')+(b.time||'')).localeCompare((a.date||'')+(a.time||'')))}
function sortedGoals(list){return list.slice().sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'))}
function today(){let d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
function overdue(g){return !g.done&&!!g.due&&g.due<today()}
function goalMeta(g){let p=[t(g.horizon||'')];if(g.domain)p.push(dn(g.domain));if(g.due)p.push(t(overdue(g)?'⚠ en retard depuis le {0}':'avant le {0}',fmtDate(g.due)));return p.filter(Boolean).map(esc).join(' · ')}

const TITLES={home:'Vue d’ensemble',situation:'Ma situation',perso:'Personnalisation',audit:'Audit de vie',journal:'Journal personnel',goals:'Objectifs & actions',events:'Relations & événements',settings:'Données & paramètres'};
function title(p){return t(TITLES[p])}
function nav(p){page=p;$('#title').textContent=title(p);document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===p));$('#side').classList.remove('open');render()}

// Graphique radar : satisfaction (zone pleine) et importance (contour pointillé) pour les 14 domaines.
function radar(){let n=D.length,cx=260,cy=230,R=165,pt=(i,v)=>{let a=-Math.PI/2+i*2*Math.PI/n,r=R*v/10;return [cx+r*Math.cos(a),cy+r*Math.sin(a)]},
  poly=f=>D.map((d,i)=>pt(i,f(d)).map(x=>x.toFixed(1)).join(',')).join(' '),
  grid=[2,4,6,8,10].map(v=>`<polygon points="${D.map((d,i)=>pt(i,v).join(',')).join(' ')}" class="rg"/>`).join(''),
  axes=D.map((d,i)=>{let [x,y]=pt(i,10);return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" class="ra"/>`}).join(''),
  labels=D.map((d,i)=>{let [x,y]=pt(i,11.6),an=Math.abs(x-cx)<8?'middle':x>cx?'start':'end';return `<text x="${x}" y="${y}" text-anchor="${an}" dominant-baseline="middle" class="rl">${esc(dn(d).split(/ & | \/ /)[0])}</text>`}).join(''),
  dots=D.map((d,i)=>{if(!rated(d))return '';let [x,y]=pt(i,score(d));return `<circle cx="${x}" cy="${y}" r="4" fill="${scol(score(d))}"><title>${esc(dn(d))} : ${score(d)}/10</title></circle>`}).join('');
  return `<div class="card radar"><div class="head"><div><h2>${t('Ma boussole de vie')}</h2><p>${t('Satisfaction et importance de chaque domaine, sur 10.')}</p></div><div class="rleg"><span><i class="ls"></i>${t('Satisfaction')}</span><span><i class="li"></i>${t('Importance')}</span></div></div>
  <svg viewBox="-80 0 680 460" role="img" aria-label="${t('Ma boussole de vie')}">${grid}${axes}<polygon points="${poly(imp)}" class="ri"/><polygon points="${poly(score)}" class="rs"/>${dots}${labels}</svg></div>`}
function home(){let n=ratedCount(),active=sortedGoals(S.goals.filter(g=>!g.done)),pr=priorities().slice(0,3);
return `<div class="hero"><small>${new Date().toLocaleDateString(LOC(),{weekday:'long',day:'numeric',month:'long',year:'numeric'}).toUpperCase()}</small><h1>${t('Bonjour, où en es-tu aujourd’hui ?')}</h1><p>${t('Un espace pour faire le point, avancer et garder le cap.')}</p></div>
<div class="grid stats"><div class="card stat"><div class="symbol">◎</div><div><strong>${n}/${total()}</strong><small>${t('Domaines évalués · {0}%',Math.round(n/total()*100))}</small>${bar(n/total()*10)}</div></div><div class="card stat"><div class="symbol">✓</div><div><strong>${active.length}</strong><small>${t('Objectifs en cours')}</small></div></div><div class="card stat"><div class="symbol">▤</div><div><strong>${S.journal.length}</strong><small>${t('Entrées de journal')}</small></div></div></div>
${radar()}<div class="card prio"><div class="head"><div><h2>${t('Mes priorités')}</h2><p>${t('Les domaines où l’écart entre importance et satisfaction est le plus grand.')}</p></div></div>${pr.length?`<div class="rows">${pr.map(x=>`<div class="prio-row"><span>${esc(dn(x.d))}</span><small class="muted">${t('Importance {0} · Satisfaction {1}',imp(x.d),score(x.d))}</small><b>${t('écart {0}',x.g)}</b></div>`).join('')}</div>`:`<div class="empty">${n?t('Aucun écart : tes domaines évalués sont à la hauteur de leur importance.'):t('Évalue quelques domaines pour voir apparaître tes priorités.')}</div>`}</div>
<div class="grid cols"><div class="card"><div class="head"><div><h2>${t('État de mes domaines')}</h2><p>${t('Satisfaction actuelle sur 10.')}</p></div><button class="btn alt sm" data-go="audit">${t('Voir l’audit')}</button></div><div class="domains">${D.map(d=>`<div class="domain"><span>${esc(dn(d))}</span>${bar(score(d),rated(d)&&scol(score(d)))}<b style="color:${rated(d)?scol(score(d)):'inherit'}">${label(d)}</b></div>`).join('')}</div></div>
<div class="card"><div class="head"><div><h2>${t('Mes prochaines actions')}</h2><p>${t('Les petits pas comptent.')}</p></div><button class="btn alt sm" data-go="goals">${t('Tout voir')}</button></div><div class="rows">${active.slice(0,5).map(g=>`<label class="task"><input type="checkbox" data-toggle="${g.id}"><span>${esc(g.title)} <small class="muted${overdue(g)?' late':''}">· ${goalMeta(g)}</small></span></label>`).join('')||`<div class="empty">${t('Aucune action en cours.')}</div>`}</div><div class="actions"><button class="btn" data-go="goals">${t('＋ Ajouter un objectif')}</button></div></div></div>`}

function audit(){return `<div class="head"><div><h2>${t('Audit de vie')}</h2><p>${t('Évalue chaque domaine à ton rythme, puis reviens modifier tes réponses.')}</p></div><span>${ratedCount()}/${total()}</span></div>${!fam().done?kidsCard():''}<div id="form"></div><div class="grid cols">${D.map((d,i)=>{let x=S.domains[d]||{};return `<article class="card"><div class="head"><b>${String(i+1).padStart(2,'0')} · ${esc(dn(d))}</b><b style="color:${rated(d)?scol(score(d)):'var(--muted)'}">${label(d)}</b></div>${bar(score(d),rated(d)&&scol(score(d)))}${rated(d)?`<p class="muted small">${t('Importance : {0}/10',imp(d))}${gap(d)>0?t(' · écart {0}',gap(d)):''}</p>`:''}<p class="muted"><b>${t('Constat :')}</b> ${esc(x.note||t('Pas encore de constat enregistré.'))}</p>${x.desired?`<p class="muted"><b>${t('Évolution souhaitée :')}</b> ${esc(x.desired)}</p>`:''}<div class="actions"><button class="btn alt sm" data-domain="${i}">${t(rated(d)?'Modifier':'Évaluer')}</button>${(i===1||i===2)&&fam().done?`<a href="#" class="small" data-kidsedit>${t('Changer ma situation')}</a>`:''}</div></article>`}).join('')}</div>`}

function journal(){return `<div class="head"><div><h2>${t('Journal personnel')}</h2><p>${t('Une phrase suffit pour commencer.')}</p></div><button class="btn" id="addJ">${t('＋ Nouvelle entrée')}</button></div><div id="form"></div><div class="rows">${S.journal.slice().reverse().map(j=>`<article class="entry"><small>${esc(j.date)} · ${esc(t(j.mood||''))}${j.edited?esc(t(' · modifiée le {0}',j.edited)):''}</small><h3>${esc(j.title)}</h3><p>${esc(j.body)}</p><div class="actions"><button class="btn alt sm" data-edit="journal:${j.id}">${t('Modifier')}</button><button class="btn alt sm" data-del="journal:${j.id}">${t('Supprimer')}</button></div></article>`).join('')||`<div class="empty">${t('Ton journal est encore vide.')}</div>`}</div>`}

function goals(){return `<div class="head"><div><h2>${t('Objectifs & actions')}</h2><p>${t('Transforme tes intentions en prochaines étapes concrètes.')}</p></div><button class="btn" id="addG">${t('＋ Ajouter')}</button></div><div id="form"></div><div class="grid cols"><div class="card"><h2>${t('À faire')}</h2><div class="rows">${sortedGoals(S.goals.filter(g=>!g.done)).map(g=>`<label class="task"><input type="checkbox" data-toggle="${g.id}"><span>${esc(g.title)} <small class="muted${overdue(g)?' late':''}">· ${goalMeta(g)}</small></span><button type="button" class="btn alt sm" title="${t('Modifier')}" data-edit="goals:${g.id}">✎</button><button type="button" class="btn alt sm" title="${t('Supprimer')}" data-del="goals:${g.id}">×</button></label>`).join('')||`<div class="empty">${t('Aucun objectif à faire.')}</div>`}</div></div><div class="card"><h2>${t('Terminés')}</h2><div class="rows">${S.goals.filter(g=>g.done).map(g=>`<label class="task done"><input type="checkbox" checked data-toggle="${g.id}"><span>${esc(g.title)}</span><button type="button" class="btn alt sm" title="${t('Supprimer')}" data-del="goals:${g.id}">×</button></label>`).join('')||`<div class="empty">${t('Les actions terminées apparaîtront ici.')}</div>`}</div></div></div>`}

function events(){return `<div class="notice">${t('Consigne des faits observables, les paroles exactes si possible, le contexte, les personnes présentes et ta réaction. Sépare les faits de ton interprétation. Ce registre ne constitue pas un avis juridique.')}</div><div class="head"><div><h2>${t('Relations & événements')}</h2><p>${t('Une chronologie factuelle, du plus récent au plus ancien.')}</p></div><button class="btn" id="addE">${t('＋ Nouvel événement')}</button></div><div id="form"></div><div class="rows">${sortedEvents().map(e=>`<article class="entry"><small>${esc(fmtDate(e.date))} ${esc(e.time)} · ${esc(t('Enfants : {0}',t(e.children||'')))}${e.edited?esc(t(' · modifié le {0}',e.edited)):''}</small><h3>${esc(e.context||t('Événement'))}</h3><p><b>${t('Faits / propos :')}</b> ${esc(e.facts)}</p><p><b>${t('Ma réaction :')}</b> ${esc(e.reaction)}</p><p><b>${t('Conséquence :')}</b> ${esc(e.consequence)}</p><p><b>${t('Preuve / témoin :')}</b> ${esc(e.proof)}</p><div class="actions"><button class="btn alt sm" data-edit="events:${e.id}">${t('Modifier')}</button><button class="btn alt sm" data-del="events:${e.id}">${t('Supprimer')}</button></div></article>`).join('')||`<div class="empty">${t('Aucun événement consigné.')}</div>`}</div>`}

function lockCard(){
if(!CRYPTO)return `<div class="card"><h2>${t('Protéger mes données par un code')}</h2><p class="muted">${t('Indisponible ici : le chiffrement du navigateur exige une adresse sécurisée (https:// ou http://localhost).')}</p></div>`;
if(CK)return `<div class="card"><h2>${t('Protection par code : activée 🔒')}</h2><p class="muted">${t('Tes données sont chiffrées sur cet appareil. Le code est demandé à chaque ouverture.')}</p><div class="actions"><button class="btn" id="lockNow">${t('Verrouiller maintenant')}</button><button class="btn alt" id="lockOff">${t('Désactiver la protection')}</button></div><form class="fields" id="lockChange"><div class="field"><label>${t('Nouveau code')}</label>${pw('p1','minlength="6" required autocomplete="new-password"')}</div><div class="field"><label>${t('Confirmer')}</label>${pw('p2','minlength="6" required autocomplete="new-password"')}</div><div class="field full"><button class="btn alt">${t('Changer le code')}</button></div></form></div>`;
return `<div class="card"><h2>${t('Protéger mes données par un code')}</h2><p class="muted">${t('Chiffre toutes tes données (journal, audit, objectifs, registre) avec un code de ton choix, demandé à chaque ouverture.')}</p><p class="notice">${t('⚠ Si tu oublies ce code, tes données seront définitivement illisibles : personne ne pourra les récupérer. Exporte une sauvegarde avant, et note le code en lieu sûr.')}</p><form class="fields" id="lockOn"><div class="field"><label>${t('Code (6 caractères minimum)')}</label>${pw('p1','minlength="6" required autocomplete="new-password"')}</div><div class="field"><label>${t('Confirmer')}</label>${pw('p2','minlength="6" required autocomplete="new-password"')}</div><div class="field full"><button class="btn">${t('Activer la protection')}</button></div></form></div>`}

function langCard(){return `<div class="card"><h2>🌐 ${t('Langue')}${LANG!=='fr'?' · Langue':''}</h2><p class="muted">${t('Langue de l’interface. Tes données ne sont pas modifiées.')}</p><select id="lang">${Object.entries(LANGS).map(([k,v])=>`<option value="${k}"${k===LANG?' selected':''}>${v}</option>`).join('')}</select></div>`}

function settings(){let bd=localStorage.getItem(BAKD);return `<div class="grid cols">${langCard()}<div class="card"><h2>${t('Sauvegarder mes données')}</h2><p class="muted">${t('Exporte tes évaluations, journal, objectifs et événements dans un fichier JSON.')}${CK?t(' La protection étant activée, le fichier est chiffré avec ton code.'):t(' ⚠ Sans protection par code, ce fichier est lisible par quiconque y a accès.')}</p><button class="btn" id="export">${t('↓ Exporter mes données')}</button></div><div class="card"><h2>${t('Restaurer une sauvegarde')}</h2><p class="muted">${t('L’import remplace les données actuelles. Elles sont d’abord mises de côté automatiquement, pour pouvoir annuler.')}</p><input type="file" id="file" accept=".json,application/json"><div class="field"><label>${t('Code de la sauvegarde (si elle est chiffrée)')}</label>${pw('fpass','autocomplete="off"')}</div><div class="actions"><button class="btn alt" id="import">${t('Importer')}</button>${bd?`<button class="btn alt" id="undoImport">${esc(t('↶ Annuler le dernier import ({0})',bd))}</button>`:''}</div></div>${lockCard()}${window.Sync?Sync.card():''}<div class="card"><h2>${t('Confidentialité et limites')}</h2><p class="muted">${t('Les données restent dans ce navigateur, sans synchronisation entre appareils ni sauvegarde serveur.')} ${t(CK?'Elles sont chiffrées par ton code.':'Elles ne sont pas chiffrées tant que la protection par code n’est pas activée.')} ${t('Exporte régulièrement tes données.')}</p></div><div class="card"><h2>${t('Réinitialiser')}</h2><p class="muted">${t('Efface toutes les données enregistrées dans ce navigateur, la sauvegarde d’avant import et la protection par code.')}</p><button class="btn alt" id="reset">${t('Effacer mes données')}</button></div></div>`}

function lockView(){return `<div class="card lock"><div class="lang-mini">${langCard()}</div><h2>${t('🔒 Données protégées')}</h2><p class="muted">${t('Saisis ton code pour ouvrir Compass Horizon.')}</p><form class="fields" id="unlockF"><div class="field full"><label>${t('Code')}</label>${pw('up','required autofocus autocomplete="current-password"')}</div><div class="field full"><button class="btn">${t('Déverrouiller')}</button></div></form><details><summary class="muted">${t('J’ai oublié mon code')}</summary><p class="muted">${t('Le code n’est stocké nulle part : sans lui, les données sont illisibles. Tu peux seulement tout effacer et repartir de zéro, puis réimporter une sauvegarde non chiffrée si tu en as une.')}</p><button class="btn alt sm" id="wipe">${t('Tout effacer')}</button></details></div>`}

function render(){$('#title').textContent=title(page);if(LOCKED){$('#app').innerHTML=lockView();bindLock();bindLang();return}let views={home,situation,perso,audit,journal,goals,events,settings};$('#app').innerHTML=views[page]();bind();bindLang()}
function bindLang(){let l=$('#lang');if(l)l.onchange=()=>{setLang(l.value);render()}}
function bindLock(){$('#unlockF').onsubmit=async e=>{e.preventDefault();let b=e.target.querySelector('button.btn');b.disabled=true;b.textContent=t('Vérification…');try{await unlock($('#up').value);render();msg(t('Déverrouillé.'))}catch{b.disabled=false;b.textContent=t('Déverrouiller');$('#up').value='';msg(t('Code incorrect.'))}};$('#wipe').onclick=()=>{if(confirm(t('Effacer définitivement toutes les données de ce navigateur ?'))&&confirm(t('Vraiment ? Cette action est irréversible.'))){[KEY,BAK,BAKD,'cap360_sync'].forEach(k=>localStorage.removeItem(k));CK=null;LOCKED=false;S=empty();render()}}}

function form(title,body,submit){$('#form').innerHTML='';let box=document.createElement('div');box.className='card form';box.innerHTML=`<div class="head"><h2>${esc(title)}</h2><button class="btn alt sm" id="close">${t('Fermer')}</button></div>${body}`;$('#form').prepend(box);$('#close').onclick=()=>box.remove();box.querySelector('form').onsubmit=e=>{e.preventDefault();submit();save();render();msg(t('Enregistré.'))};box.scrollIntoView({behavior:'smooth'})}
function now(){return new Date().toLocaleString(LOC())}
function find(k,i){return S[k].find(x=>x.id===i)}

function journalForm(j){j=j||{};form(t(j.id?'Modifier l’entrée':'Nouvelle entrée'),`<form class="fields"><div class="field"><label>${t('Titre')}</label><input id="jt" required value="${esc(j.title)}"></div><div class="field"><label>${t('Humeur')}</label><select id="jm">${opts(['Non précisée','Bien','Neutre','Fatigué','Stressé','Triste','En colère'],j.mood)}</select></div><div class="field full"><label>${t('Mon entrée')}</label><textarea id="jb" required>${esc(j.body)}</textarea></div><div class="field full"><button class="btn">${t('Enregistrer')}</button></div></form>`,()=>{let v={title:$('#jt').value,mood:$('#jm').value,body:$('#jb').value};if(j.id)Object.assign(find('journal',j.id),v,{edited:now()});else S.journal.push({id:id(),date:now(),...v})})}

function goalForm(g){g=g||{};form(t(g.id?'Modifier l’objectif':'Ajouter un objectif'),`<form class="fields"><div class="field full"><label>${t('Objectif / prochaine action')}</label><input id="gt" required value="${esc(g.title)}"></div><div class="field"><label>${t('Horizon')}</label><select id="gh">${opts(['90 jours','1 an','3 ans','10 ans'],g.horizon)}</select></div><div class="field"><label>${t('Échéance (facultatif)')}</label><input id="gd" type="date" value="${esc(g.due)}"></div><div class="field full"><label>${t('Domaine concerné (facultatif)')}</label><select id="gdo"><option value="">${t('Aucun')}</option>${D.map(o=>`<option value="${esc(o)}"${o===g.domain?' selected':''}>${esc(dn(o))}</option>`).join('')}</select></div><div class="field full"><button class="btn">${t(g.id?'Enregistrer':'Ajouter')}</button></div></form>`,()=>{let v={title:$('#gt').value,horizon:$('#gh').value,due:$('#gd').value,domain:$('#gdo').value};if(g.id)Object.assign(find('goals',g.id),v);else S.goals.push({id:id(),...v,done:false})})}

function eventForm(e){e=e||{};form(t(e.id?'Modifier l’événement':'Nouvel événement'),`<form class="fields"><div class="field"><label>${t('Date')}</label><input id="ed" type="date" value="${esc(e.date||today())}" required></div><div class="field"><label>${t('Heure')}</label><input id="et" type="time" value="${esc(e.time)}"></div><div class="field full"><label>${t('Contexte')}</label><input id="ec" value="${esc(e.context)}"></div><div class="field full"><label>${t('Faits / propos exacts')}</label><textarea id="ef" required>${esc(e.facts)}</textarea></div><div class="field"><label>${t('Enfants présentes ?')}</label><select id="ech">${opts(['Non','Oui','Non précisé'],e.children)}</select></div><div class="field"><label>${t('Preuve / témoin')}</label><input id="ep" value="${esc(e.proof)}"></div><div class="field full"><label>${t('Ma réaction')}</label><textarea id="er">${esc(e.reaction)}</textarea></div><div class="field full"><label>${t('Conséquence / suite')}</label><textarea id="eco">${esc(e.consequence)}</textarea></div><div class="field full"><button class="btn">${t('Enregistrer')}</button></div></form>`,()=>{let v={date:$('#ed').value,time:$('#et').value,context:$('#ec').value,facts:$('#ef').value,children:$('#ech').value,proof:$('#ep').value,reaction:$('#er').value,consequence:$('#eco').value};if(e.id)Object.assign(find('events',e.id),v,{edited:now()});else S.events.push({id:id(),...v})})}

function bind(){
if(window.Sync)Sync.bind();
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>nav(b.dataset.go));
bindPerso();
document.querySelectorAll('[data-toggle]').forEach(b=>b.onchange=()=>{let g=find('goals',b.dataset.toggle);if(g)g.done=b.checked;save();render()});
document.querySelectorAll('[data-domain]').forEach(b=>b.onclick=()=>domainForm(+b.dataset.domain));
document.querySelectorAll('[data-sex]').forEach(b=>b.onclick=()=>setFam({sex:fam().sex===b.dataset.sex?undefined:b.dataset.sex}));
document.querySelectorAll('[data-ptn]').forEach(b=>b.onclick=()=>{let f=fam(),cur=f.ptn||({m:'woman',f:'man'}[f.sex])||'neutral',nx={woman:'man',man:'neutral',neutral:'woman'}[cur];setFam({ptn:nx===({m:'woman',f:'man'}[f.sex]||'neutral')?undefined:nx})});
document.querySelectorAll('[data-rel]').forEach(b=>b.onclick=()=>setFam({rel:fam().rel===b.dataset.rel?undefined:b.dataset.rel}));
document.querySelectorAll('[data-cnt]').forEach(b=>b.onclick=()=>{let [k,d]=b.dataset.cnt.split(':');setFam({[k]:Math.max(0,Math.min(12,(fam()[k]||0)+ +d))})});
document.querySelectorAll('[data-flag]').forEach(b=>b.onchange=()=>setFam({[b.dataset.flag]:b.checked}));
document.querySelectorAll('[data-famok]').forEach(b=>b.onclick=()=>{kidsAsk=false;setFam({done:true})});
document.querySelectorAll('[data-kidsedit]').forEach(b=>b.onclick=e=>{e.preventDefault();nav('situation')});
document.querySelectorAll('[data-del]').forEach(b=>b.onclick=ev=>{ev.preventDefault();let [k,i]=b.dataset.del.split(':');if(confirm(t('Supprimer cet élément ?'))){S[k]=S[k].filter(x=>x.id!==i);save();render()}});
document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=ev=>{ev.preventDefault();let [k,i]=b.dataset.edit.split(':'),x=find(k,i);if(!x)return;({journal:journalForm,goals:goalForm,events:eventForm})[k](x)});
if($('#addJ'))$('#addJ').onclick=()=>journalForm();
if($('#addG'))$('#addG').onclick=()=>goalForm();
if($('#addE'))$('#addE').onclick=()=>eventForm();
if($('#export'))$('#export').onclick=async()=>{await save();let enc=!!CK,body=enc?localStorage.getItem(KEY):JSON.stringify(S,null,2),a=document.createElement('a'),u=URL.createObjectURL(new Blob([body],{type:'application/json'}));a.href=u;a.download=`compass-horizon-sauvegarde${enc?'-chiffree':''}-${today()}.json`;a.click();URL.revokeObjectURL(u)};
if($('#import'))$('#import').onclick=()=>{let f=$('#file').files[0];if(!f)return msg(t('Choisis un fichier JSON.'));let r=new FileReader();r.onload=async()=>{let x,key=null,salt=null;try{x=JSON.parse(r.result)}catch{return msg(t('Fichier invalide.'))}
if(isSealed(x)){if(!CRYPTO)return msg(t('Sauvegarde chiffrée : ouvre l’application en https ou localhost.'));let p=$('#fpass').value;if(!p)return msg(t('Cette sauvegarde est chiffrée : saisis son code.'));try{let u=await unseal(x,p);x=u.obj;key=u.key;salt=u.salt}catch{return msg(t('Code de la sauvegarde incorrect.'))}}
if(!x||typeof x.domains!=='object'||!Array.isArray(x.goals)||!Array.isArray(x.journal)||!Array.isArray(x.events))return msg(t('Fichier invalide.'));
if(!confirm(t('Remplacer les données actuelles ? Elles seront mises de côté pour pouvoir annuler.')))return;
await save();localStorage.setItem(BAK,localStorage.getItem(KEY)||'');localStorage.setItem(BAKD,now());
if(key&&!CK){CK=key;CSALT=salt} // une sauvegarde chiffrée active la protection avec son propre code
S={...empty(),...x};await save();render();msg(t('Sauvegarde restaurée.')+(key&&CK===key?t(' Protection activée avec le code de la sauvegarde.'):''))};r.readAsText(f)};
if($('#undoImport'))$('#undoImport').onclick=()=>{if(!confirm(t('Revenir aux données d’avant le dernier import ? Ce qui a été saisi depuis sera perdu.')))return;let raw=localStorage.getItem(BAK);if(raw)localStorage.setItem(KEY,raw);else localStorage.removeItem(KEY);localStorage.removeItem(BAK);localStorage.removeItem(BAKD);location.reload()};
if($('#lockOn'))$('#lockOn').onsubmit=async e=>{e.preventDefault();if($('#p1').value!==$('#p2').value)return msg(t('Les deux codes ne correspondent pas.'));if(!confirm(t('Activer la protection ? Sans ce code, tes données seront irrécupérables.')))return;await enableLock($('#p1').value);render();msg(t('Protection activée.'))};
if($('#lockChange'))$('#lockChange').onsubmit=async e=>{e.preventDefault();if($('#p1').value!==$('#p2').value)return msg(t('Les deux codes ne correspondent pas.'));await enableLock($('#p1').value);render();msg(t('Code modifié.'))};
if($('#lockNow'))$('#lockNow').onclick=()=>lockNow();
if($('#lockOff'))$('#lockOff').onclick=async()=>{if(window.Sync&&Sync.on())return msg(t('Déconnecte d’abord la synchronisation : elle exige le chiffrement.'));if(!confirm(t('Désactiver la protection ? Tes données seront de nouveau stockées en clair.')))return;CK=null;CSALT=null;CP=null;await save();render();msg(t('Protection désactivée.'))};
if($('#reset'))$('#reset').onclick=()=>{if(confirm(t('Effacer toutes les données de ce navigateur ?'))){[KEY,BAK,BAKD,'cap360_sync'].forEach(k=>localStorage.removeItem(k));CK=null;CSALT=null;S=empty();render()}}}

function domainForm(i){let d=D[i],x=S.domains[d]||{},sc=rated(d)?x.score:5,im=x.importance??5;form(t('Évaluer : {0}',dn(d)),`<form class="fields"><div class="field"><label>${t('Satisfaction /10')} <output id="sv">${sc}</output></label><input id="sc" type="range" min="0" max="10" value="${sc}"></div><div class="field"><label>${t('Importance /10')} <output id="iv">${im}</output></label><input id="im" type="range" min="0" max="10" value="${im}"></div><div class="field full"><label>${t('Mon constat')}</label><textarea id="dn">${esc(x.note||'')}</textarea></div><div class="field full"><label>${t('Ce que je voudrais voir évoluer')}</label><textarea id="dd">${esc(x.desired||'')}</textarea></div><div class="field full"><button class="btn">${t('Enregistrer l’évaluation')}</button></div></form>`,()=>S.domains[d]={score:+$('#sc').value,importance:+$('#im').value,note:$('#dn').value,desired:$('#dd').value});let sco=()=>{let v=+$('#sc').value,c=scol(v);$('#sv').textContent=v;$('#sv').style.color=c;$('#sc').style.accentColor=c};sco();$('#sc').oninput=sco;$('#im').oninput=()=>$('#iv').textContent=$('#im').value}

document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>nav(b.dataset.page));
$('#menu').onclick=()=>$('#side').classList.toggle('open');
function shellDate(){$('#date').textContent=new Date().toLocaleDateString(LOC(),{day:'numeric',month:'short',year:'numeric'})}
const _applyStatic=applyStatic;applyStatic=function(){_applyStatic();shellDate()};
if('serviceWorker'in navigator&&location.protocol!=='file:')addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
setLang(LANG);S=load();pickBg();applyBg();render();matchMedia('(max-width:620px)').addEventListener('change',applyBg);addEventListener('resize',()=>{clearTimeout(window._bgr);window._bgr=setTimeout(applyBg,150)});
