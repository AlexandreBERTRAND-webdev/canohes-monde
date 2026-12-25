// Voile bleu pâle qui cache les changements de lieu. Une règle : il ne reste à l'écran que tant qu'un voyage en cours le tient ; il tombe dans tous les autres cas.
// La fin ne dépend jamais d'une transition : sur un ordinateur très lent, ou dans un onglet caché, une transition peut n'avancer d'aucune image.
const LIMITE = 20000; // aucun voyage ne le garde plus longtemps : mieux vaut voir le pays se construire qu'un écran vide

export function creeVoile(limite = LIMITE) {
  let d = null, // l'élément de la page
    tenu = 0, // numéro du voyage qui le garde baissé
    attente = 0;
  function element() {
    if (d) return d.style;
    d = document.createElement('div');
    d.id = 'voile';
    d.style.cssText = 'position:fixed;inset:0;z-index:8;background:#cfe8f3;opacity:0;visibility:hidden;pointer-events:none';
    document.body.append(d);
    // onglet retrouvé : un fondu commencé avant n'a plus rien à cacher
    document.addEventListener?.('visibilitychange', () => !tenu && ote());
    return d.style;
  }
  const plusTard = (f, ms) => {
    clearTimeout(attente);
    attente = setTimeout(f, ms);
  };
  function ote() {
    clearTimeout(attente);
    const s = element();
    s.transition = 'none';
    s.opacity = 0;
    s.visibility = 'hidden';
  }
  function eclaircit(ms, courbe) {
    const s = element();
    s.transition = `opacity ${ms}ms ${courbe}`;
    s.opacity = 0;
    plusTard(ote, ms + 60);
  }
  return {
    /** Le voyage `ordre` baisse le voile et le garde. */
    baisse(ordre) {
      tenu = ordre;
      const s = element();
      s.visibility = 'visible';
      s.transition = 'opacity 220ms ease';
      s.opacity = 1;
      plusTard(() => this.leve(), limite);
    },
    /** Le voyage `ordre` est fini, quelle que soit sa fin. Sans effet si un autre voyage tient le voile ; sans numéro : levé quel que soit celui qui le tient. */
    leve(ordre = tenu) {
      if (!tenu || tenu !== ordre) return;
      tenu = 0;
      eclaircit(220, 'ease');
    },
    /** Changement de lieu immédiat : l'image est couverte à l'instant même, puis la nouvelle vue apparaît en fondu. */
    passe(plein, ms, courbe = 'ease') {
      if (tenu) return;
      const s = element();
      s.visibility = 'visible';
      s.transition = 'none';
      s.opacity = 1;
      plusTard(() => eclaircit(ms, courbe), plein);
    },
  };
}
