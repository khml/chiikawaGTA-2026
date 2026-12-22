"""ちいかわたちと町の住人（ちいかわ族と、オリジナルの甲冑の住人）のゲーム用3Dモデル（GLBと.blend）を生成する。

uv run --no-project --python 3.11 --with bpy==5.0.1 --with pillow \
    scripts/modeling/build_characters.py [--preview DIR]

寸法は正面写真から測った比率で、足元から頭頂までを1.0としている。
座標はBlenderの慣例どおり -Y が正面、+X がキャラクターの左手側。
"""

import argparse
import math
import sys
from functools import partial
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector
from PIL import Image, ImageDraw

OUT_DIR = Path(__file__).resolve().parents[2] / "assets" / "models"

WHITE = (247, 246, 245)
BLACK = (24, 20, 20)
PINK = (247, 168, 172)
TONGUE = (240, 130, 135)
BLUE = (74, 155, 222)
CREAM = (250, 228, 180)
PALE_BLUE = (168, 216, 238)
GRAY = (104, 122, 126)
PAJAMA = (200, 222, 146)

# テクスチャは左半分が正面、右半分が背面の投影。どちらも同じ範囲を写す。
TILE = 1024
SPAN = 0.86
X_MIN, Z_MIN = -SPAN / 2, 0.26
SUPERSAMPLE = 3

HEAD_CENTER = Vector((0, 0, 0.675))
HEAD_SIZE = Vector((0.417, 0.37, 0.325))


# ---------- テクスチャ ----------

class Painter:
    """ワールド座標(x, z)で正面タイルに描く。"""

    def __init__(self, base):
        self.scale = TILE * SUPERSAMPLE / SPAN
        size = TILE * SUPERSAMPLE
        self.image = Image.new("RGB", (size * 2, size), base)
        self.draw = ImageDraw.Draw(self.image)
        self.offset = 0

    def px(self, x, z):
        return (
            (x - X_MIN) * self.scale + self.offset,
            (Z_MIN + SPAN - z) * self.scale,
        )

    def ellipse(self, x, z, rx, rz, color):
        left, top = self.px(x - rx, z + rz)
        right, bottom = self.px(x + rx, z - rz)
        self.draw.ellipse((left, top, right, bottom), fill=color)

    def polygon(self, points, color):
        self.draw.polygon([self.px(*p) for p in points], fill=color)

    def stroke(self, points, width, color=BLACK):
        points = smooth(points)
        for (x0, z0), (x1, z1) in zip(points, points[1:]):
            steps = max(1, int(math.hypot(x1 - x0, z1 - z0) * self.scale / 3))
            for i in range(steps + 1):
                t = i / steps
                self.ellipse(
                    x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, width / 2, width / 2, color
                )

    def finish(self):
        return self.image.resize((TILE * 2, TILE), Image.LANCZOS)


def smooth(points, steps=12):
    """Catmull-Rom補間。"""
    if len(points) < 3:
        return points
    padded = [points[0], *points, points[-1]]
    out = []
    for p0, p1, p2, p3 in zip(padded, padded[1:], padded[2:], padded[3:]):
        for i in range(steps):
            t = i / steps
            out.append(tuple(
                0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t
                       + (3 * b - a - 3 * c + d) * t ** 3)
                for a, b, c, d in zip(p0, p1, p2, p3)
            ))
    return [*out, points[-1]]


def mirrored(points):
    return [(-x, z) for x, z in points]


def paint_eyes(p, x, z):
    for side in (-1, 1):
        cx = side * x
        p.ellipse(cx, z, 0.050, 0.054, BLACK)
        p.ellipse(cx, z + 0.018, 0.023, 0.023, WHITE)
        p.ellipse(cx, z - 0.026, 0.024, 0.014, WHITE)
        p.ellipse(cx, z - 0.018, 0.030, 0.014, BLACK)


def paint_cheeks(p, x, z, color=PINK):
    for side in (-1, 1):
        cx = side * x
        if color:
            p.ellipse(cx, z, 0.063, 0.052, color)
        for i in range(4):
            sx = cx + (i - 1.5) * 0.026
            p.stroke([(sx - 0.007, z - 0.020), (sx + 0.007, z + 0.022)], 0.011)


def paint_eyes_small_glint(p, x, z):
    for side in (-1, 1):
        cx = side * x
        p.ellipse(cx, z, 0.050, 0.052, BLACK)
        p.ellipse(cx, z + 0.015, 0.017, 0.021, WHITE)
        p.stroke([(cx - 0.010, z - 0.026), (cx, z - 0.029), (cx + 0.010, z - 0.026)],
                 0.008, WHITE)


def paint_mouth(p, z, inside):
    lip = [(0, z), (0.018, z - 0.014), (0.042, z - 0.013), (0.062, z + 0.006)]
    opening = [(-0.031, z - 0.014), (-0.027, z - 0.050), (0, z - 0.076),
               (0.027, z - 0.050), (0.031, z - 0.014)]
    p.polygon([*smooth(opening), (0, z)], inside)
    p.stroke(opening, 0.018)
    p.stroke(lip, 0.018)
    p.stroke(mirrored(lip), 0.018)
    p.stroke([(0, z), (0, z + 0.026)], 0.020)
    p.stroke([(-0.018, z - 0.105), (0, z - 0.111), (0.018, z - 0.105)], 0.013)


def paint_chiikawa(p):
    brow = [(0.100, 0.768), (0.132, 0.764), (0.166, 0.743)]
    p.stroke(brow, 0.013)
    p.stroke(mirrored(brow), 0.013)
    paint_eyes(p, 0.127, 0.645)
    paint_cheeks(p, 0.238, 0.569)
    paint_mouth(p, 0.548, WHITE)


def paint_hachiware(p):
    half = [(0, 0.892), (0.045, 0.850), (0.110, 0.812), (0.200, 0.791),
            (0.300, 0.785), (0.372, 0.790), (0.430, 0.795)]
    # 中央の尖りを残すため、左右を別々に補間する
    line = [*reversed(mirrored(smooth(half))), *smooth(half)]
    area = [(X_MIN, 1.2), *line, (-X_MIN, 1.2)]
    for tile in (0, 1):
        p.offset = tile * TILE * SUPERSAMPLE
        p.polygon(area, BLUE)
    p.offset = 0
    for side in (-1, 1):
        p.stroke([(side * 0.120, 0.751), (side * 0.134, 0.750)], 0.015)
    paint_eyes(p, 0.130, 0.648)
    paint_cheeks(p, 0.213, 0.543)
    paint_mouth(p, 0.562, TONGUE)


def paint_usagi(p):
    brow = [(0.112, 0.922), (0.170, 0.908), (0.225, 0.870), (0.267, 0.800)]
    p.stroke(brow, 0.014)
    p.stroke(mirrored(brow), 0.014)
    paint_eyes_small_glint(p, 0.131, 0.703)
    paint_cheeks(p, 0.226, 0.606)

    z = 0.612
    lip = [(0, z), (0.018, z - 0.012), (0.042, z - 0.010), (0.062, z + 0.010)]
    p.polygon(smooth([(-0.036, z - 0.010), (-0.032, z - 0.060), (0, z - 0.110),
                      (0.032, z - 0.060), (0.036, z - 0.010)]), BLACK)
    p.polygon(smooth([(0, z - 0.040), (-0.020, z - 0.050), (-0.012, z - 0.080),
                      (0, z - 0.093), (0.012, z - 0.080), (0.020, z - 0.050),
                      (0, z - 0.040)]), TONGUE)
    p.stroke(lip, 0.018)
    p.stroke(mirrored(lip), 0.018)
    p.stroke([(0, z), (0, z + 0.026)], 0.020)
    p.stroke([(-0.024, z - 0.132), (0, z - 0.145), (0.024, z - 0.132)], 0.013)

    # 背面は無地なので、空いた右タイルを耳の模様と白の見本に使う
    p.offset = TILE * SUPERSAMPLE
    ear = [rabbit_ear_center(t) for t in (0.0, 0.2, 0.4, 0.6, 0.8)]
    inner = [(x + 0.002, z - EAR_UV_SHIFT) for x, z in ear]
    outer = [(x + 0.049, z - EAR_UV_SHIFT) for x, z in ear]
    top_x, top_z = rabbit_ear_center(0.93)
    tip = (top_x + 0.022, top_z - EAR_UV_SHIFT)
    p.polygon(smooth([*inner, tip, *reversed(outer)]), PINK)
    p.ellipse(*SWATCH, 0.04, 0.04, WHITE)
    p.offset = 0


def paint_swatch(p, color):
    p.offset = TILE * SUPERSAMPLE
    p.ellipse(*SWATCH, 0.04, 0.04, color)
    p.offset = 0


def paint_momonga(p):
    for side in (-1, 1):
        cx = side * 0.150
        # まぶたの重い目。白目を上下に分けて、眠そうに見せる
        p.ellipse(cx, 0.638, 0.070, 0.047, BLACK)
        p.ellipse(cx, 0.650, 0.051, 0.021, WHITE)
        p.ellipse(cx, 0.606, 0.032, 0.007, WHITE)
        p.stroke([(side * 0.072, 0.716), (side * 0.092, 0.700)], 0.013)
    p.ellipse(0, 0.650, 0.045, 0.048, PALE_BLUE)
    for side in (-1, 1):
        p.stroke([(side * 0.009, 0.664), (side * 0.010, 0.650)], 0.008)
    paint_cheeks(p, 0.247, 0.556)
    z = 0.566
    lip = [(0, z), (0.014, z - 0.016), (0.034, z - 0.015), (0.048, z + 0.002)]
    p.stroke(lip, 0.016)
    p.stroke(mirrored(lip), 0.016)
    p.stroke([(0, z), (0, z + 0.014)], 0.016)
    p.stroke([(-0.016, z - 0.050), (0, z - 0.055), (0.016, z - 0.050)], 0.012)
    paint_swatch(p, PALE_BLUE)


def paint_villager(p):
    paint_cheeks(p, 0.215, 0.610, None)


def paint_pajama(p):
    p.ellipse(0, 0.660, 0.325, 0.262, GRAY)
    paint_cheeks(p, 0.190, 0.640, None)
    paint_swatch(p, GRAY)


# ---------- 形状 ----------

def tile_uv(x, z, back=False):
    return (
        ((x - X_MIN) / SPAN + (1 if back else 0)) / 2,
        (z - Z_MIN) / SPAN,
    )


def is_back(corners):
    return sum(c.y for c in corners) > 0


def flat(uv):
    return lambda corners: [uv] * len(corners)


def head_uv(corners):
    back = is_back(corners)
    return [tile_uv(c.x, c.z, back) for c in corners]


# 単色の部位も同じテクスチャの無地部分を参照させ、マテリアルを1つに保つ
SWATCH = (0, 1.05)
BASE = flat(tile_uv(0, 0.36, back=True))
ACCENT = flat(tile_uv(*SWATCH, back=True))

EAR_UV_SHIFT = 0.5


def head_front_only_uv(corners):
    return (BASE if is_back(corners) else head_uv)(corners)


def rabbit_ear_uv(corners):
    if is_back(corners):
        return BASE(corners)
    return [tile_uv(abs(c.x), c.z - EAR_UV_SHIFT, back=True) for c in corners]


class MeshBuilder:
    def __init__(self):
        self.verts, self.faces, self.uvs, self.groups = [], [], [], {}

    def add(self, bone, rings, uv):
        """極・輪・極の順に並ぶ断面をつないで閉じた面にする。"""
        start = len(self.verts)
        index = []
        for ring in rings:
            index.append(range(len(self.verts), len(self.verts) + len(ring)))
            self.verts.extend(ring)
        self.groups.setdefault(bone, []).extend(range(start, len(self.verts)))
        for a, b in zip(index, index[1:]):
            n = max(len(a), len(b))
            for i in range(n):
                j = (i + 1) % n
                if len(a) == 1:
                    face = (a[0], b[j], b[i])
                elif len(b) == 1:
                    face = (a[i], a[j], b[0])
                else:
                    face = (a[i], a[j], b[j], b[i])
                self.faces.append(face)
                self.uvs.extend(uv([self.verts[v] for v in face]))


# 住人は遠くから見ることが多いので粗くして、共有用ファイルの容量を空ける。(周の分割, 段)の倍率
VILLAGER_DETAIL = (0.55, 0.6)
detail = (1.0, 1.0)


def lathe(profile, segments, matrix, squash=1.0):
    """(半径, 高さ)の列を下から上へ回転させる。"""
    segments = max(8, round(segments * detail[0]))
    rings = []
    for radius, height in profile:
        if radius < 1e-6:
            rings.append([matrix @ Vector((0, 0, height))])
            continue
        rings.append([
            matrix @ Vector((
                radius * math.cos(math.tau * i / segments),
                radius * squash * math.sin(math.tau * i / segments),
                height,
            ))
            for i in range(segments)
        ])
    return rings


def blob(center, size, segments, rows, top=2.0, bottom=2.0, rotation=None):
    """上下で角ばり具合を変えられる楕円体。指数2が通常の楕円。"""
    rows = max(6, round(rows * detail[1]))
    profile = []
    for i in range(rows + 1):
        phi = -math.pi / 2 + math.pi * i / rows
        power = 2 / (top if phi > 0 else bottom)
        radius = 0 if i in (0, rows) else math.cos(phi) ** power
        profile.append((radius, math.copysign(abs(math.sin(phi)) ** power, phi)))
    matrix = Matrix.Translation(center)
    if rotation:
        matrix = matrix @ rotation
    return lathe(profile, segments, matrix @ Matrix.Diagonal((*size, 1)))


def limb(start, end, r_start, r_end, segments=16, cap=5):
    """両端が丸い、太さの変わる棒。"""
    axis = Vector(end) - Vector(start)
    length = axis.length
    profile = [(0, -r_start)]
    for i in range(1, cap + 1):
        a = math.pi / 2 * i / cap
        profile.append((r_start * math.sin(a), -r_start * math.cos(a)))
    for i in range(cap):
        a = math.pi / 2 * i / cap
        profile.append((r_end * math.cos(a), length + r_end * math.sin(a)))
    profile.append((0, length + r_end))
    matrix = Matrix.Translation(start) @ axis.to_track_quat("Z", "Y").to_matrix().to_4x4()
    return lathe(profile, segments, matrix)


def cat_ear(side):
    profile = [(0, -0.02)]
    rows = 10
    for i in range(rows):
        # 先端の丸みが角ばらないよう、先端ほど断面を細かく刻む
        t = 1 - (1 - i / rows) ** 2
        profile.append((0.155 * (1 - t) ** 0.5 * (1 - 0.35 * t), t * 0.238))
    profile.append((0, 0.238))
    shear = Matrix.Identity(4)
    shear[0][2] = side * 0.20
    matrix = Matrix.Translation((side * 0.200, 0, 0.838)) @ shear
    return lathe(profile, 20, matrix, squash=0.66)


def rabbit_ear_center(t):
    return 0.072 + 0.026 * math.sin(math.pi * t), 0.950 + 0.450 * t


def rabbit_ear(side):
    rows, segments = 18, 20
    rings = []
    for i in range(rows + 1):
        t = (1 - math.cos(math.pi * i / rows)) / 2
        x, z = rabbit_ear_center(t)
        if i in (0, rows):
            rings.append([Vector((side * x, 0, z))])
            continue
        width = 0.057 * (1 - abs(2 * t - 1) ** 7) ** 0.5
        rings.append([
            Vector((
                side * x + width * math.cos(math.tau * k / segments),
                0.65 * width * math.sin(math.tau * k / segments),
                z,
            ))
            for k in range(segments)
        ])
    return rings


SHOULDER = Vector((0.245, 0, 0.360))
HAND = Vector((0.318, -0.012, 0.262))
HIP = Vector((0.095, 0, 0.130))
FOOT = Vector((0.092, 0, 0.049))


def build_mesh(add_features, face_uv):
    b = MeshBuilder()
    b.add("Head", blob(HEAD_CENTER, HEAD_SIZE, 48, 28, top=2.1, bottom=2.6), face_uv)
    b.add("Body", blob((0, 0, 0.300), (0.268, 0.235, 0.225), 36, 20, bottom=2.2), BASE)
    for side, tag in ((1, "L"), (-1, "R")):
        flip = Vector((side, 1, 1))
        b.add(f"Arm.{tag}", limb(SHOULDER * flip, HAND * flip, 0.040, 0.047), BASE)
        b.add(f"Leg.{tag}", limb(HIP * flip, FOOT * flip, 0.056, 0.049), BASE)
    add_features(b)
    return b


def chiikawa_features(b):
    for side in (1, -1):
        b.add("Head", blob((side * 0.231, 0, 0.978), (0.068,) * 3, 20, 12), BASE)
    b.add("Tail", blob((0, 0.222, 0.205), (0.042,) * 3, 16, 10), BASE)


def hachiware_features(b):
    for side in (1, -1):
        b.add("Head", cat_ear(side), ACCENT)
    b.add("Tail", limb((0, 0.195, 0.180), (0, 0.300, 0.235), 0.030, 0.034), ACCENT)


def usagi_features(b):
    for side in (1, -1):
        b.add("Head", rabbit_ear(side), rabbit_ear_uv)
    b.add("Tail", blob((0, 0.240, 0.215), (0.078, 0.066, 0.078), 20, 12), ACCENT)


def momonga_features(b):
    for side in (1, -1):
        tilt = Matrix.Rotation(math.radians(side * 16), 4, "Y")
        b.add("Head", blob((side * 0.272, 0, 1.040), (0.112, 0.055, 0.155), 24, 14,
                           rotation=tilt), BASE)
        b.add("Head", blob((side * 0.280, -0.032, 1.045), (0.076, 0.030, 0.112), 20, 10,
                           rotation=tilt), ACCENT)
        # ほほの毛。尖らせるとトゲに見えるため、丸い房を重ねてふくらませる
        b.add("Head", blob((side * 0.385, 0.015, 0.580), (0.098, 0.150, 0.150), 18, 12), BASE)
        for degrees in (52, 22, -8, -38, -68):
            a = math.radians(degrees)
            for y in (-0.050, 0.075):
                root = (side * (0.370 + 0.050 * math.cos(a)), y, 0.580 + 0.085 * math.sin(a))
                tip = (side * (0.385 + 0.085 * math.cos(a)), y * 1.15, 0.572 + 0.140 * math.sin(a))
                b.add("Head", limb(root, tip, 0.050, 0.026, segments=8, cap=2), BASE)

    lean = Matrix.Rotation(math.radians(-34), 4, "X")
    b.add("Tail", blob((0, 0.400, 0.400), (0.165, 0.130, 0.290), 28, 18, top=2.3,
                       rotation=lean), ACCENT)


def horn(x, height, radius):
    profile = [(0, -0.03), (radius, 0), (radius * 0.78, height * 0.35),
               (radius * 0.48, height * 0.70), (radius * 0.20, height * 0.94), (0, height)]
    base = HEAD_CENTER.z + HEAD_SIZE.z * math.sqrt(1 - (x / HEAD_SIZE.x) ** 2) - 0.015
    return lathe(profile, 18, Matrix.Translation((x, 0, base)))


def villager_horn_features(b):
    b.add("Head", horn(0, 0.140, 0.062), BASE)
    b.add("Tail", blob((0, 0.222, 0.205), (0.042,) * 3, 16, 10), BASE)


def pajama_features(b):
    for side in (1, -1):
        b.add("Head", horn(side * 0.120, 0.095, 0.048), BASE)
        b.add("Head", blob((side * 0.305, 0, 0.925), (0.062,) * 3, 20, 12), BASE)
    b.add("Tail", limb((0, 0.195, 0.190), (0, 0.300, 0.235), 0.016, 0.016), ACCENT)
    b.add("Tail", blob((0, 0.325, 0.250), (0.036, 0.050, 0.036), 14, 10), ACCENT)


BONES = {
    # 名前: (親, 根元, 先端)
    "Root": (None, (0, 0, 0), (0, 0, 0.10)),
    "Body": ("Root", (0, 0, 0.13), (0, 0, 0.40)),
    "Head": ("Body", (0, 0, 0.40), (0, 0, 1.00)),
    "Arm.L": ("Body", SHOULDER, HAND),
    "Arm.R": ("Body", SHOULDER * Vector((-1, 1, 1)), HAND * Vector((-1, 1, 1))),
    "Leg.L": ("Root", HIP, FOOT),
    "Leg.R": ("Root", HIP * Vector((-1, 1, 1)), FOOT * Vector((-1, 1, 1))),
    "Tail": ("Body", (0, 0.195, 0.190), (0, 0.300, 0.235)),
}


# ---------- 甲冑の住人 ----------
# 丸い住人とは頭身が違うので、形と骨を別に持つ。顔は描かず、色の帯を引いた小さなテクスチャと形で作る。

ARMOR_COLORS = {
    "steel": (48, 112, 116),
    "trim": (196, 128, 82),
    "cape": (222, 172, 60),
    "leaf": (126, 184, 86),
    "lens": (26, 34, 44),
    "glow": (255, 236, 150),
}
ARMOR_SHOULDER = Vector((0.235, 0, 0.885))
ARMOR_HAND = Vector((0.345, -0.015, 0.580))
ARMOR_HIP = Vector((0.110, 0, 0.500))
ARMOR_FOOT = Vector((0.118, -0.012, 0.085))


def mirror_x(v, side):
    return v * Vector((side, 1, 1))


def stripes(colors):
    """色の帯を並べたテクスチャ。形の側は paint_of で色を選ぶ。"""
    image = Image.new("RGB", (64 * len(colors), 64))
    draw = ImageDraw.Draw(image)
    for i, color in enumerate(colors.values()):
        draw.rectangle((64 * i, 0, 64 * i + 63, 63), fill=color)
    return image


def paint_of(color, colors=ARMOR_COLORS):
    return flat(((list(colors).index(color) + 0.5) / len(colors), 0.5))


def disc(center, radius, depth, segments=28):
    """正面を向いた、縁を面取りした円盤。"""
    profile = [(0, 0), (radius, 0), (radius, depth * 0.6), (radius * 0.88, depth), (0, depth)]
    return lathe(profile, segments, Matrix.Translation(center) @ Matrix.Rotation(math.radians(90), 4, "X"))


def band(z, radius, height, squash=1.0, segments=36):
    profile = [(0, z), (radius * 0.96, z), (radius, z + height * 0.3), (radius, z + height * 0.7),
               (radius * 0.96, z + height), (0, z + height)]
    return lathe(profile, segments, Matrix.Identity(4), squash)


def armor_mesh():
    b = MeshBuilder()
    steel, trim = paint_of("steel"), paint_of("trim")

    # 上が平らな桶形の兜
    helmet = [(0, 0.975), (0.180, 0.975), (0.195, 1.000), (0.216, 1.290), (0.205, 1.325),
              (0.170, 1.350), (0, 1.362)]
    b.add("Head", lathe(helmet, 40, Matrix.Identity(4)), steel)
    b.add("Head", band(0.985, 0.212, 0.040), trim)
    b.add("Head", band(1.275, 0.226, 0.034), trim)
    b.add("Head", disc((0, -0.192, 1.150), 0.108, 0.040), trim)
    b.add("Head", disc((0, -0.226, 1.150), 0.082, 0.014), paint_of("lens"))
    for side in (1, -1):
        b.add("Head", blob((side * 0.031, -0.241, 1.155), (0.017, 0.010, 0.021), 12, 8), paint_of("glow"))
    b.add("Head", limb((0, 0, 1.350), (0, 0, 1.425), 0.012, 0.010, segments=8, cap=2), paint_of("leaf"))
    for side in (1, -1):
        tilt = Matrix.Rotation(math.radians(-side * 28), 4, "Y")
        b.add("Head", blob((side * 0.055, 0, 1.445), (0.062, 0.030, 0.020), 16, 8, rotation=tilt),
              paint_of("leaf"))

    b.add("Body", blob((0, 0, 0.740), (0.215, 0.165, 0.250), 36, 20, top=3.0, bottom=2.4), steel)
    b.add("Body", band(0.555, 0.200, 0.055, squash=0.80), trim)
    b.add("Body", blob((0, -0.163, 0.780), (0.050, 0.022, 0.062), 16, 10, top=1.2, bottom=1.2), trim)

    for side, tag in ((1, "L"), (-1, "R")):
        shoulder, hand = mirror_x(ARMOR_SHOULDER, side), mirror_x(ARMOR_HAND, side)
        hip, foot = mirror_x(ARMOR_HIP, side), mirror_x(ARMOR_FOOT, side)
        b.add("Body", blob((side * 0.238, 0, 0.920), (0.100, 0.105, 0.078), 24, 14), trim)
        b.add(f"Arm.{tag}", limb(shoulder, hand, 0.050, 0.055), steel)
        b.add(f"Arm.{tag}", blob(hand, (0.068, 0.068, 0.072), 18, 12), trim)
        b.add(f"Leg.{tag}", limb(hip, foot, 0.072, 0.064), steel)
        b.add(f"Leg.{tag}", blob((side * 0.114, -0.070, 0.300), (0.048, 0.022, 0.052), 14, 10), trim)
        b.add(f"Leg.{tag}", blob((side * 0.118, -0.030, 0.058), (0.092, 0.122, 0.058), 24, 14,
                                 bottom=3.5), trim)

    # 裾へ広がる薄い形。楕円体だと背中に板を背負ったように見える
    cape = [(0, 0.405), (0.215, 0.415), (0.262, 0.450), (0.232, 0.620), (0.165, 0.860), (0.125, 0.935), (0, 0.940)]
    b.add("Tail", lathe(cape, 36, Matrix.Translation((0, 0.192, 0)), squash=0.13), paint_of("cape"))
    return b


ARMOR_BONES = {
    "Root": (None, (0, 0, 0), (0, 0, 0.10)),
    "Body": ("Root", (0, 0, 0.52), (0, 0, 0.95)),
    "Head": ("Body", (0, 0, 0.97), (0, 0, 1.36)),
    "Arm.L": ("Body", ARMOR_SHOULDER, ARMOR_HAND),
    "Arm.R": ("Body", mirror_x(ARMOR_SHOULDER, -1), mirror_x(ARMOR_HAND, -1)),
    "Leg.L": ("Root", ARMOR_HIP, ARMOR_FOOT),
    "Leg.R": ("Root", mirror_x(ARMOR_HIP, -1), mirror_x(ARMOR_FOOT, -1)),
    # マント。町の住人の骨の名前にそろえて、しっぽとして揺らす
    "Tail": ("Body", (0, 0.180, 0.930), (0, 0.200, 0.450)),
}


# ---------- 卵形の住人 ----------
# 原作の「丸い頭と胴」とは違う一体型の体にして、持ち物で見分ける。

EGG_SHOULDER = Vector((0.262, 0, 0.520))
EGG_HAND = Vector((0.368, -0.020, 0.345))
EGG_HIP = Vector((0.110, 0, 0.220))
EGG_FOOT = Vector((0.118, -0.010, 0.050))
EGG_SQUASH = 0.92
# (半径, 高さ)
EGG_PROFILE = [(0, 0.140), (0.170, 0.160), (0.262, 0.245), (0.300, 0.400), (0.287, 0.560),
               (0.240, 0.735), (0.170, 0.880), (0.090, 0.970), (0, 1.000)]

EGG_BONES = {
    "Root": (None, (0, 0, 0), (0, 0, 0.10)),
    "Body": ("Root", (0, 0, 0.18), (0, 0, 0.55)),
    "Head": ("Body", (0, 0, 0.60), (0, 0, 1.00)),
    "Arm.L": ("Body", EGG_SHOULDER, EGG_HAND),
    "Arm.R": ("Body", mirror_x(EGG_SHOULDER, -1), mirror_x(EGG_HAND, -1)),
    "Leg.L": ("Root", EGG_HIP, EGG_FOOT),
    "Leg.R": ("Root", mirror_x(EGG_HIP, -1), mirror_x(EGG_FOOT, -1)),
    "Tail": ("Body", (0, 0.200, 0.300), (0, 0.300, 0.320)),
}

# 4体で同じ色の並びを使い、体の色だけを差し替える
GEAR_COLORS = {
    "dark": (40, 36, 48), "white": (244, 240, 230), "rust": (190, 92, 66),
    "mustard": (222, 172, 60), "olive": (96, 104, 70), "navy": (58, 82, 128), "leather": (130, 90, 60),
}


def egg_resident(body_color, gear):
    colors = {"body": body_color, **GEAR_COLORS}

    def shape():
        b = MeshBuilder()
        paint = partial(paint_of, colors=colors)
        b.add("Body", lathe(EGG_PROFILE, 40, Matrix.Identity(4), EGG_SQUASH), paint("body"))
        for side, tag in ((1, "L"), (-1, "R")):
            b.add("Body", blob((side * 0.072, -0.236, 0.690), (0.026, 0.020, 0.036), 14, 10), paint("dark"))
            b.add(f"Arm.{tag}", limb(mirror_x(EGG_SHOULDER, side), mirror_x(EGG_HAND, side), 0.050, 0.046), paint("body"))
            b.add(f"Leg.{tag}", limb(mirror_x(EGG_HIP, side), mirror_x(EGG_FOOT, side), 0.060, 0.050), paint("body"))
            b.add(f"Leg.{tag}", blob((side * 0.118, -0.035, 0.040), (0.072, 0.100, 0.042), 18, 10, bottom=3.5),
                  paint("leather"))
        b.add("Body", blob((0, -0.256, 0.620), (0.034, 0.022, 0.018), 12, 8), paint("leather"))
        gear(b, paint)
        return b

    return partial(stripes, colors), shape, EGG_BONES


def ring(center, radius, thickness, axis_to_front=True, squash=1.0, segments=28):
    """太さのある輪。axis_to_front なら正面向き、そうでなければ水平。"""
    profile = [(radius - thickness, 0), (radius, -thickness), (radius + thickness, 0),
               (radius, thickness), (radius - thickness, 0)]
    turn = Matrix.Rotation(math.radians(90), 4, "X") if axis_to_front else Matrix.Identity(4)
    return lathe(profile, segments, Matrix.Translation(center) @ turn, squash)


def box(center, size, rotation=None):
    """角の丸い箱。"""
    return blob(center, size, 24, 14, top=8.0, bottom=8.0, rotation=rotation)


def gourmet_gear(b, paint):
    # 背中の大きな包みと、首もとの前掛け
    b.add("Body", blob((0, 0.330, 0.540), (0.230, 0.170, 0.205), 28, 16, bottom=3.0), paint("rust"))
    for side in (1, -1):
        tilt = Matrix.Rotation(math.radians(side * 38), 4, "Y")
        b.add("Body", blob((side * 0.070, 0.330, 0.775), (0.050, 0.040, 0.100), 12, 8, rotation=tilt), paint("rust"))
    b.add("Body", blob((0, -0.268, 0.455), (0.140, 0.032, 0.105), 20, 12, bottom=1.3), paint("white"))
    b.add("Body", ring((0, 0, 0.545), 0.292, 0.016, axis_to_front=False, squash=EGG_SQUASH), paint("white"))


def cook_gear(b, paint):
    b.add("Body", lathe([(0, 0.940), (0.135, 0.940), (0.135, 1.140), (0, 1.140)], 32, Matrix.Identity(4)), paint("white"))
    b.add("Body", blob((0, 0, 1.175), (0.205, 0.195, 0.095), 28, 14), paint("white"))
    for side in (1, -1):
        b.add("Body", ring((side * 0.072, -0.252, 0.690), 0.055, 0.009), paint("dark"))
    b.add("Body", limb((-0.018, -0.256, 0.690), (0.018, -0.256, 0.690), 0.008, 0.008, segments=8, cap=2), paint("dark"))
    b.add("Body", box((0, -0.270, 0.350), (0.160, 0.026, 0.140)), paint("white"))
    b.add("Body", ring((0, 0, 0.470), 0.298, 0.018, axis_to_front=False, squash=EGG_SQUASH), paint("navy"))


def explorer_gear(b, paint):
    b.add("Body", ring((0, 0, 0.805), 0.213, 0.022, axis_to_front=False, squash=EGG_SQUASH), paint("leather"))
    for side in (1, -1):
        b.add("Body", ring((side * 0.066, -0.214, 0.805), 0.047, 0.018), paint("mustard"))
        b.add("Body", blob((side * 0.066, -0.212, 0.805), (0.040, 0.016, 0.040), 16, 8), paint("navy"))
    b.add("Body", box((0, 0.345, 0.500), (0.215, 0.135, 0.245)), paint("olive"))
    b.add("Body", box((0, 0.490, 0.420), (0.140, 0.040, 0.100)), paint("leather"))
    b.add("Body", limb((-0.250, 0.345, 0.800), (0.250, 0.345, 0.800), 0.080, 0.080), paint("mustard"))


def bookseller_gear(b, paint):
    for side in (1, -1):
        x, y, z, w, h = side * 0.076, -0.258, 0.690, 0.056, 0.048
        corners = [(x - w, y, z - h), (x + w, y, z - h), (x + w, y, z + h), (x - w, y, z + h)]
        for a, c in zip(corners, corners[1:] + corners[:1]):
            b.add("Body", limb(a, c, 0.010, 0.010, segments=8, cap=2), paint("dark"))
    b.add("Body", limb((-0.022, -0.262, 0.700), (0.022, -0.262, 0.700), 0.008, 0.008, segments=8, cap=2), paint("dark"))
    b.add("Body", ring((0, 0, 0.535), 0.292, 0.040, axis_to_front=False, squash=EGG_SQUASH), paint("mustard"))
    # 頭より高く積んだ本。少しずつずらして束に見えないようにする
    for i, (color, width, turn) in enumerate((("navy", 0.215, 4), ("rust", 0.190, -9), ("olive", 0.205, 7),
                                              ("white", 0.170, -5), ("leather", 0.185, 11))):
        b.add("Body", box((0, 0.385, 0.400 + i * 0.128), (width, 0.125, 0.066),
                          rotation=Matrix.Rotation(math.radians(turn), 4, "Z")), paint(color))


# ---------- アニメーション ----------
# すべてその場で動くループ。前進はゲーム側で行う。
# 各関数は周期内の位置(0〜1)を受け取り、{ボーン: (X, Y, Z回転[度], 移動)}を返す。
# 回転軸はワールド基準で、X回転の正は「上端が前、下端が後ろ」に動く向き。

FPS = 30


def wave(phase, offset=0.0):
    return math.sin(math.tau * (phase + offset))


def grounded_height(leg_degrees, leg_length):
    """脚を振ると足裏が弧を描いて浮くので、その分だけ全身を下げて接地させる。"""
    return -leg_length * (1 - math.cos(math.radians(leg_degrees)))


def idle(phase, leg_length):
    breath = wave(phase)
    return {
        "Body": (0, 0, 0, (0, 0, 0.006 * breath)),
        "Head": (1.5 * wave(phase, -0.12), 0, 0, (0, 0, 0.005 * wave(phase, -0.08))),
        "Arm.L": (0, -4 - 4 * breath, 0, (0, 0, 0)),
        "Arm.R": (0, 4 + 4 * breath, 0, (0, 0, 0)),
        "Tail": (0, 0, 10 * wave(phase * 2), (0, 0, 0)),
    }


def gait(phase, leg_length, stride, lift, arm, lean, sway, hop):
    swing = stride * wave(phase, 0.25)
    # 前へ振っている間の脚だけを持ち上げ、もう一方を接地させる
    lift_l, lift_r = max(0, wave(phase)) * lift, max(0, -wave(phase)) * lift
    height = grounded_height(swing, leg_length) + hop * abs(wave(phase, 0.25))
    side = wave(phase)
    return {
        "Root": (0, 0, 0, (0, 0, height)),
        "Body": (lean, sway * side, -sway * wave(phase, 0.25), (0, 0, 0)),
        "Head": (-lean * 0.7, -sway * 0.5 * side, sway * 0.7 * wave(phase, 0.25), (0, 0, 0)),
        "Arm.L": (-arm * wave(phase, 0.25), -10, 0, (0, 0, 0)),
        "Arm.R": (arm * wave(phase, 0.25), 10, 0, (0, 0, 0)),
        "Leg.L": (swing, 0, 0, (0, 0, lift_l)),
        "Leg.R": (-swing, 0, 0, (0, 0, lift_r)),
        "Tail": (0, 0, 18 * side, (0, 0, 0)),
    }


def walk(phase, leg_length, stride=32, arm=32):
    return gait(phase, leg_length, stride=stride, lift=0.028, arm=arm, lean=2, sway=5, hop=0)


def run(phase, leg_length):
    return gait(phase, leg_length, stride=52, lift=0.040, arm=65, lean=12, sway=6, hop=0.055)


# コマ数は4の倍数にする。着地の瞬間（周期の1/4）がコマに乗らないと、足が浮いて見える
CLIPS = {"Idle": (idle, 60), "Walk": (walk, 24), "Run": (run, 16)}


def apply_pose(rig, pose):
    for bone in rig.pose.bones:
        rx, ry, rz, move = pose.get(bone.name, (0, 0, 0, (0, 0, 0)))
        rest = bone.bone.matrix_local.to_3x3()
        turn = Euler([math.radians(a) for a in (rx, ry, rz)]).to_matrix()
        bone.rotation_mode = "QUATERNION"
        bone.rotation_quaternion = (rest.inverted() @ turn @ rest).to_quaternion()
        bone.location = rest.inverted() @ Vector(move)


def add_clips(rig, leg_length, clips):
    bpy.context.scene.render.fps = FPS
    data = rig.animation_data_create()
    for name, (motion, frames) in clips.items():
        action = bpy.data.actions.new(name)
        data.action = action
        for frame in range(frames + 1):
            # 最終フレームを先頭と同じ姿勢にして、ループの継ぎ目をなくす
            apply_pose(rig, motion(frame % frames / frames, leg_length))
            for bone in rig.pose.bones:
                bone.keyframe_insert("rotation_quaternion", frame=frame)
                bone.keyframe_insert("location", frame=frame)
        data.action = None
        track = data.nla_tracks.new()
        track.name = name
        track.strips.new(name, 0, action)
        # 複数のトラックが有効だと、.blendを開いたときに動きが混ざる
        track.mute = True
    apply_pose(rig, {})


def round_body(base, paint, add_features, face_uv=head_uv):
    """丸い体のキャラクターの(テクスチャ, 形, 骨)。"""
    def texture():
        painter = Painter(base)
        paint(painter)
        return painter.finish()
    return texture, lambda: build_mesh(add_features, face_uv), BONES


def build_character(name, texture, shape, bones, clips=CLIPS):
    global detail
    detail = VILLAGER_DETAIL if name.startswith(("villager_", "creature_", "item_")) else (1.0, 1.0)
    bpy.ops.wm.read_factory_settings(use_empty=True)

    texture_path = OUT_DIR / f"{name}.png"
    texture().save(texture_path, optimize=True)

    builder = shape()
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(builder.verts, [], builder.faces)
    layer = mesh.uv_layers.new(name="UVMap")
    layer.data.foreach_set("uv", [c for uv in builder.uvs for c in uv])
    mesh.shade_smooth()
    if mesh.validate(verbose=True):
        raise RuntimeError(f"{name}: 不正な面があります")

    image = bpy.data.images.load(str(texture_path))
    image.pack()
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    shader = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Roughness"].default_value = 0.65
    texture = nodes.new("ShaderNodeTexImage")
    texture.image = image
    material.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    mesh.materials.append(material)

    body = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(body)
    for bone, indices in builder.groups.items():
        body.vertex_groups.new(name=bone).add(indices, 1.0, "REPLACE")

    armature = bpy.data.armatures.new(f"{name}_rig")
    rig = bpy.data.objects.new(f"{name}_rig", armature)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for bone, (parent, head, tail) in bones.items():
        edit = armature.edit_bones.new(bone)
        edit.head, edit.tail = head, tail
        if parent:
            edit.parent = armature.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    body.parent = rig
    body.modifiers.new("Armature", "ARMATURE").object = rig
    if clips:
        add_clips(rig, Vector(bones["Leg.L"][1]).z - Vector(bones["Leg.L"][2]).z, clips)

    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT_DIR / f"{name}.blend"))
    bpy.ops.export_scene.gltf(
        filepath=str(OUT_DIR / f"{name}.glb"),
        export_format="GLB",
        export_animation_mode="NLA_TRACKS",
    )
    mesh.calc_loop_triangles()
    print(f"{name}: {len(mesh.loop_triangles)} triangles")


# ---------- 確認用レンダリング ----------

def render_preview(name, out_dir):
    """書き出したGLBを読み直して描く。GLB側の欠落に気づくため、元シーンは使わない。"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(OUT_DIR / f"{name}.glb"))
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = 420, 480
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.62, 0.70, 1)
    scene.world = world
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle = 2.0, 0.4
    scene.collection.objects.link(sun)
    camera = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    height = max(v.co.z for o in scene.objects if o.type == "MESH" and o.vertex_groups
                 for v in o.data.vertices)
    width = 2 * max(max(abs(v.co.x), abs(v.co.y)) for o in scene.objects if o.type == "MESH" and o.vertex_groups
                    for v in o.data.vertices)
    camera.data.type, camera.data.ortho_scale = "ORTHO", max(height, width) * 1.2
    scene.collection.objects.link(camera)
    scene.camera = camera

    rig = next(o for o in scene.objects if o.type == "ARMATURE")
    # 読み込まれたアニメーションが残ると、下で付ける姿勢が上書きされる
    rig.animation_data_clear()
    apply_pose(rig, {})
    shots = [("1front", 0, False), ("2quarter", 40, False), ("3side", 90, False),
             ("4back", 180, False), ("5pose", 30, True)]
    for label, degrees, posed in shots:
        if posed:
            for bone, angle in (("Arm.L", 70), ("Arm.R", -70), ("Leg.L", -35),
                                ("Leg.R", 35), ("Head", 0)):
                pose = rig.pose.bones.get(bone)
                if not pose:
                    continue
                axis = pose.bone.matrix_local.to_3x3().inverted() @ Vector((1, 0, 0))
                pose.rotation_mode = "QUATERNION"
                pose.rotation_quaternion = Matrix.Rotation(
                    math.radians(angle), 3, axis).to_quaternion()
        turn = Matrix.Rotation(math.radians(degrees), 4, "Z")
        camera.matrix_world = (
            Matrix.Translation((0, 0, height / 2)) @ turn
            @ Matrix.Rotation(math.radians(84), 4, "X") @ Matrix.Translation((0, 0, 4))
        )
        sun.matrix_world = turn @ Matrix.Rotation(math.radians(-25), 4, "Y") \
            @ Matrix.Rotation(math.radians(45), 4, "X")
        scene.render.filepath = str(Path(out_dir).resolve() / f"{name}_{label}.png")
        bpy.ops.render.render(write_still=True)


# 脚が長いので、丸い住人と同じ歩幅と周期では足が地面を滑る。
# ゲームは Walk の等倍を秒速0.35とみなして再生速度を決めるため、それに合う値にしている
ARMOR_CLIPS = {**CLIPS, "Walk": (partial(walk, stride=24, arm=24), 56)}


# ---------- 町の外の生き物と道具 ----------
# 住人と同じ骨の名前を使う。四つ足では Arm が前脚になる。

CREATURE_COLORS = {
    "plum": (132, 108, 156), "moss": (122, 150, 92), "sand": (232, 194, 120), "navy": (58, 74, 112),
    "orange": (226, 132, 70), "fur": (244, 240, 230), "shade": (214, 206, 196), "dark": (40, 32, 36),
    "white": (250, 250, 248), "wood": (170, 120, 80), "teal": (70, 156, 160),
}
creature_paint = partial(paint_of, colors=CREATURE_COLORS)


def quadruped_bones(front, back, head, tail):
    """前脚と後脚の付け根(左側)から、骨を左右対称に作る。"""
    bones = {
        "Root": (None, (0, 0, 0), (0, 0, 0.1)),
        "Body": ("Root", (0, 0, front[2]), (0, 0, front[2] + 0.2)),
        "Head": ("Body", head, (head[0], head[1], head[2] + 0.2)),
        "Tail": ("Body", tail, (tail[0], tail[1] + 0.2, tail[2] + 0.1)),
    }
    for tag, side in (("L", 1), ("R", -1)):
        for name, parent, (x, y, z) in (("Arm", "Body", front), ("Leg", "Root", back)):
            bones[f"{name}.{tag}"] = (parent, (side * x, y, z), (side * x, y, 0.04))
    return bones


def creature_gait(phase, leg_length, stride, hop=0.0):
    swing = stride * wave(phase, 0.25)
    side = wave(phase)
    height = grounded_height(swing, leg_length) + hop * abs(wave(phase, 0.25))
    return {
        "Root": (0, 0, 0, (0, 0, height)),
        "Head": (3 * wave(phase * 2), 0, 3 * side, (0, 0, 0)),
        # 対角の脚を同時に出すと、四つ足が転ばずに歩いて見える
        "Arm.L": (swing, 0, 0, (0, 0, 0)), "Arm.R": (-swing, 0, 0, (0, 0, 0)),
        "Leg.L": (-swing, 0, 0, (0, 0, 0)), "Leg.R": (swing, 0, 0, (0, 0, 0)),
        "Tail": (0, 0, 14 * side, (0, 0, 0)),
    }


CREATURE_CLIPS = {
    "Idle": (idle, 60),
    "Walk": (partial(creature_gait, stride=24), 32),
    "Run": (partial(creature_gait, stride=38, hop=0.06), 20),
}


def legs(b, paint, bones, radius, color, foot):
    for bone, (_, head, tail) in bones.items():
        if not bone.startswith(("Arm", "Leg")):
            continue
        x, y, _ = tail
        b.add(bone, limb(head, (x, y, radius), radius, radius * 0.8), paint(color))
        b.add(bone, blob((x, y - radius * 0.4, foot * 0.55), (foot, foot * 1.2, foot * 0.55), 16, 8, bottom=3.5),
              paint("dark"))


def eyes(b, paint, center, apart, size):
    x, y, z = center
    for side in (-1, 1):
        b.add("Head", blob((x + side * apart, y, z), (size, size * 0.6, size), 14, 10), paint("white"))
        b.add("Head", blob((x + side * apart, y - size * 0.55, z), (size * 0.5, size * 0.25, size * 0.55), 12, 8),
              paint("dark"))


SNOUT_BONES = quadruped_bones((0.20, -0.14, 0.30), (0.22, 0.20, 0.30), (0, -0.28, 0.46), (0, 0.42, 0.45))


def snout_mesh():
    """鼻の長い虫。紫の丸い甲羅に水玉、先が玉になった鼻。"""
    b, paint = MeshBuilder(), creature_paint
    b.add("Body", blob((0, 0.08, 0.50), (0.34, 0.40, 0.28), 32, 18, bottom=3.0), paint("plum"))
    for x, y, z in ((0, 0.02, 0.775), (0.19, 0.22, 0.700), (-0.19, 0.22, 0.700), (0.25, -0.05, 0.670),
                    (-0.25, -0.05, 0.670), (0, 0.34, 0.690)):
        b.add("Body", blob((x, y, z), (0.060, 0.060, 0.030), 14, 8), paint("sand"))
    b.add("Head", blob((0, -0.36, 0.48), (0.19, 0.17, 0.17), 24, 14), paint("moss"))
    eyes(b, paint, (0, -0.49, 0.56), 0.085, 0.055)
    # 下へ垂れてから前で巻き上がる
    trunk = [(0, -0.50, 0.44), (0, -0.66, 0.34), (0, -0.80, 0.29), (0, -0.91, 0.35), (0, -0.93, 0.47)]
    for i, (a, c) in enumerate(zip(trunk, trunk[1:])):
        b.add("Head", limb(a, c, 0.062 - i * 0.008, 0.054 - i * 0.008, segments=12, cap=3), paint("moss"))
    b.add("Head", blob(trunk[-1], (0.060,) * 3, 14, 10), paint("sand"))
    b.add("Tail", blob((0, 0.47, 0.46), (0.075, 0.095, 0.060), 14, 10, top=1.4, bottom=1.4), paint("moss"))
    legs(b, paint, SNOUT_BONES, 0.055, "moss", 0.075)
    return b


STRIPES_BONES = quadruped_bones((0.15, -0.20, 0.26), (0.15, 0.26, 0.26), (0, -0.34, 0.50), (0, 0.48, 0.34))


def striped_mesh():
    """しましまの虫。紺と橙の節が前後に連なり、葉の形の触角を持つ。"""
    b, paint = MeshBuilder(), creature_paint
    for i, (y, z, r) in enumerate(((-0.14, 0.40, 0.24), (0.07, 0.37, 0.22), (0.27, 0.34, 0.19), (0.44, 0.32, 0.15))):
        b.add("Body", blob((0, y, z), (r, r * 0.72, r), 24, 14), paint("orange" if i % 2 else "navy"))
    b.add("Head", blob((0, -0.40, 0.55), (0.23, 0.20, 0.22), 28, 16), paint("orange"))
    eyes(b, paint, (0, -0.575, 0.585), 0.090, 0.060)
    b.add("Head", blob((0, -0.585, 0.475), (0.045, 0.020, 0.028), 12, 8), paint("dark"))
    for side in (1, -1):
        root, tip = (side * 0.10, -0.40, 0.73), (side * 0.22, -0.46, 0.93)
        b.add("Head", limb(root, tip, 0.016, 0.014, segments=8, cap=2), paint("navy"))
        b.add("Head", blob(tip, (0.055, 0.028, 0.100), 14, 10, top=1.3, bottom=1.3,
                           rotation=Matrix.Rotation(math.radians(side * 40), 4, "Y")), paint("moss"))
    b.add("Tail", blob((0, 0.57, 0.33), (0.075, 0.095, 0.075), 14, 10, top=1.3), paint("orange"))
    legs(b, paint, STRIPES_BONES, 0.045, "navy", 0.065)
    return b


CHIMERA_BONES = quadruped_bones((0.52, -0.45, 1.00), (0.55, 0.62, 1.00), (0, -0.80, 1.55), (0, 1.15, 1.30))


def chimera_mesh():
    """大きな合成生物。白い毛の体に、ふくろうのような顔、葉のたてがみ、扇の尾。"""
    b, paint = MeshBuilder(), creature_paint
    b.add("Body", blob((0, 0.12, 1.22), (0.74, 0.98, 0.64), 40, 22), paint("fur"))
    # 毛の房。輪郭を丸くでこぼこにする
    for y, ring_r, z, count in ((-0.35, 0.60, 1.30, 7), (0.25, 0.68, 1.25, 8), (0.80, 0.52, 1.28, 7)):
        for i in range(count):
            a = math.pi * (i / (count - 1) * 1.3 - 0.15)
            b.add("Body", blob((ring_r * math.cos(a), y, z + ring_r * 0.82 * math.sin(a)), (0.22,) * 3, 14, 10),
                  paint("fur"))
    b.add("Head", blob((0, -1.05, 1.78), (0.52, 0.42, 0.48), 36, 20), paint("fur"))
    for side in (1, -1):
        b.add("Head", blob((side * 0.21, -1.41, 1.84), (0.20, 0.07, 0.21), 24, 14), paint("shade"))
    eyes(b, paint, (0, -1.47, 1.86), 0.21, 0.125)
    b.add("Head", blob((0, -1.50, 1.64), (0.085, 0.085, 0.120), 16, 10, bottom=1.1), paint("orange"))
    for i, x in enumerate((-0.30, -0.15, 0, 0.15, 0.30)):
        tip = (x * 1.5, -0.88, 2.42 - abs(x) * 0.7)
        b.add("Head", blob(tip, (0.085, 0.045, 0.210), 14, 10, top=1.3, bottom=1.3,
                           rotation=Matrix.Rotation(math.radians(x * 110), 4, "Y")),
              paint("moss" if i % 2 == 0 else "teal"))
    for i, angle in enumerate((-48, -24, 0, 24, 48)):
        a = math.radians(angle)
        b.add("Tail", blob((0.55 * math.sin(a), 1.36, 1.38 + 0.55 * math.cos(a)), (0.15, 0.09, 0.44), 16, 12,
                           rotation=Matrix.Rotation(a, 4, "Y") @ Matrix.Rotation(math.radians(-28), 4, "X")),
              paint("teal" if i % 2 else "moss"))
    legs(b, paint, CHIMERA_BONES, 0.17, "shade", 0.23)
    return b


def fork_mesh():
    """さすまた。木の柄の先に、両端を丸めたU字の受け。"""
    b, paint = MeshBuilder(), creature_paint
    b.add("Root", limb((0, 0, 0.02), (0, 0, 0.86), 0.022, 0.022, segments=12, cap=3), paint("wood"))
    b.add("Root", limb((0, 0, 0.02), (0, 0, 0.18), 0.030, 0.030, segments=12, cap=3), paint("teal"))
    arc = [(0.17 * math.cos(a), 0, 1.04 + 0.17 * math.sin(a))
           for a in (math.pi * (1 + i / 8) for i in range(9))]
    tips = [(-0.19, 0, 1.22), *arc, (0.19, 0, 1.22)]
    for a, c in zip(tips, tips[1:]):
        b.add("Root", limb(a, c, 0.030, 0.030, segments=12, cap=3), paint("teal"))
    for tip in (tips[0], tips[-1]):
        b.add("Root", blob(tip, (0.048,) * 3, 14, 10), paint("sand"))
    return b


def creature(shape, bones, clips=CREATURE_CLIPS):
    return partial(stripes, CREATURE_COLORS), shape, bones, clips


CHARACTERS = {
    "chiikawa": round_body(WHITE, paint_chiikawa, chiikawa_features),
    "hachiware": round_body(WHITE, paint_hachiware, hachiware_features),
    "usagi": round_body(CREAM, paint_usagi, usagi_features, head_front_only_uv),
    "momonga": round_body(WHITE, paint_momonga, momonga_features),
    "villager_ears": round_body(GRAY, paint_villager, chiikawa_features),
    "villager_horn": round_body(GRAY, paint_villager, villager_horn_features),
    "villager_plain": round_body(GRAY, paint_villager, lambda b: None),
    "villager_pajama": round_body(PAJAMA, paint_pajama, pajama_features),
    "villager_armor": (partial(stripes, ARMOR_COLORS), armor_mesh, ARMOR_BONES, ARMOR_CLIPS),
    "villager_gourmet": egg_resident((128, 158, 96), gourmet_gear),
    "villager_cook": egg_resident((146, 186, 214), cook_gear),
    "villager_explorer": egg_resident((176, 108, 88), explorer_gear),
    "villager_bookseller": egg_resident((152, 136, 182), bookseller_gear),
    "creature_snout": creature(snout_mesh, SNOUT_BONES),
    "creature_stripes": creature(striped_mesh, STRIPES_BONES),
    "creature_chimera": creature(chimera_mesh, CHIMERA_BONES),
    "item_fork": creature(fork_mesh, {"Root": (None, (0, 0, 0), (0, 0, 0.1))}, {}),
}


def main():
    parser = argparse.ArgumentParser(description="キャラクターの3Dモデルを生成する")
    parser.add_argument("names", nargs="*", help=f"既定は全部: {', '.join(CHARACTERS)}")
    parser.add_argument("--preview", metavar="DIR", help="確認用の画像を書き出す")
    args = parser.parse_args()
    unknown = set(args.names) - set(CHARACTERS)
    if unknown:
        parser.error(f"未対応のキャラクター: {', '.join(sorted(unknown))}")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for name in args.names or CHARACTERS:
        build_character(name, *CHARACTERS[name])
        if args.preview:
            render_preview(name, args.preview)


if __name__ == "__main__":
    main()
