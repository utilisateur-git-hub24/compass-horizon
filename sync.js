// Compass Horizon — synchronisation V2 (Supabase), chiffrée de bout en bout.
// Le serveur ne reçoit que le bloc déjà chiffré par le code de protection ({enc:1,salt,iv,data}).
// Ni Supabase ni personne d'autre ne peut lire les données sans ce code.
// Table attendue : voir supabase-setup.sql.
(()=>{
const CFG=window.CH_CONFIG||{},URL_=(CFG.supabaseUrl||'').replace(/\/$/,''),AK=CFG.supabaseAnonKey||'',MK='cap360_sync';
let busy=false,timer=null,status='',recovery=null;
const meta=()=>{try{return JSON.parse(localStorage.getItem(MK)||'null')}catch{return null}};
const setMeta=m=>m?localStorage.setItem(MK,JSON.stringify(m)):localStorage.removeItem(MK);
const upd=p=>{let m=meta();if(m)setMeta({...m,...p})};
const configured=()=>!!(URL_&&AK);
const on=()=>configured()&&!!meta()?.refresh_token;
const hasLocal=()=>S.journal.length+S.goals.length+S.events.length+Object.keys(S.domains).length>0;
const appUrl=()=>location.origin+location.pathname;

// Messages d'erreur du serveur, traduits en français (puis en anglais via t()).
const ERR={invalid_credentials:'E-mail ou mot de passe incorrect.',invalid_grant:'E-mail ou mot de passe incorrect.',email_not_confirmed:'Ton adresse e-mail n’est pas encore confirmée : clique sur le lien reçu par e-mail (pense à regarder dans les courriers indésirables).',user_already_exists:'Un compte existe déjà avec cette adresse : utilise « Se connecter ».',email_exists:'Un compte existe déjà avec cette adresse : utilise « Se connecter ».',weak_password:'Mot de passe trop faible : 8 caractères minimum.',same_password:'Le nouveau mot de passe doit être différent de l’ancien.',email_address_invalid:'Adresse e-mail invalide.',validation_failed:'Adresse e-mail ou mot de passe invalide.',over_email_send_rate_limit:'Trop d’e-mails envoyés : le service gratuit limite les envois. Réessaie dans une heure.',over_request_rate_limit:'Trop de tentatives : patiente quelques minutes puis réessaie.',signup_disabled:'Les inscriptions sont fermées pour le moment.',user_banned:'Ce compte est bloqué.',otp_expired:'Le lien a expiré ou a déjà servi : redemande « Mot de passe oublié ».',session_not_found:'Ta session a expiré : reconnecte-toi.',refresh_token_not_found:'Ta session a expiré : reconnecte-toi.'};
const ERR_TXT=[[/invalid login credentials/i,'invalid_credentials'],[/email not confirmed/i,'email_not_confirmed'],[/already registered|already exists/i,'user_already_exists'],[/password should be|weak/i,'weak_password'],[/rate limit/i,'over_request_rate_limit'],[/invalid.*email|email.*invalid/i,'email_address_invalid'],[/refresh token/i,'refresh_token_not_found']];
function frErr(j,st){let c=j?.error_code||j?.code,raw=j?.msg||j?.error_description||j?.message||'';
  if(!(typeof c==='string'&&ERR[c])){c=(ERR_TXT.find(([re])=>re.test(raw))||[])[1]}
  if(c&&ERR[c])return ERR[c];if(st===429)return ERR.over_request_rate_limit;
  if(j?.code==='42501')return 'Accès refusé à la table de sauvegarde : il manque les droits dans Supabase (lignes « grant » du fichier supabase-setup.sql).';
  return 'Le serveur a refusé la demande (erreur {0}). Réessaie dans un instant.'.replace('{0}',st)+(raw?' ['+raw+']':'')}
async function api(path,opt={},auth=true,token){
  let h={apikey:AK,'Content-Type':'application/json',...(opt.headers||{})};
  if(token)h.Authorization='Bearer '+token;else if(auth){await fresh();h.Authorization='Bearer '+meta().access_token}
  let r;try{r=await fetch(URL_+path,{...opt,headers:h})}catch{throw Object.assign(new Error('Pas de connexion au serveur : vérifie ta connexion Internet.'),{status:0})}
  let tx=await r.text(),j=null;try{j=tx?JSON.parse(tx):null}catch{}
  if(!r.ok){let e=new Error(frErr(j,r.status));e.status=r.status;e.code=j?.error_code||j?.code;throw e}
  return j}
function keepSession(j){let m=meta()||{};setMeta({...m,email:j.user?.email||m.email,user_id:j.user?.id||m.user_id,access_token:j.access_token,refresh_token:j.refresh_token,expires_at:Date.now()+((+j.expires_in||3600)-60)*1000,rev:m.rev||0,dirty:m.dirty||false})}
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
    else{busy=false;return pull()} // un autre appareil a écrit entre-temps
  }catch(e){status=navigator.onLine?t('Échec : {0}',t(e.message)):'Hors ligne : envoi au retour du réseau'}
  busy=false;refreshCard()}

// Récupère la version du serveur (appelé au déverrouillage, puis à la demande).
async function pull(){
  if(!on()||busy)return;busy=true;
  try{
    let m=meta(),r=await remote();
    if(!r){busy=false;if(CK){upd({dirty:true});return push(true)}status='Rien sur le serveur pour l’instant';return refreshCard()}
    if(r.rev===m.rev){busy=false;status='À jour';if(m.dirty)return push();return refreshCard()}
    if(r.rev<m.rev){upd({rev:r.rev,dirty:true});busy=false;return push()}
    if(LOCKED){localStorage.setItem(KEY,JSON.stringify(r.blob));upd({rev:r.rev,dirty:false,last:now()});busy=false;status='Récupéré';return render()}
    let u;try{u=await unseal(r.blob,CP)}catch{busy=false;status='Le code de protection est différent sur un autre appareil : utilise le même code partout.';msg(t(status));return refreshCard()}
    if(m.dirty&&hasLocal()&&!(await askConflict())){upd({rev:r.rev});busy=false;return push(true)}
    if(hasLocal()){localStorage.setItem(BAK,localStorage.getItem(KEY)||'');localStorage.setItem(BAKD,now()+' (synchro)')}
    localStorage.setItem(KEY,JSON.stringify(r.blob));CK=u.key;CSALT=u.salt;S={...empty(),...u.obj};
    upd({rev:r.rev,dirty:false,last:now()});status='Récupéré depuis un autre appareil';busy=false;render();msg(t(status))
  }catch(e){busy=false;status=navigator.onLine?t('Échec : {0}',t(e.message)):'Hors ligne';refreshCard()}}

// Étapes communes après une connexion (mot de passe, lien de confirmation ou de réinitialisation).
async function afterLogin(j,okMsg){
  // Données d'un autre compte sur cet appareil : on les met de côté au lieu de les mélanger.
  let owner=localStorage.getItem('ch_owner'),uid=j.user?.id;
  if(owner&&uid&&owner!==uid&&localStorage.getItem(KEY)){localStorage.setItem(KEY+'_compte_'+owner,localStorage.getItem(KEY));localStorage.removeItem(KEY);CK=null;CSALT=null;CP=null;LOCKED=false;S=empty()}
  if(uid)localStorage.setItem('ch_owner',uid);
  if(owner&&uid&&owner!==uid&&localStorage.getItem(KEY+'_compte_'+uid)&&!localStorage.getItem(KEY)){localStorage.setItem(KEY,localStorage.getItem(KEY+'_compte_'+uid));localStorage.removeItem(KEY+'_compte_'+uid);S=load()}
  setMeta(null);keepSession(j);upd({dirty:hasLocal()});
  if(!CK){
    let r=await remote();
    if(r&&!hasLocal()){localStorage.setItem(KEY,JSON.stringify(r.blob));upd({rev:r.rev,dirty:false,last:now()});LOCKED=true;render();return msg(t('Connecté. Saisis ton code de protection pour ouvrir tes données.'))}
    status=r?'Active la protection avec le même code que sur ton autre appareil, puis synchronise.':'Active la protection par code pour démarrer la synchronisation.';render();return msg(t(status))}
  if(!LOCKED)await pull();render();msg(t(okMsg||'Connecté.'))}
async function login(email,password,signup){
  let j=await api(signup?'/auth/v1/signup?redirect_to='+encodeURIComponent(appUrl()):'/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password})},false);
  if(!j.access_token)return msg(t('Compte créé : confirme ton adresse e-mail grâce au lien reçu, puis connecte-toi.'));
  await afterLogin(j)}
async function logout(){try{await api('/auth/v1/logout',{method:'POST'})}catch{}setMeta(null);status='';render();msg(t('Déconnecté. Tes données restent sur cet appareil.'))}
async function forgot(email){
  if(!email)return msg(t('Saisis d’abord ton e-mail.'));
  try{await api('/auth/v1/recover?redirect_to='+encodeURIComponent(appUrl()),{method:'POST',body:JSON.stringify({email})},false)}catch(e){if(e.status===429)return msg(t('Trop d’e-mails envoyés : le service gratuit limite les envois. Réessaie dans une heure.'));return msg(t('Échec : {0}',t(e.message)))}
  msg(t('Si un compte existe pour cette adresse, un e-mail de réinitialisation vient d’être envoyé.'))}

async function changeEmail(email){
  await api('/auth/v1/user?redirect_to='+encodeURIComponent(appUrl()),{method:'PUT',body:JSON.stringify({email})});
  status='E-mail de confirmation envoyé. Clique sur le lien reçu pour valider ta nouvelle adresse (ton ancienne adresse peut aussi recevoir un lien à confirmer).';refreshCard();msg(t('E-mail de confirmation envoyé.'))}

// Retour depuis un lien reçu par e-mail : #access_token=…&type=recovery|signup
async function fromEmailLink(){
  let h=new URLSearchParams(location.hash.slice(1));
  if(h.get('error_description')){history.replaceState(null,'',appUrl());return msg(t('Le lien a expiré ou a déjà servi : redemande « Mot de passe oublié ».'))}
  if(h.get('message')&&!h.get('access_token')){history.replaceState(null,'',appUrl());return msg(t('Lien accepté. Confirme maintenant le lien envoyé à ton autre adresse e-mail.'))}
  let at=h.get('access_token');if(!at||!configured())return;
  history.replaceState(null,'',appUrl());
  let j={access_token:at,refresh_token:h.get('refresh_token'),expires_in:h.get('expires_in')};
  try{j.user=await api('/auth/v1/user',{},false,at)}catch{return msg(t('Le lien a expiré ou a déjà servi : redemande « Mot de passe oublié ».'))}
  if(h.get('type')==='recovery'||h.get('type')==='invite'){recovery=j;return showRecovery(h.get('type')==='invite')}
  if(h.get('type')==='email_change'&&on()){keepSession(j);status='';refreshCard();return msg(t('Adresse e-mail modifiée : {0}',j.user.email))}
  await afterLogin(j,'Adresse e-mail confirmée, tu es connecté.')}
// Choix clair quand la version en ligne et celle de cet appareil diffèrent. Renvoie true pour charger la version en ligne.
function askConflict(){return new Promise(res=>{let o=document.createElement('div');o.id='overlay';
  o.innerHTML=`<div class="card lock"><h2>⚖ ${t('Deux versions différentes')}</h2><p class="muted">${t('Tes données en ligne ne sont pas les mêmes que celles de cet appareil. Laquelle veux-tu garder ?')}</p>
  <div class="actions" style="flex-direction:column;align-items:stretch"><button class="btn" id="cfLocal">${t('Garder la version de cet appareil')}</button><small class="muted">${t('À choisir si tes dernières modifications ont été faites ici. Elle remplace la version en ligne.')}</small>
  <button class="btn alt" id="cfRemote" style="margin-top:10px">${t('Charger la version en ligne')}</button><small class="muted">${t('À choisir si tes dernières modifications ont été faites sur un autre appareil. La version de cet appareil est mise de côté : tu pourras revenir en arrière.')}</small></div></div>`;
  document.body.appendChild(o);$('#cfLocal').onclick=()=>{o.remove();res(false)};$('#cfRemote').onclick=()=>{o.remove();res(true)}})}
function showRecovery(invite){
  let o=document.createElement('div');o.id='overlay';o.innerHTML=`<div class="card lock"><h2>${invite?'👋 '+t('Bienvenue ! Choisis ton mot de passe'):'🔑 '+t('Choisis un nouveau mot de passe')}</h2><p class="muted">${esc(t('Pour le compte {0}. Ton code de protection, lui, ne change pas.',recovery.user.email))}</p><form class="fields" id="recF"><input class="sr" type="email" name="email" autocomplete="username" value="${esc(recovery.user.email||'')}" readonly tabindex="-1" aria-hidden="true"><div class="field full"><label>${t('Nouveau mot de passe (8 caractères minimum)')}</label>${pw('rp1','minlength="8" required autocomplete="new-password"')}</div><div class="field full"><label>${t('Confirmer')}</label>${pw('rp2','minlength="8" required autocomplete="new-password"')}</div><div class="field full actions"><button class="btn">${t('Enregistrer')}</button><button type="button" class="btn alt" id="recX">${t('Annuler')}</button></div></form></div>`;
  document.body.appendChild(o);
  $('#recX').onclick=()=>{o.remove();recovery=null};
  $('#recF').onsubmit=async e=>{e.preventDefault();if($('#rp1').value!==$('#rp2').value)return msg(t('Les deux mots de passe ne correspondent pas.'));
    try{await api('/auth/v1/user',{method:'PUT',body:JSON.stringify({password:$('#rp1').value})},false,recovery.access_token);o.remove();let j=recovery;recovery=null;await afterLogin(j,invite?'Bienvenue ! Ton compte est prêt.':'Mot de passe modifié, tu es connecté.')}
    catch(x){msg(t('Échec : {0}',t(x.message)))}}}

function card(){
  if(!configured())return `<div class="card"><h2>${t('Compte & synchronisation')}</h2><p class="muted">${t('Pas encore configurée : renseigne l’adresse et la clé de ton projet Supabase dans config.js.')}</p></div>`;
  let m=meta(),st=status?`<p class="muted small">${esc(t(status))}</p>`:'';
  if(!on())return `<div class="card"><h2>${t('Compte & synchronisation')}</h2><p class="muted">${t('Retrouve tes données sur PC et téléphone. Elles sont envoyées chiffrées par ton code de protection : le serveur ne peut pas les lire. Utilise le même code sur tous tes appareils.')}</p><form class="fields" id="syncF"><div class="field full"><label>${t('E-mail du compte')}</label><input id="se" name="email" type="email" required autocomplete="username"></div><div class="field full"><label>${t('Mot de passe du compte (différent de ton code de protection)')}</label>${pw('sp','minlength="8" required name="password" autocomplete="current-password"')}</div><div class="field full actions"><button class="btn" data-mode="in">${t('Se connecter')}</button><button class="btn alt" data-mode="up">${t('Créer un compte')}</button></div></form><p class="err" id="syncErr" role="alert"></p><p class="small"><a href="#" id="forgot">${t('Mot de passe oublié ?')}</a></p>${st}</div>`;
  return `<div class="card" id="syncCard"><h2>${t('Compte & synchronisation ☁')}</h2><p class="muted">${esc(t('Connecté : {0}',m.email))}<br>${esc(t('Dernière synchro : {0}',m.last||t('jamais')))}${m.dirty?t(' · modifications en attente'):''}</p>${st}<div class="actions"><button class="btn" id="syncNow"${CK?'':' disabled'}>${t('⟳ Synchroniser maintenant')}</button><button class="btn alt" id="syncOut">${t('Se déconnecter')}</button></div><details class="more"><summary>${t('Changer d’adresse e-mail')}</summary><form class="fields" id="mailF"><div class="field full"><label>${t('Nouvelle adresse e-mail')}</label><input id="ne" type="email" required autocomplete="email"></div><div class="field full"><button class="btn alt">${t('Envoyer le lien de confirmation')}</button></div></form><p class="muted small">${t('Tes données et ton code de protection ne changent pas.')}</p></details></div>`}
function refreshCard(){if(page==='settings'&&!LOCKED)render()}
function bind(){
  let f=$('#syncF');if(f){let mode='in';f.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>mode=b.dataset.mode);f.onsubmit=async e=>{e.preventDefault();let er=$('#syncErr');er.textContent='';try{await login($('#se').value.trim(),$('#sp').value,mode==='up')}catch(x){let m=x.status===429&&mode==='up'?t('Trop d’e-mails envoyés : le service gratuit limite les envois. Réessaie dans une heure.'):t(x.message);if($('#syncErr'))$('#syncErr').textContent=m;msg(m,true)}}}
  if($('#forgot'))$('#forgot').onclick=e=>{e.preventDefault();forgot($('#se').value.trim())};
  if($('#syncNow'))$('#syncNow').onclick=()=>pull();
  if($('#mailF'))$('#mailF').onsubmit=async e=>{e.preventDefault();let v=$('#ne').value.trim();if(v.toLowerCase()===(meta()?.email||'').toLowerCase())return msg(t('C’est déjà ton adresse actuelle.'));try{await changeEmail(v)}catch(x){msg(x.status===429?t('Trop d’e-mails envoyés : le service gratuit limite les envois. Réessaie dans une heure.'):t('Échec : {0}',t(x.message)))}};
  // Confirmation demandée seulement s'il reste des modifications non sauvegardées en ligne.
  if($('#syncOut'))$('#syncOut').onclick=()=>{let m=meta()||{},unsaved=m.dirty||(!m.last&&hasLocal());
    if(!unsaved||confirm(t('Tes dernières modifications ne sont pas encore sauvegardées en ligne. Si tu te déconnectes maintenant, elles restent sur cet appareil mais n’iront pas sur tes autres appareils.\n\nOK : me déconnecter quand même.\nAnnuler : rester connecté (puis clique sur « Synchroniser maintenant »).')))logout()}}

addEventListener('online',()=>{if(on()&&!LOCKED)push()});
window.Sync={on,onSaved,pull,push,card,bind};
render();fromEmailLink();addEventListener('hashchange',fromEmailLink);
if(on()&&!LOCKED&&CK)pull();
})();
