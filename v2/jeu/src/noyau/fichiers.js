// Nos propres fichiers, lus jusqu'au dernier octet. Une connexion qui se coupe, même au milieu d'un téléchargement, ne doit rien faire perdre :
// un seul fichier de façades manqué donnait des maisons violettes et sans fenêtres jusqu'à la fin de la partie.
const ATTENTES = [500, 1000, 2000, 4000, 5000, 5000], // ms avant de redemander : 17 s en tout
  MUET = 45000; // ms sans un octet, tous fichiers confondus : la connexion est morte (un fichier peut attendre longtemps son tour sur une connexion lente)
export const pause = ms => new Promise(f => setTimeout(f, ms));

let dernier = 0; // heure du dernier octet reçu
/** Attend p, sauf si plus rien n'arrive. */
function garde(p) {
  let veille;
  const muet = new Promise((_, non) => {
    veille = setInterval(() => performance.now() - dernier > MUET && non(new TypeError('Failed to fetch (connexion muette)')), 1000);
  });
  return Promise.race([p, muet]).finally(() => clearInterval(veille));
}

/** Une demande : la réponse complète, ou une erreur. */
async function entier(demande, adresse, options) {
  dernier = performance.now();
  const rep = await garde(demande(adresse, options));
  dernier = performance.now();
  if (!rep.ok || !rep.body) return rep;
  const lecteur = rep.body.getReader(),
    morceaux = [];
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await garde(lecteur.read());
      if (done) break;
      dernier = performance.now();
      morceaux.push(value);
      n += value.length;
    }
  } catch (e) {
    lecteur.cancel().catch(() => {});
    throw e;
  }
  const tout = new Uint8Array(n);
  let o = 0;
  for (const m of morceaux) {
    tout.set(m, o);
    o += m.length;
  }
  return new Response(tout, { status: rep.status, headers: { 'content-type': rep.headers.get('content-type') || 'application/octet-stream' } });
}

/** Panne passagère du serveur, ou trop de demandes à la fois : à redemander. Un fichier absent (404) ne viendra pas. */
const passagere = s => s >= 500 || s === 429 || s === 408;

/** Lit un fichier du jeu et le redemande tant qu'il faut. `demande` : le fetch du navigateur ; `hesite(k)` : appelée avant le k-ième nouvel essai. */
export async function lisSur(demande, adresse, hesite) {
  for (let k = 0; ; k++) {
    try {
      const r = await entier(demande, adresse, k ? { cache: 'reload' } : undefined); // un morceau gardé par le navigateur ne doit pas resservir
      if (r.ok || !passagere(r.status) || k >= ATTENTES.length) return r;
    } catch (e) {
      if (k >= ATTENTES.length) throw e;
    }
    hesite?.(k + 1);
    await pause(ATTENTES[k]);
  }
}

/** Ce qu'il faut pour que le monde ait ses couleurs : si `lis` échoue malgré tout, on joue avec `secours`, et l'on continue de demander ; `arrive` reçoit le vrai le jour où il vient. */
export async function sansFaute(nom, lis, secours, arrive) {
  try {
    return await lis();
  } catch (e) {
    console.warn(nom, ': couleurs simples en attendant,', e.message);
  }
  (async () => {
    for (let k = 0; k < 40; k++) {
      await pause(15000);
      try {
        return arrive(await lis());
      } catch {
        /* pas encore */
      }
    }
  })();
  return secours;
}
