/* Interface. Tout est rendu a la main, sans framework ni compilation,
   pour que les fichiers s'uploadent tels quels sur GitHub. */

const Etat = {
  etat: null,
  photos: {},
  vue: "seance",
  minuteur: null,     // { finA, total, nom }
  modale: null,
  ciblephoto: null,
};

const $ = (s, r) => (r || document).querySelector(s);
const el = (t, c, txt) => {
  const n = document.createElement(t);
  if (c) n.className = c;
  if (txt != null) n.textContent = txt;
  return n;
};

function mmss(s) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function jourCourt(iso) {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

function sauver() {
  if (!Store.enregistrer(Etat.etat)) {
    alerte("Le navigateur a refuse d'enregistrer. Verifie l'espace de stockage.");
  }
}

function alerte(msg) {
  const z = $("#alerte");
  z.textContent = msg;
  z.hidden = !msg;
}

/* --- Schema du corps --- */

function corpsSVG(vue, zones, taille) {
  const on = (z) => (zones.indexOf(z) >= 0 ? "var(--signal)" : "var(--corps)");
  const h = Math.round(taille * (200 / 92));
  const buste = vue === "face" ? on("pectoraux") : on("dos");
  const bras = vue === "face" ? on("biceps") : on("triceps");
  const cuisse = vue === "face" ? on("quadriceps") : on("ischios");
  return `<svg viewBox="0 0 92 200" width="${taille}" height="${h}" aria-hidden="true">
    <ellipse cx="46" cy="16" rx="11" ry="13" fill="var(--corps)"/>
    <rect x="42" y="27" width="8" height="8" fill="var(--corps)"/>
    <path d="M23 37 h46 l-4 30 h-38 z" fill="${buste}"/>
    <path d="M27 67 h38 l-2 24 h-34 z" fill="${vue === "face" ? "var(--corps)" : on("dos")}"/>
    <ellipse cx="20" cy="45" rx="9" ry="11" fill="${on("epaules")}"/>
    <ellipse cx="72" cy="45" rx="9" ry="11" fill="${on("epaules")}"/>
    <rect x="11" y="54" width="13" height="31" rx="6" fill="${bras}"/>
    <rect x="68" y="54" width="13" height="31" rx="6" fill="${bras}"/>
    <rect x="10" y="86" width="12" height="29" rx="6" fill="var(--corps)"/>
    <rect x="70" y="86" width="12" height="29" rx="6" fill="var(--corps)"/>
    <path d="M27 91 h38 l-2 18 h-34 z" fill="${vue === "dos" ? on("fessiers") : "var(--corps)"}"/>
    <rect x="27" y="110" width="17" height="46" rx="8" fill="${cuisse}"/>
    <rect x="48" y="110" width="17" height="46" rx="8" fill="${cuisse}"/>
    <rect x="29" y="157" width="14" height="38" rx="7" fill="${vue === "dos" ? on("mollets") : "var(--corps)"}"/>
    <rect x="49" y="157" width="14" height="38" rx="7" fill="${vue === "dos" ? on("mollets") : "var(--corps)"}"/>
  </svg>`;
}

/* --- Seance en cours --- */

function programme() {
  return PROGRAMMES[Etat.etat.profil];
}

function seanceCourante() {
  const p = programme();
  return p.seances[Etat.etat.progActif] || null;
}

function journalCourant() {
  const s = seanceCourante();
  if (!s) return {};
  const e = Etat.etat;
  if (!e.enCours || e.enCours.prog !== e.progActif) {
    e.enCours = { prog: e.progActif, debut: new Date().toISOString(), journal: {} };
  }
  s.exercices.forEach((x) => {
    const n = x.cardio ? 1 : x.series;
    const l = e.enCours.journal[x.id];
    if (!Array.isArray(l) || l.length !== n) {
      e.enCours.journal[x.id] = Array.from({ length: n }, () => ({ poids: "", fait: false }));
    }
  });
  return e.enCours.journal;
}

function validerSerie(exo, i) {
  const j = journalCourant();
  const deja = j[exo.id][i].fait;
  j[exo.id][i].fait = !deja;
  if (!deja && j[exo.id][i].poids) {
    Etat.etat.dernieres[exo.id] = { poids: j[exo.id][i].poids, date: new Date().toISOString() };
  }
  sauver();
  if (!deja && exo.recup && !exo.supersetDebut) {
    Etat.minuteur = { finA: Date.now() + exo.recup * 1000, total: exo.recup, nom: exo.nom, signale: false };
  }
  rendre();
}

function terminerSeance() {
  const e = Etat.etat;
  const s = seanceCourante();
  if (!s || !e.enCours) return;
  const lignes = [];
  s.exercices.forEach((x) => {
    if (x.cardio) return;
    const charges = (e.enCours.journal[x.id] || []).filter((r) => r.fait).map((r) => r.poids || "?");
    if (charges.length) lignes.push({ nom: x.nom, charges });
  });
  if (lignes.length) {
    Store.journee(e).seances.push({
      prog: e.progActif,
      debut: e.enCours.debut,
      fin: new Date().toISOString(),
      lignes,
    });
  }
  e.enCours = null;
  Etat.minuteur = null;
  sauver();
  rendre();
}

/* --- Rendu --- */

function rendre() {
  rendreEntete();
  const c = $("#contenu");
  c.innerHTML = "";
  if (Etat.vue === "seance") rendreSeance(c);
  else if (Etat.vue === "poids") rendrePoids(c);
  else rendreBilan(c);
  rendreMinuteur();
  rendreNav();
}

function rendreEntete() {
  const z = $("#profils");
  z.innerHTML = "";
  Object.keys(PROGRAMMES).forEach((p) => {
    const b = el("button", "profil" + (p === Etat.etat.profil ? " actif" : ""), PROGRAMMES[p].nom);
    b.onclick = () => changerProfil(p);
    z.appendChild(b);
  });
}

function rendreSeance(c) {
  const prog = programme();
  const cles = Object.keys(prog.seances);

  if (!cles.length) {
    const v = el("div", "vide");
    v.innerHTML = `<p>Aucun programme enregistre pour ${prog.nom}.</p>
      <p class="doux">Les exercices se definissent dans le fichier programmes.js.</p>`;
    c.appendChild(v);
    return;
  }
  if (cles.indexOf(Etat.etat.progActif) < 0) Etat.etat.progActif = cles[0];

  const barre = el("div", "onglets-seance");
  cles.forEach((k) => {
    const b = el("button", "onglet-seance" + (k === Etat.etat.progActif ? " actif" : ""));
    const s = prog.seances[k];
    b.innerHTML = `<span class="lettre">${k}</span><span class="sous">${s.court || s.nom}</span>`;
    b.onclick = () => {
      Etat.etat.progActif = k;
      Etat.minuteur = null;
      sauver();
      rendre();
    };
    barre.appendChild(b);
  });

  const s = prog.seances[Etat.etat.progActif];
  const journal = journalCourant();
  const total = s.exercices.filter((x) => !x.cardio).reduce((n, x) => n + x.series, 0);
  const faites = s.exercices.filter((x) => !x.cardio)
    .reduce((n, x) => n + journal[x.id].filter((r) => r.fait).length, 0);

  const compteur = el("div", "compteur");
  compteur.innerHTML = `<strong>${faites}</strong><span>/${total}</span><em>series faites</em>`;

  const haut = el("div", "haut");
  haut.appendChild(barre);
  haut.appendChild(compteur);
  c.appendChild(haut);

  s.exercices.forEach((exo) => c.appendChild(carteExercice(exo, journal[exo.id])));

  const actions = el("div", "actions");
  const bt = el("button", "action", "Terminer la seance " + Etat.etat.progActif);
  bt.onclick = terminerSeance;
  const bh = el("button", "action etroit", "Historique");
  bh.onclick = () => ouvrirModale("historique");
  actions.appendChild(bt);
  actions.appendChild(bh);
  c.appendChild(actions);

  const pied = el("p", "pied");
  pied.textContent = "Les refs avec un ? ne sont pas explicites dans la feuille de salle. Photographie la machine une fois sur place.";
  c.appendChild(pied);
}

function carteExercice(exo, lignes) {
  const complet = lignes.every((l) => l.fait);
  const carte = el("section", "carte" + (complet ? " complet" : "") + (exo.supersetFin ? " suite" : ""));

  if (exo.supersetDebut) {
    carte.appendChild(el("div", "superset", "Superset, enchaine avec l'exercice suivant sans repos"));
  }

  const tete = el("div", "tete");
  const g = el("div", "tete-gauche");
  g.appendChild(el("h2", null, exo.nom));
  g.appendChild(el("p", "muscles", exo.muscles));
  const ref = el("div", "ref" + (exo.refSure ? "" : " incertain"), exo.ref + (exo.refSure ? "" : " ?"));
  tete.appendChild(g);
  tete.appendChild(ref);
  carte.appendChild(tete);

  if (exo.refNote) carte.appendChild(el("p", "refnote", exo.refNote));

  const barre = el("div", "chiffres");
  const vignettes = el("div", "vignettes");

  const bp = el("button", "vignette");
  const photo = Etat.photos[exo.id];
  if (photo) {
    const img = el("img");
    img.src = URL.createObjectURL(photo);
    img.alt = "";
    bp.appendChild(img);
    bp.onclick = () => ouvrirModale("photo", exo);
  } else {
    bp.classList.add("vide");
    bp.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h3l1.5-2h9L18 8h3v12H3z"/><circle cx="12" cy="13" r="3.5"/></svg>`;
    bp.onclick = () => choisirPhoto(exo);
  }
  bp.setAttribute("aria-label", "Photo de la machine, " + exo.nom);
  vignettes.appendChild(bp);

  if (exo.zones) {
    const bc = el("button", "vignette");
    bc.innerHTML = corpsSVG(exo.vue, exo.zones[exo.vue], 24);
    bc.setAttribute("aria-label", "Muscles travailles, " + exo.nom);
    bc.onclick = () => ouvrirModale("corps", exo);
    vignettes.appendChild(bc);
  }

  if (exo.video) {
    const a = el("a", "vignette");
    a.href = "https://www.youtube.com/results?search_query=" + encodeURIComponent(exo.video);
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.setAttribute("aria-label", "Voir la technique en video, " + exo.nom);
    a.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M10.2 8.6 L15.6 12 L10.2 15.4 Z" fill="currentColor" stroke="none"/></svg>`;
    vignettes.appendChild(a);
  }

  const droite = el("div", "serie-info");
  const derniere = Etat.etat.dernieres[exo.id];
  if (exo.cardio) {
    droite.innerHTML = `<div class="gros">${exo.duree}</div>`;
  } else {
    const repos = exo.supersetDebut ? "pas de repos" : (exo.recup ? "repos " + mmss(exo.recup) : "repos libre");
    const chiffre = exo.resume ? exo.resume : `${exo.series} <span>x</span> ${exo.reps}`;
    droite.innerHTML = `<div class="gros">${chiffre}</div><div class="recup">${repos}</div>`;
    if (derniere) droite.appendChild(el("div", "derniere", "derniere fois " + derniere.poids + " kg"));
  }

  barre.appendChild(vignettes);
  barre.appendChild(droite);
  carte.appendChild(barre);

  const liste = el("div", "series");
  lignes.forEach((ligne, i) => {
    const r = el("div", "serie" + (ligne.fait ? " ok" : ""));
    r.appendChild(el("span", "num", exo.cardio ? "Fait" : (exo.libelleSerie || "S") + (i + 1)));
    if (!exo.cardio && !exo.sansCharge) {
      const champ = el("input");
      champ.type = "number";
      champ.inputMode = "decimal";
      champ.value = ligne.poids;
      champ.placeholder = derniere ? derniere.poids : "--";
      champ.oninput = (ev) => {
        journalCourant()[exo.id][i].poids = ev.target.value;
        sauver();
      };
      const w = el("div", "champ-kg");
      w.appendChild(champ);
      w.appendChild(el("span", "unite", "kg"));
      r.appendChild(w);
    }
    const b = el("button", "check", "\u2713");
    b.setAttribute("aria-label", ligne.fait ? "Annuler cette serie" : "Valider cette serie");
    b.onclick = () => validerSerie(exo, i);
    r.appendChild(b);
    liste.appendChild(r);
  });
  carte.appendChild(liste);
  return carte;
}

/* --- Poids --- */

function rendrePoids(c) {
  const e = Etat.etat;
  const jour = Store.journee(e, aujourdhui());
  const moy = Store.moyenne7(e);
  const tous = Store.poids(e);

  const bloc = el("section", "carte");
  bloc.appendChild(el("h2", null, "Poids du jour"));
  const ligne = el("div", "saisie-poids");
  const champ = el("input");
  champ.type = "number";
  champ.step = "0.1";
  champ.inputMode = "decimal";
  champ.placeholder = tous.length ? String(tous[tous.length - 1].kg) : "72.0";
  if (typeof jour.poids === "number") champ.value = jour.poids;
  const b = el("button", "action compact", "Enregistrer");
  b.onclick = () => {
    const v = parseFloat(String(champ.value).replace(",", "."));
    jour.poids = isNaN(v) ? null : v;
    sauver();
    rendre();
  };
  ligne.appendChild(champ);
  ligne.appendChild(el("span", "unite", "kg"));
  ligne.appendChild(b);
  bloc.appendChild(ligne);
  bloc.appendChild(el("p", "pied", "Pese-toi au reveil, a jeun, toujours dans les memes conditions."));
  c.appendChild(bloc);

  const stat = el("section", "carte");
  stat.appendChild(el("h2", null, "Moyenne sur 7 jours"));
  if (moy) {
    const v = el("div", "gros grand", moy.valeur.toFixed(2) + " kg");
    stat.appendChild(v);
    stat.appendChild(el("p", "doux", `Calculee sur ${moy.n} pesee(s).`));
  } else {
    stat.appendChild(el("p", "doux", "Pas encore de pesee enregistree."));
  }
  stat.appendChild(el("p", "pied", "C'est cette moyenne qui compte, pas la pesee du jour : le poids varie de plus d'un kilo en 24 heures avec l'eau et la digestion."));
  c.appendChild(stat);

  if (tous.length > 1) {
    const g = el("section", "carte");
    g.appendChild(el("h2", null, "Courbe"));
    g.innerHTML += courbeSVG(tous);
    c.appendChild(g);
  }
}

function courbeSVG(points) {
  const w = 300, h = 110, m = 8;
  const ks = points.map((p) => p.kg);
  const min = Math.min.apply(null, ks), max = Math.max.apply(null, ks);
  const span = max - min || 1;
  const x = (i) => m + (i * (w - 2 * m)) / Math.max(1, points.length - 1);
  const y = (k) => h - m - ((k - min) / span) * (h - 2 * m);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.kg).toFixed(1)}`).join(" ");
  return `<svg viewBox="0 0 ${w} ${h}" class="courbe" preserveAspectRatio="none" aria-label="Courbe de poids">
    <path d="${d}" fill="none" stroke="var(--signal)" stroke-width="2" stroke-linejoin="round"/>
  </svg>
  <div class="bornes"><span>${min.toFixed(1)} kg</span><span>${max.toFixed(1)} kg</span></div>`;
}

/* --- Bilan, phase 2 --- */

function rendreBilan(c) {
  const b = el("section", "carte");
  b.appendChild(el("h2", null, "Bilan alimentaire"));
  b.innerHTML += `
    <p class="doux">Phase suivante : journal des repas, objectif calorique et proteines, confronte a la courbe de poids.</p>
    <p class="pied">Les calories brulees a la salle ne seront pas creditees comme un bonus a manger : elles sont deja comprises
    dans la depense quotidienne, et leur estimation se trompe souvent de 30 a 50 pour cent. L'objectif s'ajustera sur la
    courbe de poids reelle, qui est la seule mesure fiable.</p>`;
  c.appendChild(b);

  const r = el("section", "carte");
  r.appendChild(el("h2", null, "Donnees"));
  const g = el("div", "actions");
  const be = el("button", "action", "Exporter une sauvegarde");
  be.onclick = exporter;
  const bi = el("button", "action", "Importer un fichier");
  bi.onclick = () => $("#fichier-import").click();
  g.appendChild(be);
  g.appendChild(bi);
  r.appendChild(g);
  r.appendChild(el("p", "pied", "Les donnees vivent dans ce navigateur, sur cet appareil. Pas de synchronisation entre telephones : l'export est la sauvegarde et le moyen de transferer."));
  c.appendChild(r);
}

/* --- Modales --- */

function ouvrirModale(type, exo) {
  Etat.modale = { type, exo };
  const f = $("#modale");
  const corps = $("#modale-corps");
  corps.innerHTML = "";
  f.hidden = false;

  if (type === "photo") {
    const img = el("img", "photo-pleine");
    img.src = URL.createObjectURL(Etat.photos[exo.id]);
    img.alt = "Machine pour " + exo.nom;
    corps.appendChild(img);
    corps.appendChild(el("div", "titre-modale", exo.nom));
    corps.appendChild(el("div", "doux", "Ref " + exo.ref));
    const g = el("div", "actions");
    const br = el("button", "action", "Remplacer");
    br.onclick = () => { fermerModale(); choisirPhoto(exo); };
    const bs = el("button", "action", "Supprimer");
    bs.onclick = async () => {
      await Photos.supprimer(Etat.etat.profil, exo.id);
      delete Etat.photos[exo.id];
      fermerModale();
      rendre();
    };
    g.appendChild(br);
    g.appendChild(bs);
    corps.appendChild(g);
  }

  if (type === "corps") {
    corps.appendChild(el("div", "titre-modale", exo.nom));
    const duo = el("div", "duo");
    ["face", "dos"].forEach((v) => {
      const d = el("div", "vue");
      d.innerHTML = corpsSVG(v, exo.zones[v], 84);
      d.appendChild(el("div", "doux", v === "face" ? "Face" : "Dos"));
      duo.appendChild(d);
    });
    corps.appendChild(duo);
    const past = el("div", "pastilles");
    const zs = exo.zones.face.concat(exo.zones.dos).filter((v, i, a) => a.indexOf(v) === i);
    zs.forEach((z) => past.appendChild(el("span", "pastille", NOMS_ZONES[z] || z)));
    corps.appendChild(past);
    corps.appendChild(el("p", "pied", "Schema indicatif. Les zones montrent ce que l'exercice sollicite, pas le detail anatomique."));
  }

  if (type === "historique") {
    corps.appendChild(el("div", "titre-modale", "Historique des seances"));
    const liste = Store.seances(Etat.etat);
    if (!liste.length) {
      corps.appendChild(el("p", "doux", "Rien pour l'instant. Une seance est archivee quand tu appuies sur Terminer la seance."));
    } else {
      liste.forEach((s) => {
        const b = el("div", "bloc-histo");
        const t = el("div", "ligne-histo-tete");
        t.appendChild(el("span", "fort", "Seance " + s.prog));
        t.appendChild(el("span", "doux", jourCourt(s.date)));
        b.appendChild(t);
        s.lignes.forEach((l) => {
          const r = el("div", "ligne-histo");
          r.appendChild(el("span", "doux", l.nom));
          r.appendChild(el("span", "chiffre", l.charges.join(" / ") + " kg"));
          b.appendChild(r);
        });
        corps.appendChild(b);
      });
    }
  }
}

function fermerModale() {
  Etat.modale = null;
  $("#modale").hidden = true;
}

/* --- Photos --- */

function choisirPhoto(exo) {
  Etat.ciblephoto = exo;
  const f = $("#fichier-photo");
  f.value = "";
  f.click();
}

async function recevoirPhoto(ev) {
  const fichier = ev.target.files && ev.target.files[0];
  const exo = Etat.ciblephoto;
  if (!fichier || !exo) return;
  try {
    const blob = await compresserImage(fichier);
    await Photos.ecrire(Etat.etat.profil, exo.id, blob);
    Etat.photos[exo.id] = blob;
    alerte("");
    rendre();
  } catch (e) {
    alerte("Photo illisible ou trop lourde.");
  }
}

/* --- Export et import --- */

async function exporter() {
  try {
    const paquet = await Transfert.exporter(Etat.etat.profil);
    const blob = new Blob([JSON.stringify(paquet)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = el("a");
    a.href = url;
    a.download = `muscu-${Etat.etat.profil}-${aujourdhui()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch (e) {
    alerte("Export impossible : " + e.message);
  }
}

async function recevoirImport(ev) {
  const fichier = ev.target.files && ev.target.files[0];
  if (!fichier) return;
  if (!confirm("Importer dans le profil " + programme().nom + " ? Les donnees actuelles de ce profil seront remplacees.")) return;
  try {
    const paquet = JSON.parse(await fichier.text());
    const bilan = await Transfert.importer(paquet, Etat.etat.profil);
    await charger(Etat.etat.profil);
    alerte(`Import termine : ${bilan.seances} seance(s), ${bilan.photos} photo(s).`);
  } catch (e) {
    alerte("Import impossible : " + e.message);
  }
}

/* --- Minuteur, base sur une heure de fin reelle pour survivre a la mise en arriere-plan --- */

function rendreMinuteur() {
  const z = $("#minuteur");
  if (!Etat.minuteur) { z.hidden = true; return; }
  const reste = Math.max(0, Math.ceil((Etat.minuteur.finA - Date.now()) / 1000));
  const fini = reste === 0;
  z.hidden = false;
  z.classList.toggle("fini", fini);
  $("#minuteur-nom").textContent = fini ? "Repos termine" : "Repos, " + Etat.minuteur.nom;
  $("#minuteur-temps").textContent = mmss(reste);
  $("#minuteur-jauge").style.width = (reste / Etat.minuteur.total) * 100 + "%";
  if (fini && !Etat.minuteur.signale) {
    Etat.minuteur.signale = true;
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }
}

function rendreNav() {
  document.querySelectorAll("#nav button").forEach((b) => {
    b.classList.toggle("actif", b.dataset.vue === Etat.vue);
  });
}

/* --- Demarrage --- */

async function charger(profil) {
  Store.setProfilActif(profil);
  Etat.etat = Store.charger(profil);
  Etat.photos = await Photos.toutes(profil);
  rendre();
}

function changerProfil(p) {
  Etat.minuteur = null;
  Etat.vue = "seance";
  charger(p);
}

function init() {
  $("#fichier-photo").addEventListener("change", recevoirPhoto);
  $("#fichier-import").addEventListener("change", recevoirImport);
  $("#modale-fond").addEventListener("click", fermerModale);
  $("#modale-fermer").addEventListener("click", fermerModale);
  $("#minuteur-plus").addEventListener("click", () => {
    Etat.minuteur.finA = Math.max(Date.now(), Etat.minuteur.finA) + 30000;
    Etat.minuteur.total += 30;
    Etat.minuteur.signale = false;
    rendreMinuteur();
  });
  $("#minuteur-stop").addEventListener("click", () => { Etat.minuteur = null; rendreMinuteur(); });
  document.querySelectorAll("#nav button").forEach((b) => {
    b.addEventListener("click", () => { Etat.vue = b.dataset.vue; rendre(); });
  });
  document.addEventListener("visibilitychange", rendreMinuteur);
  setInterval(rendreMinuteur, 500);

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  charger(Store.profilActif());
}

document.addEventListener("DOMContentLoaded", init);
