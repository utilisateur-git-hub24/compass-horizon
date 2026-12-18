// Compass Horizon — synchronisation V2 (Supabase), chiffrée de bout en bout.
// Le serveur ne reçoit que le bloc déjà chiffré par le code de protection ({enc:1,salt,iv,data}).
// Ni Supabase ni personne d'autre ne peut lire les données sans ce code.
// Table attendue : voir supabase-setup.sql.
(()=>{
const CFG=window.CH_CONFIG||{},URL_=(CFG.supabaseUrl||'').replace(/\/$/,''),AK=CFG.supabaseAnonKey||'',MK='cap360_sync';
let busy=false,timer=null,status='';
const meta=()=>{try{return JSON.parse(localStorage.getItem(MK)||'null')}catch{return null}};
const setMeta=m=>m?localStorage.setItem(MK,JSON.stringify(m)):localStorage.removeItem(MK);
const upd=p=>{let m=meta();if(m)setMeta({...m,...p})};
const configured=()=>!!(URL_&&AK);
const on=()=>configured()&&!!meta()?.refresh_token;
const hasLocal=()=>S.journal.length+S.goals.length+S.events.length+Object.keys(S.domains).length>0;

async function api(path,opt={},auth=true){
  let h={apikey:AK,'Content-Type':'application/json',...(opt.headers||{})};
  if(auth){await fresh();h.Authorization='Bearer '+meta().access_token}
  let r=await fetch(URL_+path,{...opt,headers:h}),t=await r.text(),j=null;try{j=t?JSON.parse(t):null}catch{}
  if(!r.ok){let e=new Error(j?.msg||j?.error_description||j?.message||('Erreur '+r.status));e.status=r.status;throw e}
  return j}
function keepSession(j){let m=meta()||{};setMeta({...m,email:j.user?.email||m.email,user_id:j.user?.id||m.user_id,access_token:j.access_token,refresh_token:j.refresh_token,expires_at:Date.now()+((j.expires_in||3600)-60)*1000,rev:m.rev||0,dirty:m.dirty||false})}
async function fresh(){let m=meta();if(m&&m.expires_at>Date.now())return;let j=await api('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:m.refresh_token})},false);keepSession(j)}
async function remote(){let m=meta(),r=await api(`/rest/v1/vaults?select=blob,rev,updated_at&user_id=eq.${m.user_id}`);return r&&r[0]||null}

// Après chaque enregistrement chiffré local : on programme un envoi.
function onSaved(){if(!on())return;upd({dirty:true});clearTimeout(timer);timer=setTimeout(push,1500)}

async function push(force){
  if(!on()||busy||LOCKED)return;let m=meta();if(!m.dirty&&!force)return;
  let blob=readRaw();if(!isSealed(blob))return;busy=true;
  try{
    let r;
    if(!m.rev){r=await api('/rest/v1/vaults',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({user_id:m.user_id,blob,rev:1})}).catch(e=>{if(e.status===409)return [];throw e})}
    else r=await api(`/rest/v1/vaults?user_id=eq.${m.user_id}&rev=eq.${m.rev}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({blob,rev:m.rev+1,updated_at:new Date().toISOString()})});
    if(r&&r.length){upd({rev:r[0].rev,dirty:false,last:now()});status='À jour'}
    else{busy=false;return pull()} // quelqu'un (un autre appareil) a écrit entre-temps
  }catch(e){status=navigator.onLine?'Échec : '+e.message:'Hors ligne : envoi au retour du réseau'}
  busy=false;refreshCard()}

// Récupère la version du serveur (appelé au déverrouillage, puis à la demande).
async function pull(){
  if(!on()||busy)return;busy=true;
  try{
    let m=meta(),r=await remote();
    if(!r){busy=false;if(CK){upd({dirty:true});return push(true)}status='Rien sur le serveur pour l’instant';return refreshCard()}
    if(r.rev===m.rev){busy=false;status='À jour';if(m.dirty)return push();return refreshCard()}
    if(r.rev<m.rev){upd({rev:r.rev,dirty:true});busy=false;return push()}
    // Le serveur a une version plus récente.
    if(LOCKED){localStorage.setItem(KEY,JSON.stringify(r.blob));upd({rev:r.rev,dirty:false,last:now()});busy=false;status='Récupéré';return render()}
    let u;try{u=await unseal(r.blob,CP)}catch{busy=false;status='Le code de protection est différent sur un autre appareil : utilise le même code partout.';msg(status);return refreshCard()}
    if(m.dirty&&hasLocal()&&!confirm('Une version plus récente existe sur un autre appareil.\n\nOK : la charger (ta version actuelle est mise de côté, tu pourras revenir en arrière).\nAnnuler : garder la version de cet appareil et l’envoyer.')){upd({rev:r.rev});busy=false;return push(true)}
    if(hasLocal()){localStorage.setItem(BAK,localStorage.getItem(KEY)||'');localStorage.setItem(BAKD,now()+' (synchro)')}
    localStorage.setItem(KEY,JSON.stringify(r.blob));CK=u.key;CSALT=u.salt;S={...empty(),...u.obj};
    upd({rev:r.rev,dirty:false,last:now()});status='Récupéré depuis un autre appareil';busy=false;render();msg(status)
  }catch(e){busy=false;status=navigator.onLine?'Échec : '+e.message:'Hors ligne';refreshCard()}}

async function login(email,password,signup){
  let j=await api(signup?'/auth/v1/signup':'/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password})},false);
  if(!j.access_token)return msg('Compte créé : confirme ton adresse e-mail grâce au lien reçu, puis connecte-toi.');
  setMeta(null);keepSession(j);upd({dirty:hasLocal()});
  if(!CK){
    let r=await remote();
    if(r&&!hasLocal()){localStorage.setItem(KEY,JSON.stringify(r.blob));upd({rev:r.rev,dirty:false,last:now()});LOCKED=true;render();return msg('Connecté. Saisis ton code de protection pour ouvrir tes données.')}
    status=r?'Active la protection avec le même code que sur ton autre appareil, puis synchronise.':'Active la protection par code pour démarrer la synchronisation.';render();return msg(status)}
  await pull();render();msg('Connecté.')}
async function logout(){try{await api('/auth/v1/logout',{method:'POST'})}catch{}setMeta(null);status='';render();msg('Déconnecté. Tes données restent sur cet appareil.')}

function card(){
  if(!configured())return `<div class="card"><h2>Compte & synchronisation</h2><p class="muted">Pas encore configurée : renseigne l’adresse et la clé de ton projet Supabase dans <code>config.js</code>.</p></div>`;
  let m=meta();
  if(!on())return `<div class="card"><h2>Compte & synchronisation</h2><p class="muted">Retrouve tes données sur PC et téléphone. Elles sont envoyées <b>chiffrées par ton code de protection</b> : le serveur ne peut pas les lire. Utilise le même code sur tous tes appareils.</p><form class="fields" id="syncF"><div class="field full"><label>E-mail du compte</label><input id="se" type="email" required autocomplete="username"></div><div class="field full"><label>Mot de passe du compte (différent de ton code de protection)</label><input id="sp" type="password" minlength="8" required autocomplete="current-password"></div><div class="field full actions"><button class="btn" data-mode="in">Se connecter</button><button class="btn alt" data-mode="up">Créer un compte</button></div></form>${status?`<p class="muted small">${esc(status)}</p>`:''}</div>`;
  return `<div class="card" id="syncCard"><h2>Compte & synchronisation ☁</h2><p class="muted">Connecté : ${esc(m.email)}<br>Dernière synchro : ${esc(m.last||'jamais')}${m.dirty?' · modifications en attente':''}</p>${status?`<p class="muted small">${esc(status)}</p>`:''}<div class="actions"><button class="btn" id="syncNow"${CK?'':' disabled'}>⟳ Synchroniser maintenant</button><button class="btn alt" id="syncOut">Se déconnecter</button></div></div>`}
function refreshCard(){if(page==='settings'&&!LOCKED)render()}
function bind(){
  let f=$('#syncF');if(f){let mode='in';f.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>mode=b.dataset.mode);f.onsubmit=async e=>{e.preventDefault();try{await login($('#se').value.trim(),$('#sp').value,mode==='up')}catch(x){msg('Connexion impossible : '+x.message)}}}
  if($('#syncNow'))$('#syncNow').onclick=()=>pull();
  if($('#syncOut'))$('#syncOut').onclick=()=>{if(confirm('Se déconnecter ? Les données restent sur cet appareil.'))logout()}}

addEventListener('online',()=>{if(on()&&!LOCKED)push()});
window.Sync={on,onSaved,pull,push,card,bind};
if(on()&&!LOCKED&&CK)pull();
})();
