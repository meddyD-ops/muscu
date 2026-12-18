/* Interface. Tout est rendu a la main, sans framework ni compilation,
   pour que les fichiers s'uploadent tels quels sur GitHub. */

const Etat = {
  etat: null,
  photos: {},
  vue: "seance",
  minuteur: null,     // { finA, total, nom }
  modale: null,
  ciblephoto: null,
  reperes: {},        // charges des seances archivees, par nom d'exercice
};

const $ = (s, r) => (r || document).querySelector(s);
const el = (t, c, txt) => {
  const n = document.createElement(t);
  if (c) n.className = c;
  if (txt != null) n.textContent = txt;
  return n;
};

const ICONE_CHECK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;

function mmss(s) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function jourCourt(iso) {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

function jourLong() {
  const t = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/* Lit une charge saisie ("62.5", "62,5", "?") ; null si ce n'est pas un nombre */
function nombre(v) {
  const n = parseFloat(String(v == null ? "" : v).replace(",", "."));
  return isNaN(n) ? null : n;
}

/* Affichage a la francaise, sans decimales inutiles */
function fmt(n, dec) {
  const p = Math.pow(10, dec == null ? 2 : dec);
  return String(Math.round(n * p) / p).replace(".", ",");
}

function sauver() {
  if (!Store.enregistrer(Etat.etat)) {
    alerte("Le navigateur a refusé d'enregistrer. Vérifie l'espace de stockage.");
  }
}

function alerte(msg) {
  const z = $("#alerte");
  z.textContent = msg;
  z.hidden = !msg;
}

/* --- Reperes : derniere seance et meilleure charge de chaque exercice ---
   Calcules sur les seances archivees uniquement, jamais sur la seance en cours,
   sinon un record se comparerait a lui-meme. Les lignes archivees ne portent que
   le nom de l'exercice : renommer un exercice repart donc de zero pour les records. */

function calculerReperes() {
  const out = {};
  Store.seances(Etat.etat).forEach((s) => {
    (s.lignes || []).forEach((l) => {
      const r = out[l.nom] || (out[l.nom] = { derniere: null, max: null });
      if (!r.derniere) r.derniere = l.charges || [];
      (l.charges || []).forEach((c) => {
        const n = nombre(c);
        if (n != null && (r.max == null || n > r.max)) r.max = n;
      });
    });
  });
  return out;
}

function estRecord(exo, poids) {
  const r = Etat.reperes[exo.nom];
  const n = nombre(poids);
  return !!(r && r.max != null && n != null && n > r.max);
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

function compterSeries(s, journal) {
  const muscu = s.exercices.filter((x) => !x.cardio);
  return {
    total: muscu.reduce((n, x) => n + x.series, 0),
    faites: muscu.reduce((n, x) => n + journal[x.id].filter((r) => r.fait).length, 0),
  };
}

function toutesValidees(journal) {
  return Object.keys(journal).reduce((n, k) => n + journal[k].filter((r) => r.fait).length, 0);
}

/* Minutes ecoulees depuis la premiere serie validee, null si rien n'est commence
   ou si la valeur n'a pas de sens (seance ouverte la veille et jamais terminee). */
function minutesSeance() {
  const e = Etat.etat;
  if (!e.enCours || !e.enCours.debut || !toutesValidees(e.enCours.journal)) return null;
  const m = Math.floor((Date.now() - new Date(e.enCours.debut).getTime()) / 60000);
  return m >= 0 && m < 300 ? m : null;
}

function validerSerie(exo, i) {
  const j = journalCourant();
  const deja = j[exo.id][i].fait;
  // Le chrono de seance part de la premiere serie validee, pas de l'ouverture de l'app.
  if (!deja && toutesValidees(j) === 0) Etat.etat.enCours.debut = new Date().toISOString();
  j[exo.id][i].fait = !deja;
  if (!deja && j[exo.id][i].poids) {
    Etat.etat.dernieres[exo.id] = { poids: j[exo.id][i].poids, date: new Date().toISOString() };
  }
  sauver();
  if (!deja && exo.recup && !exo.supersetDebut) {
    Etat.minuteur = { finA: Date.now() + exo.recup * 1000, total: exo.recup, nom: exo.nom, signale: false };
  }
  if (!deja && navigator.vibrate) navigator.vibrate(30);
  rendre();
}

function terminerSeance() {
  const e = Etat.etat;
  const s = seanceCourante();
  if (!s || !e.enCours) return;
  const journal = journalCourant();
  const compte = compterSeries(s, journal);

  if (!toutesValidees(journal)) {
    e.enCours = null;
    Etat.minuteur = null;
    sauver();
    rendre();
    return;
  }
  const reste = compte.total - compte.faites;
  if (reste > 0 && !confirm(`Il reste ${reste} série(s). Terminer la séance quand même ?`)) return;

  const lignes = [];
  const records = [];
  s.exercices.forEach((x) => {
    if (x.cardio) return;
    const faites = (journal[x.id] || []).filter((r) => r.fait);
    const charges = faites.map((r) => r.poids || "?");
    if (charges.length) lignes.push({ nom: x.nom, charges });
    const meilleure = faites.map((r) => nombre(r.poids)).filter((n) => n != null)
      .reduce((m, n) => (m == null || n > m ? n : m), null);
    const r = Etat.reperes[x.nom];
    if (r && r.max != null && meilleure != null && meilleure > r.max) {
      records.push({ nom: x.nom, avant: r.max, apres: meilleure });
    }
  });

  const bilan = { nom: s.nom, faites: compte.faites, total: compte.total, minutes: minutesSeance(), records };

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
  ouvrirModale("fin", bilan);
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
    v.innerHTML = `<p>Aucun programme enregistré pour ${prog.nom}.</p>
      <p class="doux">Les exercices se définissent dans le fichier programmes.js.</p>`;
    c.appendChild(v);
    return;
  }
  if (cles.indexOf(Etat.etat.progActif) < 0) Etat.etat.progActif = cles[0];

  Etat.reperes = calculerReperes();

  const s = prog.seances[Etat.etat.progActif];
  const journal = journalCourant();
  const compte = compterSeries(s, journal);
  const pct = compte.total ? Math.round((compte.faites / compte.total) * 100) : 0;

  const hero = el("section", "hero");
  hero.appendChild(el("div", "hero-date", jourLong()));

  const barre = el("div", "onglets-seance");
  cles.forEach((k) => {
    const b = el("button", "onglet-seance" + (k === Etat.etat.progActif ? " actif" : ""));
    const sk = prog.seances[k];
    b.innerHTML = `<span class="lettre">${k}</span><span>${sk.court || sk.nom}</span>`;
    b.onclick = () => {
      Etat.etat.progActif = k;
      Etat.minuteur = null;
      sauver();
      rendre();
    };
    barre.appendChild(b);
  });
  hero.appendChild(barre);

  hero.appendChild(el("h1", "hero-titre", s.nom));
  const meta = el("div", "hero-meta");
  meta.innerHTML = `<strong class="nb">${compte.faites} / ${compte.total}</strong><span>séries</span><span id="chrono" class="nb"></span>`;
  hero.appendChild(meta);
  const jauge = el("div", "progression");
  const rempli = el("div");
  rempli.style.width = pct + "%";
  jauge.appendChild(rempli);
  hero.appendChild(jauge);
  c.appendChild(hero);
  majChrono();

  const courante = s.exercices.findIndex((x) => !journal[x.id].every((l) => l.fait));
  s.exercices.forEach((exo, i) => c.appendChild(carteExercice(exo, journal[exo.id], i, i === courante)));

  const actions = el("div", "actions");
  const bt = el("button", "action" + (compte.faites ? " primaire" : ""), "Terminer la séance");
  bt.onclick = terminerSeance;
  const bh = el("button", "action etroit", "Historique");
  bh.onclick = () => ouvrirModale("historique");
  actions.appendChild(bt);
  actions.appendChild(bh);
  c.appendChild(actions);

  const pied = el("p", "pied");
  pied.textContent = "Les refs en orange avec un ? ne sont pas explicites dans la feuille de salle. Photographie la machine une fois sur place.";
  c.appendChild(pied);
}

function majChrono() {
  const z = $("#chrono");
  if (!z) return;
  const m = minutesSeance();
  z.textContent = m == null ? "" : "· " + m + " min";
}

function carteExercice(exo, lignes, index, estCourante) {
  const complet = lignes.every((l) => l.fait);
  const record = !exo.cardio && lignes.some((l) => l.fait && estRecord(exo, l.poids));
  const carte = el("section", "carte" + (complet ? " complet" : "") + (estCourante ? " courante" : "") + (exo.supersetFin ? " suite" : ""));

  if (exo.supersetDebut) {
    carte.appendChild(el("div", "superset", "Superset · enchaîne sans repos"));
  }

  const tete = el("div", "tete");
  const g = el("div", "tete-gauche");
  g.appendChild(el("span", "rang", String(index + 1).padStart(2, "0")));
  const titres = el("div");
  titres.appendChild(el("h2", null, exo.nom));
  titres.appendChild(el("p", "muscles", exo.muscles));
  g.appendChild(titres);
  tete.appendChild(g);

  const d = el("div", "tete-droite");
  if (record) d.appendChild(el("span", "badge record", "Record"));
  else if (complet) d.appendChild(el("span", "badge fini", "Fait"));
  d.appendChild(el("span", "ref" + (exo.refSure ? "" : " incertain"), exo.ref + (exo.refSure ? "" : " ?")));
  tete.appendChild(d);
  carte.appendChild(tete);

  if (exo.refNote) carte.appendChild(el("p", "refnote", exo.refNote));

  const barre = el("div", "chiffres");
  const cible = el("div", "cible");
  const rep = Etat.reperes[exo.nom];
  const derniere = Etat.etat.dernieres[exo.id];
  if (exo.cardio) {
    cible.innerHTML = `<div class="gros">${exo.duree}</div><div class="recup">cardio</div>`;
  } else {
    const repos = exo.supersetDebut ? "pas de repos" : (exo.recup ? "repos " + mmss(exo.recup) : "repos libre");
    const chiffre = exo.resume ? exo.resume : `${exo.series}<span>×</span>${exo.reps}`;
    cible.innerHTML = `<div class="gros">${chiffre}</div><div class="recup">${repos}</div>`;
    const dl = el("div", "derniere");
    if (rep && rep.derniere && rep.derniere.length) {
      dl.innerHTML = "Dernière fois <b class=\"nb\"></b>";
      dl.querySelector("b").textContent = rep.derniere.map((x) => (nombre(x) != null ? fmt(nombre(x)) : x)).join(" · ") + " kg";
      cible.appendChild(dl);
    } else if (derniere) {
      dl.innerHTML = "Dernière fois <b class=\"nb\"></b>";
      dl.querySelector("b").textContent = derniere.poids + " kg";
      cible.appendChild(dl);
    }
  }
  barre.appendChild(cible);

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
    bc.innerHTML = corpsSVG(exo.vue, exo.zones[exo.vue], 22);
    bc.setAttribute("aria-label", "Muscles travaillés, " + exo.nom);
    bc.onclick = () => ouvrirModale("corps", exo);
    vignettes.appendChild(bc);
  }

  if (exo.video) {
    const a = el("a", "vignette");
    a.href = "https://www.youtube.com/results?search_query=" + encodeURIComponent(exo.video);
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.setAttribute("aria-label", "Voir la technique en vidéo, " + exo.nom);
    a.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M10.2 8.6 L15.6 12 L10.2 15.4 Z" fill="currentColor" stroke="none"/></svg>`;
    vignettes.appendChild(a);
  }
  barre.appendChild(vignettes);
  carte.appendChild(barre);

  const placeholder = rep && rep.derniere && rep.derniere.length
    ? rep.derniere[rep.derniere.length - 1]
    : (derniere ? derniere.poids : "0");

  const liste = el("div", "series");
  lignes.forEach((ligne, i) => {
    const r = el("div", "serie" + (ligne.fait ? " ok" : ""));
    r.appendChild(el("span", "num", exo.cardio ? "Fait" : (exo.libelleSerie || "S") + (i + 1)));
    if (!exo.cardio && !exo.sansCharge) {
      const champ = el("input");
      champ.type = "number";
      champ.inputMode = "decimal";
      champ.step = "any";
      champ.value = ligne.poids;
      champ.placeholder = placeholder;
      champ.setAttribute("aria-label", "Charge en kg, série " + (i + 1));
      champ.oninput = (ev) => {
        journalCourant()[exo.id][i].poids = ev.target.value;
        sauver();
      };
      const w = el("div", "champ-kg");
      w.appendChild(champ);
      w.appendChild(el("span", "unite", "kg"));
      if (ligne.fait && estRecord(exo, ligne.poids)) w.appendChild(el("span", "pr", "PR"));
      r.appendChild(w);
    }
    const b = el("button", "check");
    b.innerHTML = ICONE_CHECK;
    b.setAttribute("aria-label", ligne.fait ? "Annuler cette série" : "Valider cette série");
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

  const stat = el("section", "carte");
  stat.appendChild(el("div", "etiquette", "Moyenne sur 7 jours"));
  if (moy) {
    const v = el("div", "grand-chiffre");
    v.innerHTML = `${fmt(moy.valeur, 1)}<span>kg</span>`;
    stat.appendChild(v);
    const dernier = tous[tous.length - 1].date;
    const avant = new Date(dernier);
    avant.setDate(avant.getDate() - 7);
    const prec = Store.moyenne7(e, avant.toISOString());
    if (prec) {
      const diff = moy.valeur - prec.valeur;
      const signe = diff > 0.05 ? "+" : (diff < -0.05 ? "-" : "");
      const txt = signe ? `${signe}${fmt(Math.abs(diff), 1)} kg sur une semaine` : "Stable sur une semaine";
      stat.appendChild(el("span", "ecart", txt));
    }
    stat.appendChild(el("p", "doux", `Calculée sur ${moy.n} pesée(s).`));
  } else {
    stat.appendChild(el("p", "doux", "Pas encore de pesée enregistrée."));
  }
  c.appendChild(stat);

  const bloc = el("section", "carte");
  bloc.appendChild(el("h2", null, "Poids du jour"));
  const ligne = el("div", "saisie-poids");
  const champ = el("input");
  champ.type = "number";
  champ.step = "0.1";
  champ.inputMode = "decimal";
  champ.placeholder = tous.length ? String(tous[tous.length - 1].kg) : "72.0";
  champ.setAttribute("aria-label", "Poids du jour en kg");
  if (typeof jour.poids === "number") champ.value = jour.poids;
  const b = el("button", "action compact primaire", "Enregistrer");
  b.onclick = () => {
    const v = nombre(champ.value);
    jour.poids = v;
    sauver();
    rendre();
  };
  ligne.appendChild(champ);
  ligne.appendChild(el("span", "unite", "kg"));
  ligne.appendChild(b);
  bloc.appendChild(ligne);
  bloc.appendChild(el("p", "pied", "Pèse-toi au réveil, à jeun, toujours dans les mêmes conditions."));
  c.appendChild(bloc);

  if (tous.length > 1) {
    const g = el("section", "carte");
    g.appendChild(el("h2", null, "Courbe"));
    g.insertAdjacentHTML("beforeend", courbeSVG(tous.slice(-60)));
    c.appendChild(g);
  }

  c.appendChild(el("p", "pied", "C'est la moyenne qui compte, pas la pesée du jour : le poids varie de plus d'un kilo en 24 heures avec l'eau et la digestion."));
}

function courbeSVG(points) {
  const e = Etat.etat;
  const w = 300, h = 140, m = 6;
  const moyennes = points.map((p) => {
    const r = Store.moyenne7(e, p.date);
    return r ? r.valeur : p.kg;
  });
  const ks = points.map((p) => p.kg).concat(moyennes);
  const min = Math.min.apply(null, ks), max = Math.max.apply(null, ks);
  const span = max - min || 1;
  const x = (i) => m + (i * (w - 2 * m)) / Math.max(1, points.length - 1);
  const y = (k) => h - m - ((k - min) / span) * (h - 2 * m);
  const trace = (vals) => vals.map((k, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(k).toFixed(1)}`).join(" ");
  const brut = trace(points.map((p) => p.kg));
  const lisse = trace(moyennes);
  const aire = `${lisse} L${x(points.length - 1).toFixed(1)} ${h} L${x(0).toFixed(1)} ${h} Z`;
  return `<svg viewBox="0 0 ${w} ${h}" class="courbe" preserveAspectRatio="none" aria-label="Courbe de poids">
    <path d="${aire}" fill="var(--signal-fond)" stroke="none"/>
    <path d="${brut}" fill="none" stroke="var(--doux)" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke" opacity="0.6"/>
    <path d="${lisse}" fill="none" stroke="var(--signal)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
  </svg>
  <div class="bornes"><span>min ${fmt(min, 1)} kg</span><span>max ${fmt(max, 1)} kg</span></div>
  <div class="legende"><span><i style="background:var(--signal)"></i>moyenne 7 j</span><span><i style="background:var(--doux)"></i>pesées</span></div>`;
}

/* --- Bilan --- */

function lundiDe(dateIso) {
  const x = new Date(dateIso + "T12:00:00");
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return aujourdhui(x);
}

function assiduite() {
  const liste = Store.seances(Etat.etat);
  const ilYa = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return aujourdhui(d); };
  const sur7 = liste.filter((s) => s.date >= ilYa(6)).length;
  const sur30 = liste.filter((s) => s.date >= ilYa(29)).length;
  const semaines = new Set(liste.map((s) => lundiDe(s.date)));
  let cur = lundiDe(aujourdhui());
  const precedente = (l) => { const d = new Date(l + "T12:00:00"); d.setDate(d.getDate() - 7); return aujourdhui(d); };
  // La semaine en cours sans seance ne casse pas la serie : elle n'est pas finie.
  if (!semaines.has(cur)) cur = precedente(cur);
  let suite = 0;
  while (semaines.has(cur)) { suite += 1; cur = precedente(cur); }
  return { sur7, sur30, suite, total: liste.length };
}

function rendreBilan(c) {
  const a = assiduite();
  const st = el("section", "carte");
  st.appendChild(el("div", "etiquette", "Assiduité"));
  const t = el("div", "tuiles");
  [
    [a.suite, a.suite > 1 ? "semaines d'affilée" : "semaine d'affilée", true],
    [a.sur7, "séance(s) sur 7 jours"],
    [a.sur30, "séance(s) sur 30 jours"],
    [a.total, "séance(s) au total"],
  ].forEach(([v, lib, neon]) => {
    const d = el("div", "tuile");
    d.appendChild(el("div", "valeur" + (neon ? " neon" : ""), String(v)));
    d.appendChild(el("div", "libelle", lib));
    t.appendChild(d);
  });
  st.appendChild(t);
  c.appendChild(st);

  const b = el("section", "carte");
  b.appendChild(el("h2", null, "Bilan alimentaire"));
  b.insertAdjacentHTML("beforeend", `
    <p class="doux">Phase suivante : journal des repas, objectif calorique et protéines, confronté à la courbe de poids.</p>
    <p class="pied">Les calories brûlées à la salle ne seront pas créditées comme un bonus à manger : elles sont déjà comprises
    dans la dépense quotidienne, et leur estimation se trompe souvent de 30 à 50 pour cent. L'objectif s'ajustera sur la
    courbe de poids réelle, qui est la seule mesure fiable.</p>`);
  c.appendChild(b);

  const r = el("section", "carte");
  r.appendChild(el("h2", null, "Données"));
  const g = el("div", "actions");
  g.style.marginTop = "12px";
  const be = el("button", "action", "Exporter");
  be.style.background = "var(--carte-haut)";
  be.onclick = exporter;
  const bi = el("button", "action", "Importer");
  bi.style.background = "var(--carte-haut)";
  bi.onclick = () => $("#fichier-import").click();
  g.appendChild(be);
  g.appendChild(bi);
  r.appendChild(g);
  r.appendChild(el("p", "pied", "Les données vivent dans ce navigateur, sur cet appareil. Pas de synchronisation entre téléphones : l'export est la sauvegarde et le moyen de transférer."));
  c.appendChild(r);
}

/* --- Modales --- */

function ouvrirModale(type, exo) {
  Etat.modale = { type, exo };
  const f = $("#modale");
  const corps = $("#modale-corps");
  corps.innerHTML = "";
  f.hidden = false;
  $("#modale-fermer").textContent = type === "fin" ? "Bien joué" : "Fermer";

  if (type === "photo") {
    const img = el("img", "photo-pleine");
    img.src = URL.createObjectURL(Etat.photos[exo.id]);
    img.alt = "Machine pour " + exo.nom;
    corps.appendChild(img);
    corps.appendChild(el("div", "titre-modale", exo.nom));
    corps.appendChild(el("div", "doux", "Ref " + exo.ref));
    const g = el("div", "actions");
    g.style.marginTop = "14px";
    const br = el("button", "action", "Remplacer");
    br.style.background = "var(--carte-haut)";
    br.onclick = () => { fermerModale(); choisirPhoto(exo); };
    const bs = el("button", "action", "Supprimer");
    bs.style.background = "var(--carte-haut)";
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
    corps.appendChild(el("p", "pied", "Schéma indicatif. Les zones montrent ce que l'exercice sollicite, pas le détail anatomique."));
  }

  if (type === "historique") {
    corps.appendChild(el("div", "titre-modale", "Historique"));
    const liste = Store.seances(Etat.etat);
    if (!liste.length) {
      corps.appendChild(el("p", "doux", "Rien pour l'instant. Une séance est archivée quand tu appuies sur Terminer la séance."));
    } else {
      liste.forEach((s) => {
        const b = el("div", "bloc-histo");
        const t = el("div", "ligne-histo-tete");
        t.appendChild(el("span", "fort", "Séance " + s.prog));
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

  if (type === "fin") {
    const b = exo;
    const tete = el("div", "fin-tete");
    const rond = el("div", "fin-cercle");
    rond.innerHTML = ICONE_CHECK;
    tete.appendChild(rond);
    tete.appendChild(el("div", "titre-modale", "Séance terminée"));
    tete.appendChild(el("div", "doux", b.nom));
    corps.appendChild(tete);

    const t = el("div", "tuiles");
    const tuiles = [
      [`${b.faites}/${b.total}`, "séries validées", true],
      [b.minutes == null ? "-" : b.minutes + " min", "durée"],
    ];
    tuiles.forEach(([v, lib, neon]) => {
      const d = el("div", "tuile");
      d.appendChild(el("div", "valeur" + (neon ? " neon" : ""), v));
      d.appendChild(el("div", "libelle", lib));
      t.appendChild(d);
    });
    corps.appendChild(t);

    if (b.records.length) {
      const l = el("div", "liste-records");
      l.appendChild(el("div", "etiquette", b.records.length > 1 ? b.records.length + " records battus" : "Record battu"));
      b.records.forEach((r) => {
        const ligne = el("div", "ligne-record");
        ligne.appendChild(el("span", null, r.nom));
        ligne.appendChild(el("span", "chiffre", `${fmt(r.avant)} → ${fmt(r.apres)} kg`));
        l.appendChild(ligne);
      });
      corps.appendChild(l);
    } else {
      corps.appendChild(el("p", "pied", "Pas de nouveau record cette fois. La régularité compte plus que chaque séance prise à part."));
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
  if (!confirm("Importer dans le profil " + programme().nom + " ? Les données actuelles de ce profil seront remplacées.")) return;
  try {
    const paquet = JSON.parse(await fichier.text());
    const bilan = await Transfert.importer(paquet, Etat.etat.profil);
    await charger(Etat.etat.profil);
    alerte(`Import terminé : ${bilan.seances} séance(s), ${bilan.photos} photo(s).`);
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
  $("#minuteur-nom").textContent = fini ? "Repos terminé, série suivante" : "Repos · " + Etat.minuteur.nom;
  $("#minuteur-temps").textContent = fini ? "Go" : mmss(reste);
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
    b.addEventListener("click", () => { Etat.vue = b.dataset.vue; window.scrollTo(0, 0); rendre(); });
  });
  document.addEventListener("visibilitychange", () => { rendreMinuteur(); majChrono(); });
  setInterval(rendreMinuteur, 500);
  setInterval(majChrono, 15000);

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  charger(Store.profilActif());
}

document.addEventListener("DOMContentLoaded", init);
