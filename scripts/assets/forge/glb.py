"""Reading glTF meshes, skins and animations into numpy, and writing the finished figure as one GLB."""
import base64
import json
import os
import struct
import numpy as np

TYPES = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
SIZES = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


class Gltf:
    def __init__(self, path):
        data = open(path, "rb").read()
        if data[:4] == b"glTF":
            n = struct.unpack("<I", data[12:16])[0]
            self.json = json.loads(data[20:20 + n])
            self.buffers = [data[28 + n:]]
        else:
            self.json = json.loads(data)
            self.buffers = []
            for b in self.json["buffers"]:
                u = b["uri"]
                self.buffers.append(base64.b64decode(u.split(",")[1]) if u.startswith("data:") else open(os.path.join(os.path.dirname(path), u), "rb").read())
        self.nodes = self.json["nodes"]
        self.parent = {c: i for i, n in enumerate(self.nodes) for c in n.get("children", [])}
        self.index = {n.get("name"): i for i, n in enumerate(self.nodes)}

    def raw(self, i):
        a = self.json["accessors"][i]
        v = self.json["bufferViews"][a["bufferView"]]
        t, k = np.dtype(TYPES[a["componentType"]]), SIZES[a["type"]]
        at = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        stride = v.get("byteStride") or t.itemsize * k
        buf = self.buffers[v.get("buffer", 0)]
        if stride == t.itemsize * k:
            return np.frombuffer(buf, t, a["count"] * k, at).reshape(-1, k).copy()
        return np.stack([np.frombuffer(buf, t, k, at + j * stride) for j in range(a["count"])])

    def array(self, i):
        a = self.json["accessors"][i]
        x = self.raw(i).astype(np.float64)
        if a.get("normalized"):
            x = np.maximum(x / np.iinfo(TYPES[a["componentType"]]).max, -1)
        return x

    def local(self, i, pose=None):
        n = self.nodes[i]
        if "matrix" in n:
            return np.array(n["matrix"], float).reshape(4, 4).T
        p = (pose or {}).get(n.get("name"), {})
        M = np.eye(4)
        M[:3, :3] = quat(p.get("rotation", n.get("rotation", [0, 0, 0, 1]))) * np.array(n.get("scale", [1, 1, 1]))
        M[:3, 3] = p.get("translation", n.get("translation", [0, 0, 0]))
        return M

    def world(self, i, pose=None):
        M = self.local(i, pose)
        while i in self.parent:
            i = self.parent[i]
            M = self.local(i, pose) @ M
        return M

    def at(self, name):
        return self.world(self.index[name])[:3, 3]

    def pose(self, clip, t):
        """Rotations of a clip's nodes at time t (nearest key)."""
        a = next(a for a in self.json["animations"] if a["name"] == clip)
        out = {}
        for c in a["channels"]:
            if c["target"]["path"] == "rotation":
                s = a["samplers"][c["sampler"]]
                k = int(np.argmin(np.abs(self.array(s["input"])[:, 0] - t)))
                out[self.nodes[c["target"]["node"]]["name"]] = {"rotation": self.array(s["output"])[k]}
        return out


def quat(q):
    x, y, z, w = np.asarray(q, float) / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


class Writer:
    """One GLB: accessors, images and nodes appended one by one."""

    def __init__(self):
        self.json = {"asset": {"version": "2.0", "generator": "GoldenSchmidtGames forge"}, "scene": 0, "scenes": [{"nodes": []}], "nodes": [], "meshes": [], "materials": [],
                     "accessors": [], "bufferViews": [], "animations": [], "skins": [], "images": [], "textures": [], "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}]}
        self.bin = bytearray()

    def view(self, data, target=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        v = {"buffer": 0, "byteOffset": len(self.bin), "byteLength": len(data)}
        if target:
            v["target"] = target
        self.bin += data
        self.json["bufferViews"].append(v)
        return len(self.json["bufferViews"]) - 1

    def accessor(self, x, kind, target=None, normalized=False, bounds=False):
        x = np.asarray(x)
        code = next(c for c, t in TYPES.items() if t == x.dtype.type)
        size = x.dtype.itemsize * (x.shape[1] if x.ndim > 1 else 1)
        packed = x
        if target == 34962 and size % 4:
            if x.dtype.itemsize != 1:
                raise ValueError("Eckpunktdaten brauchen 4-Byte-Schritte")
            packed = np.pad(x, ((0, 0), (0, 4 - size)))
        a = {"bufferView": self.view(packed.tobytes(), target), "componentType": code, "count": len(x), "type": kind}
        if packed is not x:
            self.json["bufferViews"][-1]["byteStride"] = 4
        if normalized:
            a["normalized"] = True
        if bounds:
            a["min"] = np.atleast_1d(x.min(0)).astype(float).tolist()
            a["max"] = np.atleast_1d(x.max(0)).astype(float).tolist()
        self.json["accessors"].append(a)
        return len(self.json["accessors"]) - 1

    def extension(self, name, required=False):
        for key in ("extensionsUsed", "extensionsRequired")[:2 if required else 1]:
            if name not in self.json.setdefault(key, []):
                self.json[key].append(name)

    def texture(self, data, mime, name):
        self.json["images"].append({"bufferView": self.view(data), "mimeType": mime, "name": name})
        self.json["textures"].append({"source": len(self.json["images"]) - 1, "sampler": 0, "name": name})
        return len(self.json["textures"]) - 1

    def save(self, path):
        for k in [k for k, v in self.json.items() if v == [] and k != "nodes"]:
            del self.json[k]
        while len(self.bin) % 4:
            self.bin.append(0)
        self.json["buffers"] = [{"byteLength": len(self.bin)}]
        text = json.dumps(self.json, separators=(",", ":"), ensure_ascii=False).encode()
        text += b" " * (-len(text) % 4)
        with open(path, "wb") as f:
            f.write(struct.pack("<4sIIII", b"glTF", 2, 12 + 8 + len(text) + 8 + len(self.bin), len(text), 0x4E4F534A) + text)
            f.write(struct.pack("<II", len(self.bin), 0x004E4942) + bytes(self.bin))
        return os.path.getsize(path)
