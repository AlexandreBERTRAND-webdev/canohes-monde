"""Routes : chaussées, trottoirs, marquage, ouvrages, voies ferrées. Le réseau et le relief sont préparés par relief.py.

Découpage : routes_reseau (tracé et profils), routes_surface (géométrie en plan), routes_maille (triangles),
routes_marquage (peinture), routes_ouvrages (ponts, tunnels, glissières, péages), routes_rail (voies ferrées)."""
import routes_maille
import routes_marquage
import routes_ouvrages
import routes_rail


def construire(ctx):
    vo = getattr(ctx, "voirie", None)
    if vo is None:
        raise RuntimeError("relief.preparer doit passer avant routes.construire")
    if not vo.voies:
        ctx.meta["routes"] = []
        routes_rail.construire(ctx)
        return
    routes_marquage.prepare(ctx)
    vo.contour = routes_maille.Contour(vo.contour0)
    for etape in (routes_maille.bandes, routes_maille.raccords, routes_maille.trottoirs, routes_maille.ilots, routes_maille.accotements, routes_marquage.construire,
                  routes_ouvrages.construire, routes_rail.construire):
        etape(ctx)
        ctx.journal("routes :", etape.__module__.split("_")[-1], etape.__name__)
    _sols(ctx)
    routes_maille.exporte(ctx)


def _sols(ctx):
    """Nature du sol sous la voirie : enrobé sous les chaussées (cache les fentes), terre battue sous les chemins."""
    vo = ctx.voirie
    chemins = [routes_maille.LineString(v.P).buffer(v.l / 2) for v in vo.voies if v.niv == 0 and v.n == 5]
    ctx.peint_sol([vo.accotements], 16)
    ctx.peint_sol(chemins, 16)
    ctx.peint_sol([vo.trottoirs, vo.bords], 10)
    routes = vo.E0.buffer(-0.7)
    if chemins:
        import shapely
        routes = routes.difference(shapely.union_all(chemins))
    ctx.peint_sol(routes, 10)
    for q in vo.ilots:
        if "sol" in q:
            ctx.peint_sol(q["poly"].buffer(-0.7), q["sol"])
    ctx.peint_sol([routes_maille.LineString(v.P).buffer(v.l / 2 + 1.0) for v in ctx.reseau.voies if v.n == 7 and v.niv == 0], 17)
