<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="description" content="Prototype de la marketplace BUSINESS CENTER">
<title>BUSINESS CENTER — Marketplace digitale</title>
<style>
:root{--bg:#080a10;--panel:#111621;--panel2:#171e2b;--gold:#d4af37;--blue:#087bff;--text:#f4f6fb;--muted:#a6afc0;--line:#293244;--green:#23c483}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 Inter,system-ui,Segoe UI,Arial,sans-serif}button,input,select,textarea{font:inherit}button{cursor:pointer;border:0}a{color:inherit;text-decoration:none}.wrap{max-width:1180px;margin:auto;padding:0 20px}
header{position:sticky;top:0;z-index:20;background:#080a10ed;backdrop-filter:blur(12px);border-bottom:1px solid var(--line)}.nav{height:72px;display:flex;align-items:center;justify-content:space-between;gap:15px}.brand{font-weight:900;letter-spacing:1.2px;color:var(--gold);font-size:20px}.brand span{color:#fff}.navlinks{display:flex;gap:17px;align-items:center}.navlinks a{color:var(--muted);font-size:14px}.navlinks a:hover{color:var(--gold)}.navright{display:flex;gap:8px;align-items:center}.select,.search{background:var(--panel);border:1px solid var(--line);color:var(--text);border-radius:10px;padding:10px}.btn{background:linear-gradient(120deg,var(--gold),#f3d978);color:#15120a;padding:11px 16px;border-radius:10px;font-weight:800}.btn.blue{background:var(--blue);color:white}.btn.ghost{background:transparent;color:var(--text);border:1px solid var(--line)}.btn.small{padding:8px 11px;font-size:13px}
.hero{padding:65px 0 45px;background:radial-gradient(ellipse at 80% 10%,#12386a66,transparent 40%),radial-gradient(ellipse at 10% 30%,#8d6c1c22,transparent 45%)}.eyebrow{color:var(--gold);font-size:12px;font-weight:800;letter-spacing:2px;text-transform:uppercase}.hero h1{font-size:clamp(36px,6vw,65px);line-height:1.03;margin:14px 0;max-width:780px}.hero h1 em{font-style:normal;color:var(--gold)}.hero p{color:var(--muted);max-width:650px;font-size:17px}.heroactions{display:flex;gap:10px;flex-wrap:wrap;margin-top:25px}.trustrow{display:flex;gap:18px;flex-wrap:wrap;margin-top:32px;color:var(--muted);font-size:13px}.trustrow b{color:var(--green)}
section{padding:38px 0}.sectionhead{display:flex;justify-content:space-between;align-items:end;gap:15px;margin-bottom:20px}.sectionhead h2{font-size:27px;margin:5px 0}.muted{color:var(--muted)}.categories{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}.cat{padding:20px;border:1px solid var(--line);border-radius:16px;background:linear-gradient(145deg,var(--panel2),#0c111a);min-height:140px;cursor:pointer}.cat:hover,.product:hover{border-color:#b99737;transform:translateY(-2px)}.cat .emoji{font-size:28px}.cat h3{margin:10px 0 3px}.cat p{margin:0;color:var(--muted);font-size:13px}
.toolbar{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:18px}.search{flex:1;min-width:190px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:15px}.product{background:var(--panel);border:1px solid var(--line);border-radius:15px;overflow:hidden;transition:.2s}.visual{height:145px;display:grid;place-items:center;background:radial-gradient(circle at 30% 20%,#34517b,#111827 65%,#080a10);padding:15px}.mockcard{width:85%;height:105px;border-radius:12px;padding:13px;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 12px 25px #0008;border:1px solid #ffffff45;background:linear-gradient(130deg,#141414,#5d4b1c);color:#fff}.mockcard.blue{background:linear-gradient(130deg,#061b44,#087bff)}.mockcard.silver{background:linear-gradient(130deg,#343b48,#bfc6d1);color:#10151e}.mockcard.green{background:linear-gradient(130deg,#092d24,#1b8a68)}.mockcard .chip{font-size:11px;opacity:.8}.mockcard strong{font-size:12px;letter-spacing:1px}.mockcard small{font-size:8px;opacity:.8}.pbody{padding:13px}.pbody h3{margin:0 0 5px;font-size:15px}.pbody p{color:var(--muted);font-size:12px;min-height:35px;margin:0 0 10px}.price{font-weight:900;color:var(--gold);font-size:17px}.pfoot{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:20px}.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}.featurelist{padding-left:18px;color:var(--muted)}.featurelist li{margin:8px 0}
footer{border-top:1px solid var(--line);padding:30px 0;color:var(--muted);font-size:13px}.footerrow{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap}
.floating{position:fixed;bottom:18px;right:18px;z-index:30;display:flex;flex-direction:column;gap:9px;align-items:end}.toast{background:#15251f;border:1px solid #28694e;padding:10px 13px;border-radius:12px;box-shadow:0 8px 25px #0008;font-size:12px;max-width:250px}.wa{border-radius:50px;background:#1fbd70;color:#06150e;padding:13px 17px;font-weight:900;box-shadow:0 8px 25px #0008}
.modalback{display:none;position:fixed;inset:0;background:#000b;z-index:50;padding:18px;overflow:auto}.modalback.open{display:flex;align-items:center;justify-content:center}.modal{background:#111722;border:1px solid var(--line);border-radius:18px;padding:22px;width:min(620px,100%);max-height:90vh;overflow:auto}.modalhead{display:flex;justify-content:space-between;align-items:center}.close{background:transparent;color:white;font-size:25px}.cartline{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid var(--line);padding:12px 0}.field{display:grid;gap:6px;margin:12px 0}.field label{font-size:13px;color:var(--muted)}.field input,.field select,.field textarea{width:100%;padding:11px;background:#090e16;border:1px solid var(--line);border-radius:9px;color:white}.notice{background:#2b2411;border:1px solid #7e6827;padding:12px;border-radius:10px;color:#f1d98c;font-size:13px}
.tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:15px}.tab{padding:9px 12px;border:1px solid var(--line);border-radius:9px;background:var(--panel);color:var(--muted)}.tab.active{background:#332b16;border-color:var(--gold);color:var(--gold)}
@media(max-width:850px){.grid{grid-template-columns:repeat(2,1fr)}.categories{grid-template-columns:repeat(2,1fr)}.navlinks{display:none}.two{grid-template-columns:1fr}}
@media(max-width:480px){.wrap{padding:0 14px}.nav{height:64px}.brand{font-size:16px}.hero{padding:48px 0 30px}.grid{gap:10px}.visual{height:120px}.pbody{padding:10px}.pbody h3{font-size:13px}.pfoot{align-items:flex-start;flex-direction:column}.sectionhead h2{font-size:23px}}
</style>
</head>
<body>
<header><div class="wrap nav">
  <a class="brand" href="#">BUSINESS <span>CENTER</span></a>
  <nav class="navlinks"><a href="#catalogues">Catalogues</a><a href="#produits">Produits</a><a href="#vendeurs">Vendeurs</a><a href="#contact">Contact</a></nav>
  <div class="navright"><select id="currency" class="select" aria-label="Devise"><option value="XOF">FCFA</option><option value="EUR">EUR</option><option value="USD">USD</option></select><button class="btn ghost small" onclick="openCart()">Panier (<span id="cartCount">0</span>)</button></div>
</div></header>
<main>
<div class="hero"><div class="wrap">
  <div class="eyebrow">La marketplace des créateurs et entrepreneurs</div>
  <h1>Vos idées prennent<br><em>de la valeur.</em></h1>
  <p>Découvrez des logos, designs, modèles graphiques de cartes Visa et produits digitaux. Achetez, créez et développez votre activité avec BUSINESS CENTER.</p>
  <div class="heroactions"><a class="btn" href="#produits">Explorer la boutique</a><a class="btn ghost" href="#vendeurs">Devenir vendeur</a></div>
  <div class="trustrow"><span>✓ Catalogue organisé</span><span>✓ Assistance WhatsApp</span><span>✓ Livraison numérique selon le produit</span></div>
</div></div>
<section id="catalogues"><div class="wrap">
  <div class="sectionhead"><div><div class="eyebrow">Explorer</div><h2>Nos quatre catalogues</h2><div class="muted">Choisissez une catégorie pour découvrir les offres.</div></div></div>
  <div class="categories">
    <div class="cat" onclick="filterCat('Logos')"><div class="emoji">✦</div><h3>Logos</h3><p>Identités visuelles et logos professionnels · 1 000–1 500 F</p></div>
    <div class="cat" onclick="filterCat('Designs')"><div class="emoji">▧</div><h3>Designs</h3><p>Flyers, affiches, cartes et visuels · 1 000–3 000 F</p></div>
    <div class="cat" onclick="filterCat('Cartes Visa')"><div class="emoji">▰</div><h3>Cartes Visa</h3><p>20 modèles graphiques · 1 500–3 000 F</p></div>
    <div class="cat" onclick="filterCat('Produits digitaux')"><div class="emoji">◇</div><h3>Produits digitaux</h3><p>Guides, ressources et fichiers numériques</p></div>
  </div>
</div></section>
<section id="produits"><div class="wrap">
  <div class="sectionhead"><div><div class="eyebrow">Boutique</div><h2>Produits à découvrir</h2><div class="muted">Prix de démonstration modifiables par l'administration.</div></div></div>
  <div class="toolbar"><input id="search" class="search" placeholder="Rechercher un produit…" oninput="renderProducts()"><select id="category" class="select" onchange="renderProducts()"><option value="Tous">Toutes les catégories</option><option>Logos</option><option>Designs</option><option>Cartes Visa</option><option>Produits digitaux</option></select><select id="sort" class="select" onchange="renderProducts()"><option value="default">Trier par défaut</option><option value="asc">Prix croissant</option><option value="desc">Prix décroissant</option></select></div>
  <div class="grid" id="productGrid"></div>
</div></section>
<section id="vendeurs"><div class="wrap two">
  <div class="panel"><div class="eyebrow">Marketplace ouverte</div><h2>Vendez vos créations</h2><p class="muted">Inscrivez-vous comme vendeur, soumettez vos produits et suivez vos ventes depuis un espace dédié. Les produits sont soumis à validation avant publication.</p><ul class="featurelist"><li>Inscription vendeur ouverte</li><li>Gestion des produits et commandes</li><li>Suivi des commissions</li><li>Demandes de retrait encadrées</li></ul><button class="btn" onclick="openVendor()">Créer un compte vendeur</button></div>
  <div class="panel"><div class="eyebrow">Répartition proposée</div><h2>60 % vendeur · 40 % plateforme</h2><p class="muted">Exemple sur une vente de 2 500 F CFA, avant frais éventuels.</p><div style="height:16px;border-radius:20px;overflow:hidden;background:#333;display:flex;margin:20px 0"><div style="width:60%;background:#23c483"></div><div style="width:40%;background:#d4af37"></div></div><div style="display:flex;justify-content:space-between"><b style="color:#23c483">1 500 F vendeur</b><b style="color:#d4af37">1 000 F plateforme</b></div><p class="muted" style="font-size:12px;margin-top:15px">La commission réelle sera calculée côté serveur après confirmation du paiement et selon les conditions contractuelles.</p></div>
</div></section>
<section><div class="wrap two">
  <div class="panel"><div class="eyebrow">Livraison</div><h2>Deux modes selon le produit</h2><p class="muted">Téléchargement automatique après paiement vérifié pour les produits configurés en livraison automatique, ou traitement manuel par l'équipe pour les commandes personnalisées et produits nécessitant une préparation.</p></div>
  <div class="panel"><div class="eyebrow">Paiements</div><h2>Plusieurs moyens de paiement</h2><p class="muted">Architecture prévue pour Chariow, Mobile Money, cartes bancaires et paiement manuel. La disponibilité réelle dépendra des prestataires, de leurs API et de leur couverture au Burkina Faso.</p><div class="notice">Prototype de démonstration : aucun paiement réel n'est encaissé ici.</div></div>
</div></section>
<section id="contact"><div class="wrap"><div class="panel" style="display:flex;justify-content:space-between;align-items:center;gap:20px;flex-wrap:wrap"><div><div class="eyebrow">Besoin d'aide ?</div><h2 style="margin:5px 0">Parlons de votre projet.</h2><p class="muted" style="margin:0">WhatsApp BUSINESS CENTER : +226 55 01 60 18</p></div><a class="btn" href="https://wa.me/22655016018?text=Bonjour%20BUSINESS%20CENTER%2C%20je%20souhaite%20des%20informations." target="_blank" rel="noopener">Contacter sur WhatsApp</a></div></div></section>
</main>
<footer><div class="wrap footerrow"><div><b class="brand">BUSINESS CENTER</b><div>Marketplace digitale · Prototype de démonstration</div></div><div>© <span id="year"></span> BUSINESS CENTER · Tous droits réservés</div></div></footer>
<div class="floating"><div class="toast">🔒 Achetez en confiance : les paiements réels seront vérifiés côté serveur.</div><a class="wa" href="https://wa.me/22655016018" target="_blank" rel="noopener">WhatsApp</a></div>
<div class="modalback" id="modal" onclick="if(event.target===this)closeModal()"><div class="modal"><div class="modalhead"><h2 id="modalTitle">Panier</h2><button class="close" onclick="closeModal()">×</button></div><div id="modalContent"></div></div></div>
<script>
const visaNames=['Black Gold','Electric Blue','Matte Black','Platinum Silver','Royal Gold','Royal Blue','Pure White','Carbon Fiber','Diamond Edition','Rose Gold','Emerald Green','Ocean Blue','Midnight Edition','Titanium','Luxury Marble','Neon Future','Classic Gold','Crystal White','Business Elite','Signature Premium'];
const visaColors=['gold','blue','gold','silver','gold','blue','silver','gold','silver','gold','green','blue','gold','silver','silver','blue','gold','silver','blue','gold'];
const products=[
{id:1,name:'Logo Essentiel',cat:'Logos',price:1200,desc:'Logo professionnel personnalisable.',kind:'gold'},
{id:2,name:'Logo Signature',cat:'Logos',price:1500,desc:'Identité visuelle élégante.',kind:'silver'},
{id:3,name:'Flyer promotionnel',cat:'Designs',price:2000,desc:'Visuel publicitaire prêt à adapter.',kind:'blue'},
{id:4,name:'Carte de visite',cat:'Designs',price:1500,desc:'Design recto-verso professionnel.',kind:'gold'},
{id:5,name:'Pack réseaux sociaux',cat:'Designs',price:3000,desc:'Ensemble de visuels pour vos réseaux.',kind:'blue'},
{id:6,name:'Guide business numérique',cat:'Produits digitaux',price:2500,desc:'Exemple de ressource téléchargeable.',kind:'green'}
];
visaNames.forEach((n,i)=>products.push({id:100+i,name:'Visa — '+n,cat:'Cartes Visa',price:1500+(i%4)*500,desc:'Modèle graphique fictif, non utilisable comme carte bancaire.',kind:visaColors[i],visa:true}));
let cart=[];
const rates={XOF:1,EUR:1/655.957,USD:1/600};
const symbols={XOF:'F CFA',EUR:'€',USD:'$'};
function money(n){let c=document.getElementById('currency').value;let v=n*rates[c];return (c==='XOF'?Math.round(v).toLocaleString('fr-FR'):v.toFixed(2))+' '+symbols[c]}
function renderProducts(){
 let cat=document.getElementById('category').value,q=document.getElementById('search').value.toLowerCase(),sort=document.getElementById('sort').value;
 let list=products.filter(p=>(cat==='Tous'||p.cat===cat)&&(p.name.toLowerCase().includes(q)||p.desc.toLowerCase().includes(q)));
 if(sort==='asc')list.sort((a,b)=>a.price-b.price);if(sort==='desc')list.sort((a,b)=>b.price-a.price);
 document.getElementById('productGrid').innerHTML=list.map(p=>`<article class="product"><div class="visual"><div class="mockcard ${p.kind}"><span class="chip">▦ BUSINESS CENTER</span><strong>${p.visa?'VISA DESIGN':p.cat.toUpperCase()}</strong><small>${p.name.toUpperCase()}</small></div></div><div class="pbody"><h3>${p.name}</h3><p>${p.desc}</p><div class="pfoot"><span class="price">${money(p.price)}</span><button class="btn blue small" onclick="addCart(${p.id})">Ajouter</button></div></div></article>`).join('')||'<p class="muted">Aucun produit trouvé.</p>';
}
function filterCat(cat){document.getElementById('category').value=cat;document.getElementById('produits').scrollIntoView({behavior:'smooth'});renderProducts()}
function addCart(id){let p=products.find(x=>x.id===id),line=cart.find(x=>x.id===id);if(line)line.qty++;else cart.push({...p,qty:1});updateCart();showToast(p.name+' ajouté au panier.')}
function updateCart(){document.getElementById('cartCount').textContent=cart.reduce((s,x)=>s+x.qty,0)}
function openCart(){
 document.getElementById('modalTitle').textContent='Votre panier';
 let total=cart.reduce((s,x)=>s+x.price*x.qty,0);
 document.getElementById('modalContent').innerHTML=cart.length?cart.map(x=>`<div class="cartline"><div><b>${x.name}</b><div class="muted">${money(x.price)} × ${x.qty}</div></div><div><b>${money(x.price*x.qty)}</b><br><button class="tab" onclick="changeQty(${x.id},-1)">−</button> <button class="tab" onclick="changeQty(${x.id},1)">+</button> <button class="tab" onclick="removeItem(${x.id})">Retirer</button></div></div>`).join('')+`<h3>Total : <span style="color:var(--gold)">${money(total)}</span></h3><button class="btn" onclick="checkout()">Continuer la commande</button>`:'<p class="muted">Votre panier est vide. Ajoutez un produit pour commencer.</p>';
 openModal();
}
function changeQty(id,d){let x=cart.find(a=>a.id===id);if(x){x.qty+=d;if(x.qty<=0)cart=cart.filter(a=>a.id!==id)}updateCart();openCart()}
function removeItem(id){cart=cart.filter(x=>x.id!==id);updateCart();openCart()}
function checkout(){
 let total=cart.reduce((s,x)=>s+x.price*x.qty,0);
 document.getElementById('modalTitle').textContent='Finaliser la commande';
 document.getElementById('modalContent').innerHTML=`<div class="notice">Prototype : ce formulaire simule la préparation d'une commande. Aucun paiement réel ne sera effectué.</div><form onsubmit="submitDemo(event)"><div class="field"><label>Nom complet</label><input required name="name" placeholder="Votre nom"></div><div class="field"><label>Adresse e-mail</label><input required type="email" name="email" placeholder="vous@exemple.com"></div><div class="field"><label>Numéro WhatsApp</label><input required name="phone" placeholder="+226 …"></div><div class="field"><label>Moyen de paiement souhaité</label><select name="payment"><option>Chariow (à connecter)</option><option>Mobile Money (prestataire à connecter)</option><option>Carte bancaire (prestataire à connecter)</option><option>Paiement manuel (validation admin)</option></select></div><div class="field"><label>Mode de livraison</label><select name="delivery"><option>Téléchargement automatique après paiement vérifié</option><option>Livraison manuelle par l'équipe</option></select></div><h3>Total indicatif : ${money(total)}</h3><button class="btn" type="submit">Préparer la commande de démonstration</button></form>`;
}
function submitDemo(e){e.preventDefault();let f=new FormData(e.target);let ref='BC-DEMO-'+Math.floor(100000+Math.random()*900000);document.getElementById('modalContent').innerHTML=`<div class="notice">Commande de démonstration préparée avec succès. Elle n'a pas été enregistrée sur un serveur et aucun paiement n'a été encaissé.</div><h3>Référence : ${ref}</h3><p class="muted">Client : ${f.get('name')}<br>Paiement souhaité : ${f.get('payment')}<br>Livraison : ${f.get('delivery')}</p><button class="btn" onclick="closeModal()">Terminer</button>`;cart=[];updateCart()}
function openVendor(){document.getElementById('modalTitle').textContent='Demande d’inscription vendeur';document.getElementById('modalContent').innerHTML=`<div class="notice">Inscription de démonstration : les informations ne sont pas transmises à un serveur.</div><form onsubmit="event.preventDefault();document.getElementById('modalContent').innerHTML='<p>Demande de démonstration enregistrée localement pour cette session. La vraie validation nécessitera un backend.</p><button class=btn onclick=closeModal()>Fermer</button>'"><div class="field"><label>Nom complet / entreprise</label><input required></div><div class="field"><label>E-mail</label><input required type="email"></div><div class="field"><label>Téléphone / WhatsApp</label><input required></div><div class="field"><label>Type de produits proposés</label><select><option>Logos et designs</option><option>Produits digitaux</option><option>Autre</option></select></div><button class="btn">Envoyer la demande de démonstration</button></form>`;openModal()}
function openModal(){document.getElementById('modal').classList.add('open')}
function closeModal(){document.getElementById('modal').classList.remove('open')}
function showToast(t){let el=document.createElement('div');el.className='toast';el.textContent='✓ '+t;document.querySelector('.floating').prepend(el);setTimeout(()=>el.remove(),2600)}
document.getElementById('currency').addEventListener('change',renderProducts);document.getElementById('year').textContent=new Date().getFullYear();renderProducts();
</script>
</body></html>
