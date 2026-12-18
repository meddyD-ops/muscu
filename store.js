/* Couche de donnees.
   Principes :
   - un profil = un espace isole, rien ne se melange entre Meddy et Axelle
   - tout est range par journee (AAAA-MM-JJ), pour que seances, poids et plus tard repas
     tombent sur la meme ligne de temps
   - le schema est versionne : migrer() fait evoluer les donnees existantes sans les perdre
   - les textes et nombres vivent dans localStorage, les photos dans IndexedDB */

const SCHEMA = 1;
const PREFIXE = "muscu.v1";
const CLE_PROFIL = PREFIXE + ".profilActif";

function aujourdhui(d) {
  const x = d ? new Date(d) : new Date();
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

function etatNeuf(profil) {
  return {
    schema: SCHEMA,
    profil,
    progActif: "A",
    enCours: null,          // { prog, debut, journal: { idExo: [{ poids, fait }] } }
    dernieres: {},          // { idExo: { poids, date } }
    journees: {},           // { "AAAA-MM-JJ": { seances: [], repas: [], poids: null } }
    reglages: {},           // objectifs caloriques et proteines, phase 2
  };
}

function migrer(etat) {
  if (!etat || typeof etat !== "object") return null;
  // Point d'entree des futures migrations : if (etat.schema < 2) { ... etat.schema = 2; }
  if (!etat.journees) etat.journees = {};
  if (!etat.dernieres) etat.dernieres = {};
  if (!etat.reglages) etat.reglages = {};
  etat.schema = SCHEMA;
  return etat;
}

const Store = {
  profil: "meddy",

  profilActif() {
    try {
      return localStorage.getItem(CLE_PROFIL) || "meddy";
    } catch (e) {
      return "meddy";
    }
  },

  setProfilActif(p) {
    this.profil = p;
    try { localStorage.setItem(CLE_PROFIL, p); } catch (e) {}
  },

  cle(profil) {
    return `${PREFIXE}.${profil || this.profil}`;
  },

  charger(profil) {
    const p = profil || this.profil;
    try {
      const brut = localStorage.getItem(this.cle(p));
      if (!brut) return etatNeuf(p);
      return migrer(JSON.parse(brut)) || etatNeuf(p);
    } catch (e) {
      console.error("Lecture impossible", e);
      return etatNeuf(p);
    }
  },

  enregistrer(etat) {
    try {
      localStorage.setItem(this.cle(etat.profil), JSON.stringify(etat));
      return true;
    } catch (e) {
      console.error("Ecriture impossible", e);
      return false;
    }
  },

  journee(etat, date) {
    const d = date || aujourdhui();
    if (!etat.journees[d]) etat.journees[d] = { seances: [], repas: [], poids: null };
    return etat.journees[d];
  },

  /* Seances archivees, de la plus recente a la plus ancienne */
  seances(etat) {
    const sorties = [];
    Object.keys(etat.journees).sort().reverse().forEach((d) => {
      (etat.journees[d].seances || []).forEach((s) => sorties.push({ date: d, ...s }));
    });
    return sorties;
  },

  /* Suivi du poids de corps, du plus ancien au plus recent */
  poids(etat) {
    return Object.keys(etat.journees).sort()
      .filter((d) => typeof etat.journees[d].poids === "number")
      .map((d) => ({ date: d, kg: etat.journees[d].poids }));
  },

  /* Moyenne glissante sur 7 jours : une pesee isolee ne veut rien dire,
     le poids varie de plus d'un kilo en 24 heures avec l'eau et la digestion. */
  moyenne7(etat, finIso) {
    const tous = this.poids(etat);
    if (!tous.length) return null;
    const fin = finIso ? new Date(finIso) : new Date(tous[tous.length - 1].date);
    const debut = new Date(fin);
    debut.setDate(debut.getDate() - 6);
    const dans = tous.filter((p) => {
      const d = new Date(p.date);
      return d >= debut && d <= fin;
    });
    if (!dans.length) return null;
    return { valeur: dans.reduce((s, p) => s + p.kg, 0) / dans.length, n: dans.length };
  },
};

/* --- Photos : IndexedDB, parce que localStorage plafonne vers 5 Mo sur iPhone --- */

const Photos = {
  bd: null,

  ouvrir() {
    if (this.bd) return Promise.resolve(this.bd);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open("muscu", 1);
      req.onupgradeneeded = () => {
        const bd = req.result;
        if (!bd.objectStoreNames.contains("photos")) bd.createObjectStore("photos");
      };
      req.onsuccess = () => { this.bd = req.result; resolve(this.bd); };
      req.onerror = () => reject(req.error);
    });
  },

  cle(profil, idExo) { return `${profil}:${idExo}`; },

  async lire(profil, idExo) {
    const bd = await this.ouvrir();
    return new Promise((resolve) => {
      const req = bd.transaction("photos", "readonly").objectStore("photos").get(this.cle(profil, idExo));
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  },

  async toutes(profil) {
    const bd = await this.ouvrir();
    return new Promise((resolve) => {
      const out = {};
      const st = bd.transaction("photos", "readonly").objectStore("photos");
      const req = st.openCursor();
      req.onsuccess = () => {
        const c = req.result;
        if (!c) return resolve(out);
        const k = String(c.key);
        if (k.startsWith(profil + ":")) out[k.slice(profil.length + 1)] = c.value;
        c.continue();
      };
      req.onerror = () => resolve(out);
    });
  },

  async ecrire(profil, idExo, blob) {
    const bd = await this.ouvrir();
    return new Promise((resolve, reject) => {
      const tx = bd.transaction("photos", "readwrite");
      tx.objectStore("photos").put(blob, this.cle(profil, idExo));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  },

  async supprimer(profil, idExo) {
    const bd = await this.ouvrir();
    return new Promise((resolve) => {
      const tx = bd.transaction("photos", "readwrite");
      tx.objectStore("photos").delete(this.cle(profil, idExo));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  },
};

/* --- Compression d'une photo prise au telephone --- */

async function compresserImage(fichier, max = 640, qualite = 0.62) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(fichier, { imageOrientation: "from-image" });
  } catch (e) {
    bitmap = await createImageBitmap(fichier);
  }
  const ratio = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const cv = document.createElement("canvas");
  cv.width = Math.round(bitmap.width * ratio);
  cv.height = Math.round(bitmap.height * ratio);
  cv.getContext("2d").drawImage(bitmap, 0, 0, cv.width, cv.height);
  return new Promise((resolve) => cv.toBlob(resolve, "image/jpeg", qualite));
}

/* --- Export et import : sauvegarde, et transfert entre appareils --- */

function blobVersDataUrl(blob) {
  return new Promise((resolve) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.readAsDataURL(blob);
  });
}

async function dataUrlVersBlob(d) {
  return (await fetch(d)).blob();
}

const Transfert = {
  async exporter(profil) {
    const etat = Store.charger(profil);
    const photos = await Photos.toutes(profil);
    const photosEncodees = {};
    for (const id of Object.keys(photos)) {
      photosEncodees[id] = await blobVersDataUrl(photos[id]);
    }
    return {
      schema: SCHEMA,
      source: "muscu-web",
      profil,
      exporteLe: new Date().toISOString(),
      etat,
      photos: photosEncodees,
    };
  },

  /* Accepte le format de cette app et celui exporte depuis l'artefact Claude */
  async importer(paquet, profil) {
    if (!paquet || typeof paquet !== "object") throw new Error("Fichier illisible");
    let etat;
    let photos = paquet.photos || {};

    if (paquet.source === "artefact-claude") {
      etat = etatNeuf(profil);
      etat.dernieres = paquet.dernieres || {};
      (paquet.historique || []).forEach((s) => {
        const d = aujourdhui(s.date);
        const j = Store.journee(etat, d);
        j.seances.push({
          prog: s.seance,
          debut: s.date,
          fin: s.date,
          lignes: s.lignes || [],
          origine: "artefact",
        });
      });
    } else if (paquet.etat) {
      etat = migrer(paquet.etat);
      etat.profil = profil;
    } else {
      throw new Error("Format non reconnu");
    }

    if (!Store.enregistrer(etat)) throw new Error("Enregistrement refuse par le navigateur");

    let photosOk = 0;
    for (const id of Object.keys(photos)) {
      try {
        await Photos.ecrire(profil, id, await dataUrlVersBlob(photos[id]));
        photosOk += 1;
      } catch (e) {
        console.error("Photo ignoree", id, e);
      }
    }
    return { seances: Store.seances(etat).length, photos: photosOk };
  },
};
