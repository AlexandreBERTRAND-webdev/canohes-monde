"""Conteneur lu par `ouvre` de src/calcul/grille.js : gzip de [u32 longueur du JSON, JSON, bourrage à 4 octets, tableaux], référence d'un tableau : [décalage, nombre, type]."""
import gzip
import json

import numpy as np

TYPES = {"u1": "u8", "u2": "u16", "i2": "i16", "f4": "f32"}


def ecrit(chemin, entete, tabs):
    entete, blob, dec = dict(entete), [], 0
    for k, a in tabs.items():
        a = np.ascontiguousarray(a)
        q = a.tobytes()
        entete[k] = [dec, int(a.size), TYPES[a.dtype.str[1:]]]
        q += b"\0" * (-len(q) % 4)
        blob.append(q)
        dec += len(q)
    j = json.dumps(entete, ensure_ascii=False, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    f = gzip.compress(len(j).to_bytes(4, "little") + j + b"".join(blob), 9, mtime=0)
    open(chemin, "wb").write(f)
    return len(f)


def ouvre(chemin):
    b = gzip.decompress(open(chemin, "rb").read())
    n = int.from_bytes(b[:4], "little")
    e = json.loads(b[4 : 4 + n])
    base = -(-(4 + n) // 4) * 4
    T = {"u8": "u1", "i8": "i1", "u16": "<u2", "i16": "<i2", "i32": "<i4", "u32": "<u4", "f32": "<f4"}
    return e, lambda r: np.frombuffer(b, T[r[2]], r[1], base + r[0])


def plans(nom, v):
    """Entiers (signe replié : 0, -1, 1, -2...) rangés en trois plans d'octets : nom0, nom1, nom2."""
    v = np.asarray(v, "i8")
    v = np.where(v >= 0, 2 * v, -2 * v - 1)
    assert v.max(initial=0) < 1 << 24, (nom, v.max())
    return {f"{nom}{p}": ((v >> (8 * p)) & 255).astype("u1") for p in range(3)}


def ecarts(v):
    return np.diff(np.asarray(v, "i8"), prepend=0)
