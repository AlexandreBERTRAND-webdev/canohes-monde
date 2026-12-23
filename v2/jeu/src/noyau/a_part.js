// Calculs du démarrage menés hors du fil principal, pendant qu'il prépare le reste.
/**
 * Rend une version de `f` qui tourne dans un travailleur. `f` doit se suffire à elle-même (ni import ni variable du module) : c'est son texte qui part.
 * donne(resultat) : ce qui est cédé au retour au lieu d'être copié. Si le travailleur est refusé ou échoue, le même calcul se fait ici.
 * dure : le travailleur reste là d'une demande à l'autre (ce qui sert aussi en pleine partie).
 */
export function aPart(f, donne = () => [], dure = false) {
  let w = null, // travailleur ; false : refusé
    adresse,
    suite = 0;
  const attendus = new Map();
  const cree = () => {
    try {
      adresse = URL.createObjectURL(
        new Blob([`const f = ${f}, donne = ${donne}; self.onmessage = async ({ data: { id, a } }) => { try { const r = await f(...a); self.postMessage({ id, r }, donne(r)); } catch (e) { self.postMessage({ id, erreur: String(e) }); } };`], {
          type: 'text/javascript',
        }),
      );
      w = new Worker(adresse);
    } catch {
      w = false;
      return;
    }
    w.onmessage = ({ data }) => {
      attendus.get(data.id)?.(data);
      attendus.delete(data.id);
      if (dure || attendus.size) return;
      w.terminate(); // un calcul demandé plus tard en refera un
      URL.revokeObjectURL(adresse);
      w = null;
    };
    w.onerror = e => {
      e.preventDefault?.();
      w = false;
      for (const oui of attendus.values()) oui({ erreur: 'travailleur tombé' });
      attendus.clear();
    };
  };
  return async a => {
    if (w === null) cree();
    const rep = w && (await new Promise(oui => {
      attendus.set(++suite, oui);
      w.postMessage({ id: suite, a });
    }));
    return rep?.r || f(...a);
  };
}
