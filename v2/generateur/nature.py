"""Domaine Nature : eau, nature du sol, cultures, arbres. Le travail est dans nature_eau, nature_sol, nature_cultures et nature_arbres.
Ce que le bloc reçoit : ctx.Z creusé sous l'eau, ctx.sol, couche `eau`, meta['arbres'], meta['sens'], leger['arbres'].
Pour la version légère, nature_eau.leger(ctx) rend l'eau simplifiée."""
import nature_arbres
import nature_cultures
import nature_eau
import nature_sol


def preparer(ctx):
    nature_eau.preparer(ctx)


def construire(ctx):
    nature_eau.ruisseaux(ctx)                                   # avant la nature du sol : leurs galets y sont peints
    nature_sol.construire(ctx, ctx.eau)
    nature_eau.nappes(ctx)
    nature_eau.piscines(ctx)
    nature_cultures.construire(ctx)
    nature_arbres.construire(ctx)
