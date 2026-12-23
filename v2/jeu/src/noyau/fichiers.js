// Nos propres fichiers, lus jusqu'au dernier octet. Une connexion qui se coupe, même au milieu d'un téléchargement, ne doit rien faire perdre :
// un seul fichier de façades manqué donnait des maisons violettes et sans fenêtres jusqu'à la fin de la partie.
const ATTENTES = [500, 1000, 2000, 4000, 5000, 5000], // ms avant de redemander : 17 s en tout, puis toutes les 5 s si la connexion est coupée
  PATIENCE = 120000, // ms : au-delà, on renonce même sans connexion
  MUET = 45000; // ms sans un octet, tous fichiers confondus : la connexion est morte (un fichier peut attendre longtemps son tour sur une connexion lente)
export const pause = ms => new Promise(f => setTimeout(f, ms));

let dernier = 0; // heure de la dernière nouvelle du réseau, ou de la dernière demande
/** Attend p, sauf si plus rien n'arrive. */
function garde(p) {
  let veille;
  const muet = new Promise((_, non) => {
    veille = setInterval(() => performance.now() - dernier > MUET && non(new TypeError('Failed to fetch (connexion muette)')), 1000);
  });
  return Promise.race([p, muet]).finally(() => clearInterval(veille));
}

/** Une demande : la réponse complète, ou une erreur. Abandonnée, elle est annulée : une demande morte occuperait une des six places du navigateur. */
async function entier(demande, adresse, options) {
  const arret = typeof AbortController === 'undefined' ? null : new AbortController();
  dernier = performance.now();
  try {
    const rep = await garde(demande(adresse, { ...options, signal: arret?.signal }));
    dernier = performance.now();
    if (!rep.ok || !rep.body) return rep;
    const lecteur = rep.body.getReader(),
      morceaux = [];
    let n = 0;
    for (;;) {
      const { done, value } = await garde(lecteur.read());
      if (done) break;
      dernier = performance.now();
      morceaux.push(value);
      n += value.length;
    }
    const tout = new Uint8Array(n);
    let o = 0;
    for (const m of morceaux) {
      tout.set(m, o);
      o += m.length;
    }
    return new Response(tout, { status: rep.status, headers: { 'content-type': rep.headers.get('content-type') || 'application/octet-stream' } });
  } catch (e) {
    arret?.abort();
    throw e;
  }
}

/** Panne passagère du serveur, ou trop de demandes à la fois : à redemander. Un fichier absent (404) ne viendra pas. */
const passagere = s => s >= 500 || s === 429 || s === 408;

/** Internet répond-il ? Un tout petit fichier du jeu, sans passer par ce que le navigateur a gardé. */
export const connecte = demande => {
  dernier = performance.now();
  return garde(demande('icones/icone.svg', { method: 'HEAD', cache: 'no-store' })).then(
    r => r.ok,
    () => false,
  );
};

/**
 * Lit un fichier du jeu et le redemande tant qu'il faut. Si lui seul ne vient pas, on renonce après 17 s et le jeu se passe de lui ; si c'est la connexion, on attend son retour.
 * `demande` : le fetch du navigateur ; `hesite(k, coupe)` : appelée avant le k-ième nouvel essai, `coupe` quand la connexion est perdue.
 */
export async function lisSur(demande, adresse, hesite) {
  const t0 = performance.now();
  for (let k = 0, fin = false; ; k++) {
    let r, erreur;
    try {
      r = await entier(demande, adresse, k ? { cache: 'reload' } : undefined); // un morceau gardé par le navigateur ne doit pas resservir
      if (r.ok || !passagere(r.status)) return r;
    } catch (e) {
      erreur = e;
    }
    if (k >= ATTENTES.length) {
      if (fin || performance.now() - t0 > PATIENCE) {
        if (r) return r;
        throw erreur;
      }
      if ((fin = await connecte(demande))) continue; // la connexion marche, ou vient de revenir : un dernier essai
    }
    hesite?.(k + 1, k >= ATTENTES.length);
    await pause(ATTENTES[k] ?? 5000);
  }
}

/** Redemande jusqu'à ce que ça vienne, toutes les 15 s, pendant dix minutes. */
export async function insiste(lis) {
  for (let k = 0; ; k++) {
    try {
      return await lis();
    } catch (e) {
      if (k > 40) throw e;
    }
    await pause(15000);
  }
}

/** Ce qu'il faut pour que le monde ait ses couleurs : si `lis` échoue malgré tout, on joue avec `secours`, et l'on continue de demander ; `arrivee` reçoit le vrai le jour où il vient. */
export async function sansFaute(nom, lis, secours, arrivee) {
  try {
    return await lis();
  } catch (e) {
    console.warn(nom, ': couleurs simples en attendant,', e.message);
  }
  pause(15000)
    .then(() => insiste(lis))
    .then(arrivee)
    .catch(e => console.warn(nom, ':', e.message));
  return secours;
}
