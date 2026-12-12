/* DELTA OPPORTUNITIES — extension 4 : sonnerie des messages, parcours d'approbation de l'inscription avec montant d'abonnement fixé par le super administrateur. */
(function(){
const api1=api,T=(f,e)=>L(f,e),H=s=>esc(s);
/* sonnerie à la réception d'un message */
let ac=null,lastRing=0,prev=null,prevU=null;
const unlock=()=>{try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();if(ac.state=="suspended")ac.resume()}catch(e){}};
["pointerdown","keydown","touchstart"].forEach(ev=>addEventListener(ev,unlock,{passive:true}));
window.xRing=()=>{if(!ac||Date.now()-lastRing<3000)return;lastRing=Date.now();[[880,0],[660,.18],[880,.36],[660,.54],[880,.95],[660,1.13],[880,1.31],[660,1.49]].forEach(x=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+x[1];o.type="sine";o.frequency.value=x[0];g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.3,t+.02);g.gain.linearRampToValueAtTime(0,t+.16);o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+.18)});if(navigator.vibrate)navigator.vibrate([200,100,200])};
setInterval(async()=>{if(typeof U=="undefined"||!U){prev=null;prevU=null;return}if(prevU!==U.id){prev=null;prevU=U.id}try{const r=await api1("xUnread");if(prev!==null&&r.n>prev)xRing();prev=r.n}catch(e){}},12000);
if(navigator.serviceWorker)navigator.serviceWorker.addEventListener("message",e=>{if(e.data&&e.data.ring)xRing()});
/* inscription : plus de paiement à l'inscription */
setInterval(()=>{const e=document.getElementById("paymentState");if(e){const c=e.closest(".card");if(c)c.style.display="none"}const m=document.getElementById("rmethod");if(m){m.style.display="none";const l=m.previousElementSibling;if(l&&l.tagName=="LABEL")l.style.display="none"}},400);
/* fenêtres */
const modal=h=>{const o=document.createElement("div");o.className="modal";o.innerHTML='<div>'+h+'</div>';document.body.appendChild(o);return o};
const toast=t=>{const d=document.createElement("div");d.textContent=t;d.style.cssText="position:fixed;top:14px;left:50%;transform:translateX(-50%);background:#101a68;color:#fff;padding:12px 18px;border-radius:12px;z-index:99999;font-weight:600;box-shadow:0 6px 20px #0004";document.body.appendChild(d);setTimeout(()=>d.remove(),5000)};
/* parcours d'approbation : félicitations → vérification → numéro, e-mail, mot de passe */
const approval=(d,ap)=>{const m=modal('<h2>🎉 '+T("Félicitations !","Congratulations!")+'</h2><p>'+T("Votre demande a été approuvée.","Your request has been approved.")+'</p><p>'+T("Montant de votre abonnement : ","Your subscription amount: ")+'<b style="font-size:22px">'+Number(ap.amount||0).toLocaleString("fr-FR")+' FCFA</b></p>'+'<div id="apfx" class="mu"></div>'+(ap.methods&&ap.methods.length?'<p>'+T("Moyens de paiement : ","Payment methods: ")+'<select id="apm">'+ap.methods.map(x=>'<option>'+H(x.method)+'</option>').join("")+'</select><br><b id="apn"></b></p>':"")+'<button class="p" id="apok">OK</button>');
 if(window.xFxLine)xFxLine(ap.amount,ap.country).then(t=>{const e=m.querySelector("#apfx");if(e)e.textContent=t}).catch(()=>{});
 const sl=m.querySelector("#apm");if(sl){const up=()=>{const x=ap.methods[sl.selectedIndex];m.querySelector("#apn").textContent=x.number+(x.holder?" — "+x.holder:"")};sl.onchange=up;up()}
 m.querySelector("#apok").onclick=async()=>{m.innerHTML='<div><h3>'+T("Vérification de la création de votre compte…","Checking your account creation…")+'</h3><div id="apl"></div></div>';
  try{const r=await api1("approvalAck",{phone:d.email||d.phone,password:d.password,role:(typeof selRole!="undefined"&&selRole!==null&&ROLES[selRole])?ROLES[selRole][0]:""}),SP={candidate:"Candidat",org:"Organisation",company:"Entreprise",trainer:"Formateur",evaluator:"Évaluateur",admin:"Administrateur"},L2=[T("Demande approuvée","Request approved"),T("Compte créé : ","Account created: ")+r.name,T("Espace prêt : ","Space ready: ")+(SP[r.acct]||r.acct),T("Abonnement défini : ","Subscription set: ")+Number(r.amount||0).toLocaleString("fr-FR")+" FCFA",r.status=="active"?T("Compte actif","Account active"):T("Compte en attente","Account pending")];
   let i=0;const iv=setInterval(()=>{const l=m.querySelector("#apl");if(!l){clearInterval(iv);return}if(i<L2.length){l.innerHTML+='<div>✅ '+H(L2[i])+'</div>';i++}else{clearInterval(iv);l.innerHTML+='<p><button class="p" id="apnext">'+T("Continuer","Continue")+'</button></p>';m.querySelector("#apnext").onclick=()=>final(m,d)}},650)}
  catch(e){m.innerHTML='<div><div class="err">'+H(e.message)+'</div><button class="s" onclick="this.closest(\'.modal\').remove()">'+T("Fermer","Close")+'</button></div>'}}};
const final=(m,d)=>{m.innerHTML='<div><h3>'+T("Connexion à votre espace","Sign in to your space")+'</h3><label>'+T("Numéro de téléphone","Phone number")+'</label><input id="fpn" type="tel" value="'+H(d.email||d.phone||"")+'"><label>E-mail</label><input id="fem" type="email" autocomplete="off" placeholder="nom@exemple.com"><label>'+T("Mot de passe","Password")+'</label><input id="fpw" type="password" autocomplete="off"><div class="err" id="ferr"></div><p class="mu">'+T("Votre géolocalisation doit être activée ; sinon le système vous demandera de l’activer.","Your location must be enabled; otherwise you will be asked to enable it.")+'</p><button class="p" id="fgo">'+T("Se connecter","Sign in")+'</button></div>';
 m.querySelector("#fgo").onclick=()=>{const p=m.querySelector("#fpn").value.trim(),e=m.querySelector("#fem").value.trim(),w=m.querySelector("#fpw").value;if(!p||!w||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)){m.querySelector("#ferr").textContent=T("Numéro, e-mail valide et mot de passe obligatoires.","Phone, valid e-mail and password are required.");return}
  m.remove();$("em").value=p;$("pw").value=w;window.__newEmail=e;doLogin();setTimeout(()=>{window.__newEmail=null},15000)}};
window.api=async function(a,d){
 if(a=="decideAccountRequest"&&d&&d.decision=="accept"){const x=prompt(T("Montant de l’abonnement demandé à cet utilisateur (FCFA) :","Subscription amount for this user (FCFA):"),"500");if(x===null)throw new Error(T("Acceptation annulée.","Acceptance cancelled."));const n=parseInt(String(x).replace(/\s/g,""),10);if(!(n>=0))throw new Error(T("Montant invalide.","Invalid amount."));d=Object.assign({},d,{amount:n})}
 if(a=="login"){if(window.__newEmail)d=Object.assign({newEmail:window.__newEmail},d);const r=await api1(a,d);if(r&&r.approval){approval(d,r.approval);throw new Error(T("Votre demande est approuvée : suivez les étapes affichées.","Your request is approved: follow the steps shown."))}return r}
 return api1(a,d)};
/* bienvenue après connexion */
const al=window.afterLogin;window.afterLogin=function(){if(typeof al=="function")al.apply(this,arguments);if(U&&U.name)toast(T("Bienvenue, ","Welcome, ")+U.name+" 👋")};
if(typeof render=="function")render();
})();
