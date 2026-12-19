"""Doomstadt 3D set — built procedurally in Blender 5.3 and exported as GLB.

The GLB is the real 3D background loaded by the three.js scene in
`remotion/three/doomWorld.ts` (GLTFLoader).  Geometry is authored in three.js
coordinates (X right, Y up, Z toward camera) and converted to Blender's Z-up
frame for export; the glTF exporter converts it back.

Groups (object name prefix):
  world__<Mat>    plaza, houses, castle, statue, props, lamps, trees, mountains
  machine__<Mat>  the intact Doomsday reactor + countdown clock
  wreck__<Mat>    the wrecked reactor used after the thud
  clocktext       extruded "10:00" sign (emissive)

Run:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background ^
      --python productions/my-short-3d/blender/build_doomstadt.py
"""
import bpy
import bmesh
import math
import json
import os
import random
import sys
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
GLB = os.path.join(ROOT, "public", "models", "doomstadt.glb")
BLEND = os.path.join(HERE, "doomstadt.blend")
PREVIEW = os.path.join(HERE, "previews", "doomstadt_preview.png")
MANIFEST = os.path.join(HERE, "manifest.json")
os.makedirs(os.path.dirname(GLB), exist_ok=True)
os.makedirs(os.path.dirname(PREVIEW), exist_ok=True)

random.seed(1932)

# three.js coords (right handed, Y up) -> Blender coords (Z up)
# glTF exporter maps Blender (Xb, Yb, Zb) -> glTF (Xb, Zb, -Yb)
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
UP = Matrix.Rotation(-math.pi / 2, 4, "X")  # local +Z -> +Y in our three.js frame

# material name -> Principled base colour (sRGB 0..1) ; JS overrides colours/textures
MAT_COL = {
    "M_Cobble": (0.42, 0.38, 0.45), "M_Ground": (0.36, 0.40, 0.30),
    "M_PlasterCream": (0.92, 0.84, 0.64), "M_PlasterOchre": (0.86, 0.60, 0.30),
    "M_PlasterSage": (0.52, 0.68, 0.50), "M_PlasterRose": (0.82, 0.48, 0.44),
    "M_PlasterBlue": (0.42, 0.58, 0.74), "M_PlasterLilac": (0.66, 0.54, 0.74),
    "M_Timber": (0.22, 0.14, 0.09), "M_Door": (0.34, 0.19, 0.10), "M_RoughWood": (0.42, 0.28, 0.16),
    "M_RoofTeal": (0.12, 0.40, 0.44), "M_RoofRed": (0.62, 0.24, 0.18),
    "M_RoofSlate": (0.24, 0.28, 0.40), "M_Brick": (0.55, 0.28, 0.22),
    "M_Stone": (0.58, 0.55, 0.52), "M_StoneLight": (0.82, 0.76, 0.62),
    "M_StoneDark": (0.28, 0.27, 0.36), "M_Patina": (0.30, 0.56, 0.46),
    "M_WindowFrame": (0.88, 0.82, 0.70),
    "M_ClothRed": (0.76, 0.22, 0.20), "M_ClothCream": (0.94, 0.86, 0.68),
    "M_ClothGreen": (0.12, 0.42, 0.25), "M_ClothPurple": (0.36, 0.20, 0.50),
    "M_Metal": (0.62, 0.66, 0.72), "M_MetalDark": (0.20, 0.22, 0.29),
    "M_Brass": (0.82, 0.62, 0.24), "M_Copper": (0.72, 0.40, 0.22),
    "M_Rust": (0.46, 0.28, 0.18), "M_Bark": (0.34, 0.24, 0.16),
    "M_Leaves": (0.22, 0.44, 0.22), "M_LeavesGold": (0.66, 0.46, 0.14),
    "M_Mountain": (0.30, 0.32, 0.48), "M_Ink": (0.03, 0.02, 0.04),
    # emissive (JS -> MeshBasicMaterial on NOINK)
    "E_Window": (0.15, 0.20, 0.30), "E_Lamp": (0.95, 0.88, 0.70),
    "E_Core": (0.30, 0.95, 0.62), "E_Rune": (0.25, 0.85, 0.60),
    "E_Clock": (1.00, 0.55, 0.16), "E_Wreck": (0.25, 0.45, 0.36),
    "E_ClockFace": (0.92, 0.84, 0.60),
}
EMISSIVE = {"E_Window", "E_Lamp", "E_Core", "E_Rune", "E_Clock", "E_Wreck", "E_ClockFace"}


def get_mat(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    col = MAT_COL.get(name, (0.7, 0.7, 0.7))
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*col, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.9
        if "Emission Color" in bsdf.inputs and name in EMISSIVE:
            bsdf.inputs["Emission Color"].default_value = (*col, 1.0)
            bsdf.inputs["Emission Strength"].default_value = 2.0
    m.diffuse_color = (*col, 1.0)
    return m


class Builder:
    """Accumulates closed solids into one bmesh per material (one draw call per material)."""

    def __init__(self, group):
        self.group = group
        self.bms = {}
        self.tris = 0

    def bm(self, mat):
        if mat not in self.bms:
            self.bms[mat] = bmesh.new()
        return self.bms[mat]

    def box(self, mat, cx, cy, cz, sx, sy, sz, ry=0.0, rx=0.0, rz=0.0):
        bm = self.bm(mat)
        M = Matrix.Translation((cx, cy, cz)) @ Euler((rx, ry, rz), "YXZ").to_matrix().to_4x4() @ Matrix.Diagonal((sx, sy, sz, 1.0))
        bmesh.ops.create_cube(bm, size=1.0, matrix=M)

    def cyl(self, mat, cx, cy, cz, r1, r2, h, seg=16, yaw=0.0, tilt=0.0, roll=0.0):
        bm = self.bm(mat)
        M = Matrix.Translation((cx, cy, cz)) @ Euler((tilt, yaw, roll), "YXZ").to_matrix().to_4x4() @ UP
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r1, radius2=max(r2, 1e-4), depth=h, matrix=M)

    def sphere(self, mat, cx, cy, cz, rx, ry=None, rz=None, seg=14, rings=8):
        bm = self.bm(mat)
        ry = rx if ry is None else ry
        rz = rx if rz is None else rz
        M = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((rx, ry, rz, 1.0))
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0, matrix=M)

    def ico(self, mat, cx, cy, cz, rx, ry=None, rz=None, sub=2):
        bm = self.bm(mat)
        ry = rx if ry is None else ry
        rz = rx if rz is None else rz
        M = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((rx, ry, rz, 1.0))
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0, matrix=M)

    def torus(self, mat, cx, cy, cz, R, r, seg=40, tseg=8, plane="xy", ry=0.0, rx=0.0, rz=0.0, a0=0.0, a1=2 * math.pi):
        """Torus or arc; default plane 'xy' (ring faces +Z), 'xz' lies flat."""
        bm = self.bm(mat)
        full = abs((a1 - a0) - 2 * math.pi) < 1e-6
        nring = seg if full else seg + 1
        rot = Euler((rx, ry, rz), "YXZ").to_matrix().to_4x4()
        base = Matrix.Translation((cx, cy, cz)) @ rot
        if plane == "xz":
            base = Matrix.Translation((cx, cy, cz)) @ rot @ Matrix.Rotation(math.pi / 2, 4, "X")
        elif plane == "yz":
            base = Matrix.Translation((cx, cy, cz)) @ rot @ Matrix.Rotation(math.pi / 2, 4, "Y")
        rings = []
        for i in range(nring):
            a = a0 + (a1 - a0) * (i / seg)
            ca, sa = math.cos(a), math.sin(a)
            ring = []
            for j in range(tseg):
                b = 2 * math.pi * j / tseg
                rr = R + r * math.cos(b)
                p = base @ Vector((rr * ca, rr * sa, r * math.sin(b)))
                ring.append(bm.verts.new(p))
            rings.append(ring)
        for i in range(nring if full else nring - 1):
            ra, rb = rings[i], rings[(i + 1) % nring]
            for j in range(tseg):
                j2 = (j + 1) % tseg
                try:
                    bm.faces.new((ra[j], rb[j], rb[j2], ra[j2]))
                except ValueError:
                    pass
        if not full:
            for ring, flip in ((rings[0], False), (rings[-1], True)):
                try:
                    bm.faces.new(ring[::-1] if flip else ring)
                except ValueError:
                    pass

    def prism(self, mat, cx, base_y, cz, w, d, h, ry=0.0, over=0.0):
        """Gable roof: ridge along local Z, slopes toward +-X."""
        bm = self.bm(mat)
        rot = Euler((0, ry, 0), "YXZ").to_matrix().to_4x4()
        T = Matrix.Translation((cx, base_y, cz)) @ rot
        hw, hd = w / 2 + over, d / 2 + over
        pts = [(-hw, 0, -hd), (hw, 0, -hd), (hw, 0, hd), (-hw, 0, hd), (0, h, -hd), (0, h, hd)]
        vs = [bm.verts.new(T @ Vector(p)) for p in pts]
        faces = [(0, 1, 4), (2, 3, 5), (0, 4, 5, 3), (1, 2, 5, 4), (0, 3, 2, 1)]
        for f in faces:
            try:
                bm.faces.new([vs[i] for i in f])
            except ValueError:
                pass

    def pyramid(self, mat, cx, base_y, cz, w, d, h, ry=0.0):
        bm = self.bm(mat)
        rot = Euler((0, ry, 0), "YXZ").to_matrix().to_4x4()
        T = Matrix.Translation((cx, base_y, cz)) @ rot
        hw, hd = w / 2, d / 2
        pts = [(-hw, 0, -hd), (hw, 0, -hd), (hw, 0, hd), (-hw, 0, hd), (0, h, 0)]
        vs = [bm.verts.new(T @ Vector(p)) for p in pts]
        for f in [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (0, 3, 2, 1)]:
            try:
                bm.faces.new([vs[i] for i in f])
            except ValueError:
                pass

    def finish(self):
        coll = bpy.context.scene.collection
        out = []
        for mat, bm in self.bms.items():
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            for v in bm.verts:
                v.co = C @ v.co
            me = bpy.data.meshes.new(f"{self.group}__{mat}")
            bm.to_mesh(me)
            bm.free()
            me.materials.append(get_mat(mat))
            ob = bpy.data.objects.new(f"{self.group}__{mat}", me)
            coll.objects.link(ob)
            out.append((f"{self.group}__{mat}", len(me.polygons)))
            self.tris += len(me.polygons)
        self.bms = {}
        return out


# ============================================================================
#  WORLD: plaza, town houses, castle, statue, props, trees, lamps, mountains
# ============================================================================
def lpos(cx, cz, ry, lx, lz):
    return (cx + lx * math.cos(ry) + lz * math.sin(ry), cz - lx * math.sin(ry) + lz * math.cos(ry))


def ground(W):
    # outer terrain + raised plaza slab
    W.box("M_Ground", 0, -0.38, -30, 420, 0.6, 300)
    W.box("M_Cobble", 0, -0.5, -9, 126, 1.0, 66)
    # plaza medallion ring around the cast + inner disc + radial paving strips
    W.torus("M_StoneLight", 0, 0.04, 4.0, 11.0, 0.42, seg=56, tseg=6, plane="xz")
    W.torus("M_Cobble", 0, 0.03, 4.0, 9.8, 0.22, seg=56, tseg=6, plane="xz")
    W.cyl("M_Stone", 0, 0.025, 4.0, 3.0, 3.0, 0.06, seg=28)
    W.torus("M_StoneLight", 0, 0.07, 4.0, 3.0, 0.14, seg=40, tseg=6, plane="xz")
    for k in range(8):
        a = k * math.pi / 4 + 0.39
        W.box("M_Stone", math.cos(a) * 7.0, 0.02, 4.0 + math.sin(a) * 7.0, 1.5, 0.045, 0.5, ry=-a)
    # kerbs along the plaza edges
    W.box("M_Stone", 0, 0.09, 22.5, 126, 0.26, 0.6)
    for sx in (-1, 1):
        W.box("M_Stone", sx * 61.5, 0.09, -9, 0.6, 0.26, 66)


def window(W, cx, cz, ry, lx, ly, lz, ww, wh, glass="E_Window", frame="M_WindowFrame", shutters=None, sill=True, arch=False):
    x, z = lpos(cx, cz, ry, lx, lz)
    W.box(frame, x, ly, z, ww + 0.34, wh + 0.34, 0.14, ry=ry)
    xg, zg = lpos(cx, cz, ry, lx, lz + 0.09)
    W.box(glass, xg, ly, zg, ww, wh, 0.08, ry=ry)
    # glazing bars (dark cross, thin, just in front of the glass)
    xb, zb = lpos(cx, cz, ry, lx, lz + 0.145)
    W.box(frame, xb, ly, zb, 0.09, wh, 0.05, ry=ry)
    W.box(frame, xb, ly, zb, ww, 0.09, 0.05, ry=ry)
    if sill:
        xs, zs = lpos(cx, cz, ry, lx, lz + 0.14)
        W.box("M_StoneLight", xs, ly - wh / 2 - 0.24, zs, ww + 0.55, 0.16, 0.34, ry=ry)
    if shutters:
        for s in (-1, 1):
            xsh, zsh = lpos(cx, cz, ry, lx + s * (ww / 2 + 0.42), lz + 0.1)
            W.box(shutters, xsh, ly, zsh, 0.42, wh + 0.2, 0.09, ry=ry)
    if arch:
        xa, za = lpos(cx, cz, ry, lx, lz + 0.08)
        W.cyl(frame, xa, ly + wh / 2, za, ww / 2 + 0.2, ww / 2 + 0.2, 0.14, seg=14, tilt=math.pi / 2, yaw=ry)


def house(W, cx, cz, w, d, h, wall, roof, ry=0.0, floors=3, cols=3, timber=True, roof_h=3.4,
          door=True, shutters=None, shop=None, chimney=True, flower=True):
    def lb(mat, lx, ly, lz, sx, sy, sz, rz=0.0, rx=0.0):
        x, z = lpos(cx, cz, ry, lx, lz)
        W.box(mat, x, ly, z, sx, sy, sz, ry=ry, rx=rx, rz=rz)

    lb(wall, 0, h / 2 + 0.05, 0, w, h, d)
    lb("M_Stone", 0, 0.55, 0, w + 0.28, 1.1, d + 0.28)
    lb("M_StoneLight", 0, h - 0.12, 0, w + 0.36, 0.34, d + 0.36)
    W.prism(roof, cx, h + 0.02, cz, w, d, roof_h, ry=ry, over=0.55)
    # wall-coloured front gable cover + attic window
    gx, gz = lpos(cx, cz, ry, 0, d / 2 - 0.02)
    W.prism(wall, gx, h + 0.02, gz, w - 0.04, 0.16, roof_h - 0.08, ry=ry, over=0.0)
    ax, az = lpos(cx, cz, ry, 0, d / 2 + 0.09)
    W.box("M_WindowFrame", ax, h + roof_h * 0.34, az, 1.15, 1.25, 0.12, ry=ry)
    axg, azg = lpos(cx, cz, ry, 0, d / 2 + 0.17)
    W.box("E_Window", axg, h + roof_h * 0.34, azg, 0.8, 0.9, 0.08, ry=ry)

    # windows: floors x cols on the front (+Z local) face, top floor slightly shorter
    zf = d / 2 + 0.09
    y0, y1 = 2.9, h - 1.55
    margin = 1.35
    xs = [(-w / 2 + margin) + (w - 2 * margin) * (i / max(1, cols - 1)) for i in range(cols)] if cols > 1 else [0.0]
    for fl in range(floors):
        fy = y0 + (y1 - y0) * (fl / max(1, floors - 1))
        wh = 2.05 if roof_h and (fy - y0) < (y1 - y0) * 0.6 else 1.8
        for ci, xw in enumerate(xs):
            if fl == 0 and door and ci == cols // 2:
                continue
            window(W, cx, cz, ry, xw, fy, zf, 1.28, wh, shutters=shutters)
            if flower and fl == 0 and (ci + int(abs(cx))) % 3 == 0:
                lb("M_Timber", xw, fy - wh / 2 - 0.44, zf + 0.22, 1.5, 0.3, 0.34)
                for k in range(4):
                    fx, fz = lpos(cx, cz, ry, xw - 0.5 + k * 0.33, zf + 0.24)
                    W.ico("M_Leaves", fx, fy - wh / 2 - 0.2, fz, 0.2, 0.2, 0.2, sub=1)
                    W.ico("M_ClothRed" if k % 2 else "M_LeavesGold", fx + 0.05, fy - wh / 2 - 0.06, fz + 0.14, 0.12, 0.12, 0.12, sub=1)

    # timber framing on the front
    if timber:
        for yb in [1.22, h - 0.42] + [y0 + (y1 - y0) * ((k + 0.5) / (floors - 1)) for k in range(floors - 1)]:
            lb("M_Timber", 0, yb, d / 2 + 0.055, w + 0.1, 0.24, 0.13)
        for xb in [-w / 2 + 0.2, w / 2 - 0.2]:
            lb("M_Timber", xb, h / 2 + 0.2, d / 2 + 0.055, 0.26, h - 1.2, 0.13)
        # diagonals at the outer bays between the first two floors
        for s in (-1, 1):
            bxx = s * (w / 2 - 1.05)
            lb("M_Timber", bxx, (y0 + y1) * 0.5 - 0.4, d / 2 + 0.05, 1.45, 0.2, 0.12, rz=s * 0.72)

    # door
    if door:
        lb("M_StoneLight", 0, 2.0, d / 2 + 0.06, 2.55, 3.65, 0.16)
        lb("M_Door", 0, 1.82, d / 2 + 0.14, 1.95, 3.15, 0.14)
        dx, dz = lpos(cx, cz, ry, 0.52, d / 2 + 0.24)
        W.sphere("M_Brass", dx, 1.85, dz, 0.11, 0.11, 0.11, seg=8, rings=5)
        tx, tz = lpos(cx, cz, ry, 0, d / 2 + 0.08)
        W.cyl("M_StoneLight", tx, 3.66, tz, 1.27, 1.27, 0.16, seg=16, tilt=math.pi / 2, yaw=ry)
        # stone steps
        lb("M_Stone", 0, 0.2, d / 2 + 0.75, 3.0, 0.4, 1.2)
        lb("M_Stone", 0, 0.42, d / 2 + 0.55, 2.6, 0.36, 0.8)

    # shop awning + hanging sign
    if shop:
        matA, matB = shop
        n = 7
        for i in range(n):
            lx = -1.8 + i * 0.6
            lb(matA if i % 2 == 0 else matB, lx, 4.25, d / 2 + 1.05, 0.6, 0.09, 2.1, rx=0.42)
        lb("M_Timber", 0, 4.68, d / 2 + 0.16, 4.4, 0.16, 0.16)
        for s in (-1, 1):
            lb("M_Timber", s * 2.1, 3.75, d / 2 + 0.9, 0.1, 1.4, 0.1)
        lb("M_MetalDark", 2.9, 5.1, d / 2 + 0.75, 0.1, 0.12, 1.5)
        lb("M_Brass", 2.9, 4.3, d / 2 + 1.15, 0.14, 0.95, 1.15)
        lb("M_Timber", 2.9, 4.3, d / 2 + 1.15, 0.17, 0.42, 0.5)

    if chimney:
        cxh, czh = lpos(cx, cz, ry, w * 0.26, -d * 0.14)
        W.box("M_Brick", cxh, h + roof_h * 0.62, czh, 0.95, 2.1, 0.95, ry=ry)
        W.box("M_Stone", cxh, h + roof_h * 0.62 + 1.12, czh, 1.2, 0.24, 1.2, ry=ry)


def castle(W):
    cx, cz = -3.0, -54.0
    # rock / terraced base
    W.box("M_StoneDark", cx, 1.6, cz + 3, 46, 3.2, 24)
    W.box("M_StoneDark", cx, 4.0, cz + 2, 38, 2.0, 20)
    W.box("M_StoneDark", cx, 6.0, cz + 1, 30, 2.0, 16)
    W.box("M_Stone", cx, 7.4, cz, 26, 1.2, 13)
    base = 8.0
    # main keep + side halls
    W.box("M_Stone", cx, base + 8.5, cz, 15, 17, 9)
    W.box("M_StoneLight", cx, base + 17.2, cz, 15.8, 0.5, 9.8)
    W.prism("M_RoofSlate", cx, base + 17.4, cz, 15, 9, 4.6, over=0.6)
    # battlements along the keep front
    for i in range(11):
        W.box("M_Stone", cx - 7.2 + i * 1.44, base + 17.9, cz + 4.55, 0.8, 0.9, 0.6)
    # central spire tower
    W.box("M_Stone", cx - 1.0, base + 14.5, cz + 1.2, 6.4, 25.0, 6.4)
    W.box("M_StoneLight", cx - 1.0, base + 27.2, cz + 1.2, 7.0, 0.5, 7.0)
    W.pyramid("M_RoofTeal", cx - 1.0, base + 27.4, cz + 1.2, 7.0, 7.0, 9.5)
    W.cyl("M_MetalDark", cx - 1.0, base + 37.3, cz + 1.2, 0.22, 0.05, 2.6, seg=8)
    W.sphere("M_Brass", cx - 1.0, base + 38.0, cz + 1.2, 0.35, 0.35, 0.35, seg=8, rings=5)
    # clock face on the spire tower
    W.cyl("E_ClockFace", cx - 1.0, base + 21.4, cz + 4.45, 1.5, 1.5, 0.14, seg=22, tilt=math.pi / 2)
    W.torus("M_MetalDark", cx - 1.0, base + 21.4, cz + 4.56, 1.52, 0.14, seg=24, tseg=6)
    W.box("M_Ink", cx - 1.0, base + 21.9, cz + 4.6, 0.14, 1.0, 0.06)
    W.box("M_Ink", cx - 0.6, base + 21.4, cz + 4.6, 0.95, 0.14, 0.06)
    # twin round towers with conical roofs
    for s in (-1, 1):
        tx = cx + s * 9.6
        tz = cz + 3.4
        W.cyl("M_Stone", tx, base + 8.5, tz, 2.9, 2.6, 21.0, seg=14)
        W.cyl("M_StoneLight", tx, base + 19.2, tz, 3.2, 3.2, 0.5, seg=14)
        W.cyl("M_RoofTeal", tx, base + 25.8, tz, 3.3, 0.02, 8.2, seg=14)
        W.cyl("M_MetalDark", tx, base + 30.4, tz, 0.14, 0.03, 1.8, seg=6)
        # tower windows (lit at night)
        for k in range(3):
            wy = base + 10.0 + k * 5.2
            W.box("M_WindowFrame", tx, wy, tz + 2.75, 1.15, 2.0, 0.14)
            W.box("E_Window", tx, wy, tz + 2.85, 0.72, 1.55, 0.08)
    # keep windows
    for row in range(3):
        wy = base + 5.0 + row * 4.4
        for s in (-1, 1):
            for k in range(2):
                wx = cx + s * (4.6 + k * 2.6)
                if abs(wx - (cx - 1.0)) < 3.4:
                    continue
                W.box("M_WindowFrame", wx, wy, cz + 4.55, 1.25, 2.9, 0.14)
                W.box("E_Window", wx, wy, cz + 4.65, 0.78, 2.4, 0.08)
    # gate
    W.box("M_StoneLight", cx - 1.0, base + 2.3, cz + 4.75, 4.4, 4.6, 0.35)
    W.box("M_Ink", cx - 1.0, base + 2.0, cz + 4.95, 3.0, 4.0, 0.2)
    W.cyl("M_Ink", cx - 1.0, base + 4.0, cz + 4.95, 1.5, 1.5, 0.2, seg=18, tilt=math.pi / 2)
    # banners hanging on the keep front (green with silver sigil)
    for s in (-1, 1):
        bx = cx + s * 5.9
        W.box("M_ClothGreen", bx, base + 12.6, cz + 4.62, 1.5, 5.4, 0.1)
        W.box("M_MetalDark", bx, base + 14.4, cz + 4.70, 0.75, 0.75, 0.08, rz=math.pi / 4)
        W.box("M_Metal", bx, base + 13.4, cz + 4.70, 0.5, 0.5, 0.08, rz=math.pi / 4)
        W.box("M_ClothGreen", bx, base + 9.7, cz + 4.62, 1.5, 0.8, 0.1, rz=0.0)
        W.prism("M_ClothGreen", bx, base + 9.3, cz + 4.62, 1.5, 0.1, -0.75, over=0.0)


def lamp(W, x, z, h=4.6):
    W.cyl("M_MetalDark", x, h / 2, z, 0.17, 0.11, h, seg=8)
    W.cyl("M_MetalDark", x, 0.28, z, 0.42, 0.3, 0.56, seg=10)
    W.cyl("M_Brass", x, h * 0.55, z, 0.22, 0.22, 0.16, seg=8)
    W.box("M_MetalDark", x, h + 0.05, z, 0.72, 0.12, 0.72)
    W.box("E_Lamp", x, h + 0.48, z, 0.52, 0.78, 0.52)
    for dx, dz in ((-0.29, 0), (0.29, 0), (0, -0.29), (0, 0.29)):
        W.box("M_MetalDark", x + dx, h + 0.48, z + dz, 0.07 if dx == 0 else 0.06, 0.82, 0.07 if dz == 0 else 0.06)
    W.pyramid("M_MetalDark", x, h + 0.86, z, 0.95, 0.95, 0.46)
    W.sphere("M_Brass", x, h + 1.36, z, 0.1, 0.1, 0.1, seg=6, rings=4)


def tree(W, x, z, s=1.0, mat="M_Leaves", seed=0):
    rnd = random.Random(seed)
    W.cyl("M_Bark", x, 1.7 * s, z, 0.46 * s, 0.28 * s, 3.4 * s, seg=8)
    W.ico(mat, x, 5.4 * s, z, 2.5 * s, 2.1 * s, 2.5 * s, sub=2)
    W.ico(mat, x - 1.5 * s, 4.6 * s, z + 0.5 * s, 1.55 * s, 1.5 * s, 1.5 * s, sub=2)
    W.ico(mat, x + 1.4 * s, 4.9 * s, z - 0.4 * s, 1.65 * s, 1.55 * s, 1.6 * s, sub=2)
    W.ico(mat, x + 0.3 * s, 6.9 * s, z + 0.3 * s, 1.45 * s, 1.35 * s, 1.45 * s, sub=2)
    for k in range(4):
        a = rnd.random() * 6.28
        rr = (1.2 + rnd.random() * 1.5) * s
        W.ico(mat, x + math.cos(a) * rr, (1.6 + rnd.random() * 1.0) * s, z + math.sin(a) * rr, 0.8 * s, 0.7 * s, 0.8 * s, sub=1)


def banner_pole(W, x, z, ry=0.0, length=4.4, mat="M_ClothGreen", h=8.2):
    W.cyl("M_MetalDark", x, h / 2, z, 0.16, 0.1, h, seg=8)
    W.sphere("M_Brass", x, h + 0.14, z, 0.24, 0.24, 0.24, seg=8, rings=5)
    # horizontal arm pointing along local +X
    ax = x + math.cos(ry) * length * 0.5
    az = z - math.sin(ry) * length * 0.5
    W.box("M_MetalDark", ax, h - 0.35, az, length, 0.14, 0.14, ry=ry)
    # hanging banner cloth, tip at the bottom
    lx = length * 0.62
    bx, bz = lpos(x, z, ry, lx, 0)
    W.box(mat, bx, h - 2.55, bz, 1.25, 3.7, 0.09, ry=ry)
    W.pyramid(mat, bx, h - 4.4, bz, 1.25, 0.09, 0.95, ry=ry)
    W.box("M_Metal", bx, h - 2.2, bz + 0.07, 0.62, 0.62, 0.06, ry=ry, rz=math.pi / 4)
    W.box("M_MetalDark", bx, h - 2.2, bz + 0.1, 0.34, 0.34, 0.06, ry=ry, rz=math.pi / 4)


def stall(W, cx, cz, ry=0.0):
    def lb(mat, lx, ly, lz, sx, sy, sz, rx=0.0):
        x, z = lpos(cx, cz, ry, lx, lz)
        W.box(mat, x, ly, z, sx, sy, sz, ry=ry, rx=rx)

    lb("M_Timber", 0, 1.05, 0, 3.6, 0.2, 1.6)
    lb("M_Door", 0, 0.86, 0.82, 3.5, 0.5, 0.08)
    for sx in (-1.65, 1.65):
        for sz in (-0.65, 0.65):
            lb("M_Timber", sx, 0.5, sz, 0.16, 1.0, 0.16)
        lb("M_Timber", sx, 1.85, -0.7, 0.13, 2.6, 0.13)
        lb("M_Timber", sx, 1.85, 0.85, 0.13, 2.0, 0.13)
    for s in (-1, 1):
        lb("M_Timber", s * 1.65, 3.1, 0.08, 0.13, 0.13, 2.2, rx=0.0)
    n = 6
    for i in range(n):
        lx = -1.6 + i * 0.64
        lb("M_ClothRed" if i % 2 == 0 else "M_ClothCream", lx, 3.16, 0.25, 0.66, 0.09, 2.3, rx=0.3)
    # goods on the counter
    for i, (gx, mat) in enumerate([(-1.1, "M_ClothRed"), (-0.45, "M_LeavesGold"), (0.25, "M_ClothRed"), (0.95, "M_Leaves"), (1.35, "M_LeavesGold")]):
        for k in range(3):
            x, z = lpos(cx, cz, ry, gx + (k - 1) * 0.16, 0.18 + (k % 2) * 0.2)
            W.sphere(mat, x, 1.32 + (k % 2) * 0.14, z, 0.19, 0.19, 0.19, seg=8, rings=5)
    lb("M_Timber", -1.2, 1.38, -0.3, 0.7, 0.5, 0.6)
    lb("M_Timber", 1.15, 1.45, -0.3, 0.8, 0.62, 0.65)


def barrel(W, x, z, s=1.0, mat="M_RoughWood"):
    W.cyl(mat, x, 0.75 * s, z, 0.55 * s, 0.64 * s, 1.5 * s, seg=12)
    W.cyl("M_MetalDark", x, 0.35 * s, z, 0.6 * s, 0.6 * s, 0.14 * s, seg=12)
    W.cyl("M_MetalDark", x, 1.15 * s, z, 0.6 * s, 0.6 * s, 0.14 * s, seg=12)
    W.cyl(mat, x, 1.51 * s, z, 0.5 * s, 0.5 * s, 0.06 * s, seg=12)


def crate(W, x, y, z, s=1.0, ry=0.0):
    W.box("M_RoughWood", x, y + s * 0.5, z, s, s, s, ry=ry)
    for sy in (0.1, 0.9):
        W.box("M_Timber", x, y + s * sy, z, s + 0.1, 0.14, s + 0.1, ry=ry)


def statue(W):
    # Dr. Doom statue in weathered patina on a stepped plinth, left of the plaza
    cx, cz, ry = -15.5, -11.0, 0.16
    W.box("M_Stone", cx, 0.35, cz, 5.2, 0.7, 5.2, ry=ry)
    W.box("M_StoneLight", cx, 1.2, cz, 4.2, 1.0, 4.2, ry=ry)
    W.box("M_Stone", cx, 1.95, cz, 3.5, 0.5, 3.5, ry=ry)
    W.box("M_StoneLight", cx, 2.3, cz, 3.9, 0.25, 3.9, ry=ry)
    bx, bz = lpos(cx, cz, ry, 0, 0.1)
    y0 = 2.42
    # robe / skirt (wide cone), torso, shoulders, cape
    W.cyl("M_Patina", bx, y0 + 1.55, bz, 1.35, 0.78, 3.1, seg=14)
    W.sphere("M_Patina", bx, y0 + 3.28, bz, 1.05, 0.95, 0.82, seg=14, rings=8)
    W.box("M_Patina", bx, y0 + 3.55, bz, 2.45, 0.55, 1.15, ry=ry)
    # hood + head
    W.sphere("M_Patina", bx, y0 + 4.3, bz, 0.62, 0.7, 0.62, seg=14, rings=8)
    W.cyl("M_Patina", bx, y0 + 4.9, bz, 0.95, 0.02, 1.15, seg=12)
    # cape sweeping behind and to the sides
    cbx, cbz = lpos(cx, cz, ry, 0, -0.55)
    W.box("M_Patina", cbx, y0 + 2.1, cbz, 2.7, 4.1, 0.35, ry=ry, rz=0.0)
    W.box("M_Patina", cbx, y0 + 0.35, cbz, 3.1, 0.7, 0.42, ry=ry)
    # crossed arms + gauntlets
    for s in (-1, 1):
        ax, az = lpos(cx, cz, ry, s * 0.55, 0.78)
        W.box("M_Patina", ax, y0 + 3.05, az, 1.05, 0.42, 0.45, ry=ry, rz=s * 0.42)
    # folded hands gripping a downward sword
    W.box("M_Patina", bx, y0 + 2.45, bz + 0.82, 0.26, 2.2, 0.14, ry=ry)
    W.box("M_Patina", bx, y0 + 1.55, bz + 0.82, 1.1, 0.2, 0.2, ry=ry)
    W.sphere("M_Brass", bx, y0 + 3.62, bz + 0.86, 0.22, 0.22, 0.22, seg=8, rings=5)
    # plinth plaque
    px, pz = lpos(cx, cz, ry, 0, 2.16)
    W.box("M_Brass", px, 1.25, pz, 2.4, 0.72, 0.1, ry=ry)
    W.box("M_Ink", px, 1.25, pz + 0.06, 1.8, 0.28, 0.06, ry=ry)


def mountains(W):
    specs = [
        (-170, -190, 36, 95), (-95, -230, 46, 120), (-20, -250, 42, 100), (60, -235, 50, 130),
        (135, -210, 40, 105), (205, -175, 34, 90), (-235, -140, 30, 85), (255, -110, 28, 80),
        (-140, -160, 28, 70), (115, -170, 26, 66),
    ]
    for i, (x, z, r, h) in enumerate(specs):
        W.cyl("M_Mountain", x, h / 2 - 1, z, r, 2.0, h, seg=7, yaw=i * 0.7)
        W.cyl("M_Mountain", x + r * 0.55, h * 0.3, z + 8, r * 0.62, 1.5, h * 0.62, seg=6, yaw=i * 0.3 + 0.5)


def build_world():
    W = Builder("world")
    ground(W)
    # ---- houses: back row facing the camera, side rows facing inward, second skyline row
    back = [
        (-39, -35, 10.5, 8, 14.5, "M_PlasterCream", "M_RoofRed", 0.02, 4, 3, True, 3.8, True, "M_Timber", ("M_ClothRed", "M_ClothCream")),
        (-27.5, -36, 9.5, 8, 12.5, "M_PlasterRose", "M_RoofTeal", -0.03, 3, 3, False, 3.4, True, "M_ClothGreen", None),
        (-16.5, -37, 9.5, 8, 15.5, "M_PlasterBlue", "M_RoofSlate", 0.02, 4, 3, True, 4.0, True, "M_Timber", ("M_ClothGreen", "M_ClothCream")),
        (10.5, -37, 9.5, 8, 14.0, "M_PlasterOchre", "M_RoofRed", -0.02, 4, 3, True, 3.8, True, "M_ClothRed", None),
        (21.5, -36, 9.5, 8, 15.8, "M_PlasterCream", "M_RoofTeal", 0.03, 4, 3, False, 4.2, True, "M_Timber", ("M_ClothRed", "M_ClothCream")),
        (33.0, -35, 10.5, 8, 12.8, "M_PlasterSage", "M_RoofRed", -0.02, 3, 3, True, 3.5, True, "M_ClothGreen", None),
        (44.5, -37, 9.5, 8, 15.0, "M_PlasterLilac", "M_RoofSlate", 0.04, 4, 3, True, 3.8, True, "M_Timber", None),
    ]
    for (x, z, w, d, h, wall, roof, ry, fl, co, tim, rh, dr, sh, shop) in back:
        house(W, x, z, w, d, h, wall, roof, ry, fl, co, tim, rh, dr, sh, shop)
    # left row facing +X (ry = +pi/2)
    left = [
        (-39, -22.5, 10.0, 8, 13.5, "M_PlasterOchre", "M_RoofSlate", 3, 3, True, 3.6, True, "M_Timber", ("M_ClothRed", "M_ClothCream")),
        (-39.5, -11.0, 9.0, 8, 15.0, "M_PlasterLilac", "M_RoofTeal", 4, 3, False, 4.0, True, "M_ClothPurple", None),
        (-39, 0.8, 10.0, 8, 12.6, "M_PlasterSage", "M_RoofRed", 3, 3, True, 3.4, True, "M_Timber", ("M_ClothGreen", "M_ClothCream")),
    ]
    for (x, z, w, d, h, wall, roof, fl, co, tim, rh, dr, sh, shop) in left:
        house(W, x, z, w, d, h, wall, roof, math.pi / 2, fl, co, tim, rh, dr, sh, shop)
    # right row facing -X (ry = -pi/2)
    right = [
        (39.5, -23.0, 10.0, 8, 14.2, "M_PlasterBlue", "M_RoofRed", 4, 3, True, 3.8, True, "M_ClothRed", ("M_ClothRed", "M_ClothCream")),
        (39, -11.2, 9.5, 8, 12.6, "M_PlasterCream", "M_RoofTeal", 3, 3, True, 3.4, True, "M_Timber", None),
        (39.5, 0.6, 10.0, 8, 15.2, "M_PlasterRose", "M_RoofSlate", 4, 3, False, 4.0, True, "M_ClothGreen", ("M_ClothGreen", "M_ClothCream")),
    ]
    for (x, z, w, d, h, wall, roof, fl, co, tim, rh, dr, sh, shop) in right:
        house(W, x, z, w, d, h, wall, roof, -math.pi / 2, fl, co, tim, rh, dr, sh, shop)
    # second skyline row (taller, mostly hidden behind the first)
    sky = [
        (-46, -46, 10, 9, 19, "M_PlasterOchre", "M_RoofTeal", 0.0, 3, 3, False, 4.6, True, None, None),
        (-33, -47, 11, 9, 17, "M_PlasterBlue", "M_RoofSlate", 0.0, 4, 3, True, 4.2, True, "M_Timber", None),
        (-20, -48, 10, 9, 20, "M_PlasterCream", "M_RoofRed", 0.0, 4, 3, False, 4.6, True, "M_ClothRed", None),
        (15, -48, 10, 9, 19, "M_PlasterSage", "M_RoofRed", 0.0, 4, 3, True, 4.4, True, "M_Timber", None),
        (28, -47, 11, 9, 21, "M_PlasterRose", "M_RoofSlate", 0.0, 4, 3, False, 4.8, True, "M_ClothGreen", None),
        (41, -46, 10, 9, 18, "M_PlasterLilac", "M_RoofTeal", 0.0, 3, 3, True, 4.4, True, None, None),
        (54, -38, 10, 8, 15, "M_PlasterCream", "M_RoofRed", 0.0, 3, 3, True, 3.8, True, "M_ClothGreen", None),
        (-56, -38, 10, 8, 15, "M_PlasterSage", "M_RoofSlate", 0.0, 3, 3, True, 3.8, True, "M_ClothGreen", None),
    ]
    for (x, z, w, d, h, wall, roof, ry, fl, co, tim, rh, dr, sh, shop) in sky:
        house(W, x, z, w, d, h, wall, roof, ry, fl, co, tim, rh, dr, sh, shop)

    castle(W)
    statue(W)
    mountains(W)

    # lamps around the plaza
    for x, z in [(-12.5, 2.0), (12.5, 2.0), (-21.5, -13.0), (22.5, -13.5), (-6.0, 15.0), (8.0, 15.0)]:
        lamp(W, x, z)
    # trees around the edges
    trees = [(-25.5, 9.0, 1.05, "M_Leaves"), (-27.0, -14.0, 1.25, "M_LeavesGold"), (-31.5, 8.5, 1.15, "M_Leaves"),
             (26.5, 10.0, 1.1, "M_Leaves"), (29.0, -15.5, 1.3, "M_LeavesGold"), (31.0, 8.0, 1.2, "M_Leaves"),
             (-22.0, -30.0, 1.35, "M_Leaves"), (18.5, -30.5, 1.3, "M_LeavesGold"), (47.0, -10.0, 1.2, "M_Leaves"),
             (-47.0, -10.5, 1.2, "M_Leaves"), (15.0, -31.5, 1.1, "M_LeavesGold"), (-46.0, 6.0, 1.1, "M_Leaves")]
    for i, (x, z, s, m) in enumerate(trees):
        tree(W, x, z, s, m, i * 7 + 3)
    # market stalls
    stall(W, -23.0, -5.5, 0.32)
    stall(W, 24.5, -6.0, -0.34)
    stall(W, 20.0, -25.0, -0.1)
    # banners on poles
    banner_pole(W, -20.0, -20.0, math.pi / 2, 4.4, "M_ClothGreen", 8.6)
    banner_pole(W, 20.5, -20.5, -math.pi / 2, 4.4, "M_ClothGreen", 8.6)
    banner_pole(W, -30.5, 4.0, 0.0, 4.2, "M_ClothPurple", 8.0)
    banner_pole(W, 30.5, 3.5, math.pi, 4.2, "M_ClothGreen", 8.0)
    # barrels + crates near houses
    for x, z, s in [(-30.0, -5.0, 1.0), (-29.2, -3.8, 0.86), (31.0, -7.0, 1.05), (32.2, -6.0, 0.9), (28.0, -21.0, 1.0), (-29.0, -24.5, 1.0)]:
        barrel(W, x, z, s, "M_Timber" if (x + z) % 2 else "M_RoughWood")
    for x, y, z, s, ry in [(-32.0, 0, -4.0, 1.2, 0.2), (-32.4, 1.2, -4.1, 0.85, 0.6), (33.0, 0, -8.0, 1.15, -0.3), (33.5, 1.15, -8.1, 0.8, 0.1), (27.2, 0, -21.0, 1.2, 0.4), (-30.5, 0, -26.0, 1.1, -0.2)]:
        crate(W, x, y, z, s, ry)
    # planters along the front of the plaza
    for x in (-8.5, 8.5):
        W.box("M_Stone", x, 0.45, 16.5, 2.8, 0.9, 1.2)
        for k in range(3):
            W.ico("M_Leaves", x - 0.8 + k * 0.8, 1.15, 16.5, 0.55, 0.5, 0.55, sub=1)
            W.ico("M_LeavesGold" if k == 1 else "M_ClothRed", x - 0.8 + k * 0.8 + 0.1, 1.3, 16.85, 0.25, 0.25, 0.25, sub=1)
    shapes = W.finish()
    return shapes


# ============================================================================
#  DOOMSDAY MACHINE (intact) + WRECK
# ============================================================================
MX, MZ = 2.0, -14.0


def build_machine():
    B = Builder("machine")
    # stepped circular plinth
    B.cyl("M_MetalDark", MX, 0.28, MZ, 7.4, 7.1, 0.56, seg=36)
    B.cyl("M_StoneDark", MX, 0.8, MZ, 6.3, 6.0, 0.5, seg=36)
    B.cyl("M_Metal", MX, 1.22, MZ, 5.2, 5.2, 0.36, seg=36)
    B.cyl("E_Rune", MX, 1.41, MZ, 4.35, 4.35, 0.06, seg=36)
    B.torus("M_Brass", MX, 1.46, MZ, 4.35, 0.14, seg=44, tseg=6, plane="xz")
    # radial glowing conduits across the plaza floor
    for k in range(7):
        a = -2.55 + k * 0.555
        rr = 9.2
        x = MX + math.cos(a) * rr
        z = MZ + math.sin(a) * rr * 0.55 + 1.2
        B.box("E_Rune", x, 0.07, z, 0.34, 0.07, 4.6, ry=-a * 0.7)
        x2 = MX + math.cos(a) * (rr + 4.9)
        z2 = MZ + math.sin(a) * (rr + 4.9) * 0.55 + 1.2
        B.box("M_MetalDark", x2, 0.09, z2, 0.62, 0.14, 0.85, ry=-a * 0.7)

    CY = 7.4
    # outer reactor ring (faces +Z) with clamps
    B.torus("M_MetalDark", MX, CY, MZ, 5.3, 0.62, seg=48, tseg=10)
    B.torus("M_Metal", MX, CY, MZ + 0.34, 5.3, 0.28, seg=48, tseg=8)
    B.torus("M_Copper", MX, CY, MZ + 0.52, 4.5, 0.2, seg=44, tseg=8)
    B.torus("E_Core", MX, CY, MZ + 0.56, 4.86, 0.13, seg=44, tseg=6)
    for k in range(12):
        a = k * math.pi / 6 + 0.13
        px = MX + math.cos(a) * 5.3
        py = CY + math.sin(a) * 5.3
        B.box("M_Brass", px, py, MZ + 0.42, 1.05, 0.62, 0.85, rz=a + math.pi / 2)
        B.box("M_MetalDark", px, py, MZ + 0.86, 0.42, 0.42, 0.18, rz=a)
        # struts from ring to base
        if k % 2 == 0:
            sx = MX + math.cos(a) * 2.9
            sy = CY + math.sin(a) * 2.9
            B.box("M_MetalDark", sx, sy, MZ - 0.1, 1.55, 0.3, 0.36, rz=a)

    # gyroscope cage + core orb
    B.sphere("E_Core", MX, CY, MZ, 1.72, 1.72, 1.72, seg=20, rings=12)
    B.torus("M_Brass", MX, CY, MZ, 2.15, 0.11, seg=36, tseg=6, plane="xy", ry=0.0, rx=0.0)
    B.torus("M_MetalDark", MX, CY, MZ, 2.2, 0.1, seg=36, tseg=6, plane="xy", ry=0.0, rx=1.05, rz=0.4)
    B.torus("M_Brass", MX, CY, MZ, 2.2, 0.1, seg=36, tseg=6, plane="xy", ry=0.9, rx=-0.6, rz=0.2)
    # glowing core light cup below
    B.cyl("M_MetalDark", MX, 3.7, MZ, 2.4, 1.5, 1.0, seg=20)
    B.cyl("E_Rune", MX, 4.28, MZ, 1.65, 1.35, 0.25, seg=20)

    # big pylons left and right
    for s in (-1, 1):
        px, pz = MX + s * 7.4, MZ + 1.6
        B.box("M_StoneDark", px, 0.65, pz, 3.0, 1.3, 3.0)
        B.box("M_MetalDark", px, 3.9, pz, 1.8, 5.2, 1.8)
        for k in range(5):
            B.torus("M_Copper", px, 3.4 + k * 0.72, pz, 1.05 - k * 0.09, 0.22, seg=20, tseg=6, plane="xz")
        B.box("M_Brass", px, 6.35, pz, 2.2, 0.35, 2.2)
        B.sphere("E_Core", px, 7.15, pz, 0.72, 0.72, 0.72, seg=14, rings=8)
        B.cyl("M_MetalDark", px, 6.85, pz, 0.5, 0.7, 0.3, seg=12)
        B.box("M_MetalDark", px, 8.15, pz, 1.1, 0.25, 1.1)
    # smaller outer pylons
    for s in (-1, 1):
        px, pz = MX + s * 10.6, MZ - 1.8
        B.box("M_StoneDark", px, 0.5, pz, 2.2, 1.0, 2.2)
        B.box("M_MetalDark", px, 2.6, pz, 1.15, 3.2, 1.15)
        B.torus("M_Copper", px, 2.2, pz, 0.78, 0.17, seg=16, tseg=6, plane="xz")
        B.torus("M_Copper", px, 2.9, pz, 0.68, 0.16, seg=16, tseg=6, plane="xz")
        B.sphere("E_Rune", px, 4.6, pz, 0.48, 0.48, 0.48, seg=12, rings=7)
    # thick power cables from pylons into the ring base
    for s in (-1, 1):
        B.box("M_MetalDark", MX + s * 5.2, 1.1, MZ + 1.0, 4.6, 0.32, 0.5, ry=s * 0.52)
        B.box("M_MetalDark", MX + s * 6.6, 2.2, MZ + 2.6, 0.42, 4.8, 0.42, rz=-s * 0.42)
        B.box("M_Copper", MX + s * 8.4, 0.65, MZ + 3.2, 2.6, 0.26, 0.42, ry=s * -0.5)
    # hanging cables from the top sign
    for s in (-1, 1):
        B.box("M_MetalDark", MX + s * 4.2, 12.4, MZ - 0.1, 0.2, 3.2, 0.2, rz=s * 0.22)
    # countdown panel frame + amber backplate
    B.box("M_MetalDark", MX, 14.35, MZ, 9.0, 2.75, 0.55)
    B.box("M_Brass", MX, 14.35, MZ + 0.3, 9.35, 3.1, 0.18)
    B.box("M_MetalDark", MX, 14.35, MZ + 0.4, 8.55, 2.35, 0.14)
    B.box("E_Clock", MX, 17.05, MZ + 2.1, 0.26, 0.26, 4.2, rx=0.62)
    B.sphere("M_Brass", MX, 15.7, MZ + 2.05, 0.3, 0.3, 0.3, seg=10, rings=6)
    # volt meters / console at front-left
    cx2, cz2 = MX - 7.2, MZ + 5.2
    B.box("M_MetalDark", cx2, 0.6, cz2, 2.8, 1.2, 1.4, ry=0.42)
    B.box("M_Metal", cx2, 1.24, cz2, 2.9, 0.14, 1.5, ry=0.42, rx=0.28)
    B.box("E_Clock", cx2, 1.34, cz2 + 0.1, 1.1, 0.06, 0.5, ry=0.42, rx=0.28)
    for k in range(3):
        B.sphere("M_ClothRed" if k == 0 else "M_Brass", cx2 - 0.8 + k * 0.8, 1.42, cz2 - 0.15, 0.14, 0.14, 0.14, seg=8, rings=5)
    shapes = B.finish()
    return shapes


def build_wreck():
    B = Builder("wreck")
    # scorched ground disc + debris field
    B.cyl("M_Ink", MX, 0.035, MZ + 0.5, 8.8, 8.5, 0.06, seg=30)
    B.cyl("M_StoneDark", MX, 0.06, MZ + 0.5, 6.8, 6.4, 0.06, seg=26)
    rnd = random.Random(77)
    # broken ring halves lying / leaning
    B.torus("M_MetalDark", MX - 2.4, 1.3, MZ + 1.6, 4.3, 0.55, seg=22, tseg=8, a0=0.3, a1=2.5, rx=1.25, rz=0.22)
    B.torus("M_MetalDark", MX + 3.6, 1.8, MZ - 2.2, 4.0, 0.5, seg=20, tseg=8, a0=2.9, a1=5.1, rx=-1.15, rz=-0.3)
    B.torus("M_Copper", MX - 1.4, 0.55, MZ + 4.6, 2.7, 0.2, seg=16, tseg=6, a0=0.2, a1=2.4, rx=1.45, rz=0.5)
    # fallen pylon across the right side
    B.box("M_MetalDark", MX + 5.9, 0.85, MZ + 3.0, 5.4, 1.5, 1.5, ry=0.3, rz=0.30)
    B.torus("M_Copper", MX + 4.2, 0.95, MZ + 3.5, 1.0, 0.2, seg=18, tseg=6, plane="xz", rx=0.3, rz=0.4)
    B.torus("M_Copper", MX + 6.6, 1.25, MZ + 2.8, 0.9, 0.2, seg=18, tseg=6, plane="xz", rx=0.3, rz=0.4)
    B.sphere("E_Wreck", MX + 7.4, 1.6, MZ + 2.6, 0.5, 0.5, 0.5, seg=12, rings=7)
    B.box("M_Brass", MX + 6.2, 1.6, MZ + 2.9, 1.8, 0.3, 1.8, ry=0.3, rz=0.3)
    # bent countdown panel crashed down on the left, tilted
    B.box("M_MetalDark", MX - 3.4, 1.5, MZ - 0.2, 6.8, 2.2, 0.45, ry=0.25, rz=-0.62, rx=0.3)
    B.box("M_Brass", MX - 3.45, 1.58, MZ + 0.05, 7.0, 2.45, 0.16, ry=0.25, rz=-0.62, rx=0.3)
    B.box("M_MetalDark", MX - 3.4, 1.52, MZ + 0.2, 6.3, 1.85, 0.12, ry=0.25, rz=-0.62, rx=0.3)
    B.box("E_Wreck", MX - 3.4, 1.55, MZ + 0.3, 3.4, 0.9, 0.06, ry=0.25, rz=-0.62, rx=0.3)
    # central broken pedestal with dying core embers
    B.cyl("M_MetalDark", MX + 0.2, 0.6, MZ + 0.3, 3.3, 2.6, 1.2, seg=20)
    B.cyl("M_StoneDark", MX + 0.2, 1.35, MZ + 0.3, 2.4, 1.7, 0.5, seg=18, roll=0.12)
    B.sphere("E_Wreck", MX + 0.2, 1.9, MZ + 0.5, 1.05, 0.9, 1.05, seg=14, rings=8)
    B.torus("M_Brass", MX + 0.2, 2.0, MZ + 0.5, 1.55, 0.12, seg=24, tseg=6, rx=0.85, rz=0.3)
    # broken sign support posts leaning
    B.box("M_MetalDark", MX - 4.6, 2.4, MZ - 0.6, 0.3, 5.0, 0.3, rz=0.28)
    B.box("M_MetalDark", MX + 4.6, 2.0, MZ - 0.4, 0.3, 4.2, 0.3, rz=-0.42)
    # scattered chunks
    for i in range(34):
        a = rnd.random() * 6.28
        rr = 1.8 + rnd.random() * 6.4
        x = MX + math.cos(a) * rr
        z = MZ + 1.2 + math.sin(a) * rr * 0.7
        s = 0.35 + rnd.random() * 0.85
        mat = rnd.choice(["M_MetalDark", "M_Metal", "M_Copper", "M_StoneDark", "M_MetalDark", "M_Brass"])
        kind = rnd.random()
        if kind < 0.55:
            B.box(mat, x, 0.12 + rnd.random() * 0.5 * s, z, s * (0.8 + rnd.random()), s * 0.55, s, ry=rnd.random() * 3, rx=rnd.random() * 0.9, rz=rnd.random() * 0.9)
        elif kind < 0.85:
            B.cyl(mat, x, 0.15 + rnd.random() * 0.3, z, s * 0.45, s * 0.4, s * 0.8, seg=8, yaw=rnd.random() * 3, tilt=1.57 if rnd.random() < 0.5 else 0.3)
        else:
            B.sphere("E_Wreck" if rnd.random() < 0.35 else mat, x, 0.18, z, s * 0.32, s * 0.28, s * 0.32, seg=8, rings=5)
    # smoke / spark anchor markers (non-rendered tiny residue positions baked in JS)
    shapes = B.finish()
    return shapes


def build_clock_text():
    """Extruded '10:00' emissive clock digits facing the camera (+Z)."""
    bpy.ops.object.text_add(location=(0, 0, 0))
    ob = bpy.context.object
    ob.data.body = "10:00"
    ob.data.align_x = "CENTER"
    ob.data.align_y = "CENTER"
    ob.data.size = 2.15
    ob.data.extrude = 0.06
    ob.data.space_character = 1.04
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.object
    # text lies in XY facing +Z (Blender). Rotate +90 about X -> faces -Y (Blender three +Z), then place.
    M = Matrix.Translation((MX, -(MZ + 0.52), 14.3)) @ Matrix.Rotation(math.pi / 2, 4, "X")
    ob.data.transform(M)
    ob.data.materials.clear()
    ob.data.materials.append(get_mat("E_Clock"))
    ob.name = "clocktext"
    print("clocktext verts", len(ob.data.vertices))
    return ob


def setup_preview_camera():
    import mathutils
    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens_unit = "FOV"
    cam_data.angle = math.radians(34.0)
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    pos_b = C @ Vector((0.0, 5.4, 34.0))
    look_b = C @ Vector((0.0, 6.8, -10.0))
    cam.location = pos_b
    cam.rotation_euler = (look_b - pos_b).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam
    return cam


def add_sun(name, strength, rot_deg, col=(1, 0.93, 0.82)):
    d = bpy.data.lights.new(name, "SUN")
    d.energy = strength
    d.color = col
    o = bpy.data.objects.new(name, d)
    o.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    bpy.context.scene.collection.objects.link(o)
    return o


def render_preview():
    sc = bpy.context.scene
    setup_preview_camera()
    for ob in bpy.data.objects:
        if ob.name.startswith("wreck__"):
            ob.hide_render = True
    add_sun("Key", 3.2, (52, 0, -38))
    add_sun("Fill", 0.8, (60, 0, 140), (0.7, 0.8, 1.0))
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 12
    sc.cycles.use_denoising = False
    sc.cycles.device = "CPU"
    sc.render.resolution_x = 1280
    sc.render.resolution_y = 720
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = "PNG"
    sc.render.filepath = PREVIEW
    sc.world = bpy.data.worlds.new("W")
    sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.36, 0.55, 0.82, 1.0)
        bg.inputs[1].default_value = 1.0
    try:
        bpy.ops.render.render(write_still=True)
        print("preview written", PREVIEW)
    except Exception as e:
        print("preview render failed:", e)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    shapes = []
    shapes += build_world()
    shapes += build_machine()
    shapes += build_wreck()
    build_clock_text()
    print("built shapes:")
    total = 0
    for name, polys in shapes:
        total += polys
        print(f"  {name}: {polys}")
    print("total polygons", total)


    # bounds in three.js coords
    mn = [1e9, 1e9, 1e9]
    mx = [-1e9, -1e9, -1e9]
    for ob in bpy.data.objects:
        if ob.type != "MESH" or ob.name.startswith("wreck__"):
            continue
        for v in ob.data.vertices:
            wco = C.inverted() @ v.co
            for i in range(3):
                mn[i] = min(mn[i], wco[i])
                mx[i] = max(mx[i], wco[i])

    # save .blend (preview state, without preview cam/sun)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)

    manifest = {
        "generator": "blender " + bpy.app.version_string,
        "script": "productions/my-short-3d/blender/build_doomstadt.py",
        "glb": "public/models/doomstadt.glb",
        "groups": {"world": [], "machine": [], "wreck": [], "clocktext": ["clocktext"]},
        "bounds": {"min": [round(v, 2) for v in mn], "max": [round(v, 2) for v in mx]},
        "totalPolygons": total,
        "machineCenter": [MX, 0.0, MZ],
    }
    for name, polys in shapes:
        grp = name.split("__")[0]
        manifest["groups"][grp].append({"name": name, "material": name.split("__")[-1], "polygons": polys})
    with open(MANIFEST, "w") as f:
        json.dump(manifest, f, indent=2)

    # export GLB (all mesh objects)
    bpy.ops.export_scene.gltf(
        filepath=GLB, export_format="GLB", export_apply=True, export_yup=True,
        export_cameras=False, export_lights=False, export_materials="EXPORT",
        export_texcoords=False, export_normals=True,
    )
    print("GLB written", GLB, os.path.getsize(GLB), "bytes")

    if "--preview" in sys.argv:
        render_preview()


main()

