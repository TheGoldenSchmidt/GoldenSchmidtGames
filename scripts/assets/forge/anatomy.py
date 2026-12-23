"""
Heads and hands of the forge figures: the anatomy of Quaternius' Universal Base Characters (CC0),
posed into fists and moved bone by bone onto the Max skeleton. Reshaped per figure afterwards.
"""
import os
import numpy as np
from glb import Gltf
from shapes import normals, smoothstep, tris, v3

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
BASE = os.path.join(REPO, "src/3DModels/Universal Base Characters[Standard]/Base Characters/Godot - UE/Superhero_Male_FullBody.gltf")
MOVES = os.path.join(REPO, "src/3DModels/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb")
RIG = os.path.join(REPO, "public/models/max_hornhelm.glb")

BONES = ["Root", "Hips", "Spine", "Chest", "UpperChest", "Neck", "Head",
         "ShoulderL", "UpperArmL", "LowerArmL", "HandL", "ThumbL", "FingersL", "ShoulderR", "UpperArmR", "LowerArmR", "HandR", "ThumbR", "FingersR",
         "UpperLegL", "LowerLegL", "FootL", "ToesL", "UpperLegR", "LowerLegR", "FootR", "ToesR"]
B = {b: i for i, b in enumerate(BONES)}
JOINT = {b: Gltf(RIG).at(b) if b != "Root" else np.zeros(3) for b in BONES}


def weld(V, F, *extra):
    """Merges vertices at the same place (seams of the source's texture)."""
    key = np.round(V * 2e4).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    F = inv.ravel()[F]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    return (V[first], F) + tuple(e[first] for e in extra)


class Base:
    """The base man in his own skeleton with closed fists; `W` weights per source bone."""

    def __init__(self, fist=1.0):
        g = Gltf(BASE)
        grip = Gltf(MOVES).pose("Punch_Cross", 0)
        hand = ("index", "middle", "ring", "pinky", "thumb")
        pose = {}
        for name, p in grip.items():
            if name.startswith(hand):
                a = np.array(g.nodes[g.index[name]].get("rotation", [0, 0, 0, 1]), float)
                b = np.array(p["rotation"], float)
                b = -b if a @ b < 0 else b
                q = a + (b - a) * fist
                pose[name] = {"rotation": q / np.linalg.norm(q)}
        self.g, self.parts = g, {}
        for n in g.nodes:
            if "mesh" not in n or "skin" not in n:
                continue
            skin = g.json["skins"][n["skin"]]
            inverse = g.array(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
            names = [g.nodes[j]["name"] for j in skin["joints"]]
            M = np.stack([g.world(j, pose) @ inverse[i] for i, j in enumerate(skin["joints"])])
            Vs, Fs, Ws, UVs, at = [], [], [], [], 0
            for p in g.json["meshes"][n["mesh"]]["primitives"]:
                a = p["attributes"]
                V, J, w = g.array(a["POSITION"]), g.raw(a["JOINTS_0"]).astype(int), g.array(a["WEIGHTS_0"])
                w /= w.sum(1, keepdims=True)
                H = np.concatenate([V, np.ones((len(V), 1))], 1)
                Vs.append(np.einsum("nk,nkij,nj->ni", w, M[J], H)[:, :3])
                full = np.zeros((len(V), len(names)))
                np.add.at(full, (np.arange(len(V))[:, None], J), w)
                Ws.append(full)
                UVs.append(g.array(a["TEXCOORD_0"]))
                Fs.append(g.raw(p["indices"]).reshape(-1, 3).astype(np.int64) + at)
                at += len(V)
            self.parts[n["name"]] = (np.concatenate(Vs), np.concatenate(Fs), np.concatenate(Ws), np.concatenate(UVs), names)

    def at(self, bone):
        return self.g.at(bone)

    def pick(self, part, keep):
        """Submesh whose vertices satisfy keep(V, weight-of(names))."""
        V, F, W, UV, names = self.parts[part]
        of = lambda *wanted: W[:, [i for i, n in enumerate(names) if any(n.startswith(w) for w in wanted)]].sum(1)
        ok = keep(V, of)
        F = F[ok[F].all(1)]
        used = np.unique(F)
        back = np.full(len(V), -1)
        back[used] = np.arange(len(used))
        return V[used], back[F], W[used], UV[used]


def head(scale=1.2, lift=0.0, forward=.012, neck=1.40):
    """
    Head with neck on the Max skeleton: (V, F, UV). The source's Head bone lands on Max' Head bone;
    `scale` in x, y, z. The neck runs down to `neck` metres and is hidden in the collar.
    """
    b = Base()
    V, F, W, UV = b.pick("SuperHero_Male", lambda V, of: (of("Head", "neck") > .3) | ((V[:, 1] > 1.47) & (np.abs(V[:, 0]) < .13)))
    pivot = b.at("Head")
    s = np.asarray(scale, float) * np.ones(3)

    def place(X):
        return ((X - pivot) * s + JOINT["Head"] + np.array([0, lift, forward])).astype(np.float32)
    parts = {"skin": (place(V), F.astype(np.int32), UV)}
    for name, key in (("Eyes", "eyes"), ("Eyebrows", "brows")):
        v, f, _, uv = b.pick(name, lambda V, of: np.ones(len(V), bool))
        parts[key] = (place(v), f.astype(np.int32), uv)
    return parts


def fist(scale=1.18, sleeve=.60, curl=1.0):
    """Left fist with wrist on Max' hand: (V, F, W over BONES). Cut off at x = `sleeve` (forearm)."""
    b = Base(curl)
    wrist = b.at("hand_l")
    V, F, W, UV = b.pick("SuperHero_Male", lambda V, of: of("hand_l", "index_", "middle_", "ring_", "pinky_", "thumb_") * (V[:, 0] > 0) + (V[:, 0] > wrist[0] - .16) * (V[:, 1] > 1.2) > .5)
    names = b.parts["SuperHero_Male"][4]
    group = lambda *ws: W[:, [i for i, n in enumerate(names) if any(n.startswith(w) for w in ws)]].sum(1)
    fingers, thumb = group("index_", "middle_", "ring_", "pinky_"), group("thumb_")
    out = ((V - wrist) * np.asarray(scale) + JOINT["HandL"]).astype(np.float32)
    keep = out[:, 0] > sleeve
    F = F[keep[F].all(1)]
    used = np.unique(F)
    back = np.full(len(out), -1)
    back[used] = np.arange(len(used))
    w = np.zeros((len(used), len(BONES)), np.float32)
    lower = 1 - smoothstep(JOINT["HandL"][0] - .035, JOINT["HandL"][0] + .02, out[used, 0])
    w[:, B["FingersL"]] = fingers[used]
    w[:, B["ThumbL"]] = thumb[used]
    rest = 1 - w.sum(1)
    w[:, B["LowerArmL"]] = rest * lower
    w[:, B["HandL"]] = rest * (1 - lower)
    return out[used], back[F].astype(np.int32), w
