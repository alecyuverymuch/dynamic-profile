"""Builds the broken pane of glass and exports it for the site.

Run with Blender 5.3 (see `npm run fracture`):

    Blender --background --python tools/fracture/fracture.py [-- --low] [-- --preview]

Default (high) mode writes public/models/shards.glb and tools/fracture/shards.blend.
--low writes public/models/shards-low.glb only. --preview also renders a top view
and a close side view into tools/fracture/preview.png (preview-low.png with --low).

The pattern is fixed: every random number comes from two seeded generators, so
the same script always gives the same glass.

Coordinates. All geometry is worked out in "pane space": the pane lies in XY, the
impact is at the origin and +Z points at the viewer. Blender is Z-up and the glTF
exporter turns that into Y-up, so pane (x, y, z) is stored in Blender as
(x, -z, y); after export the glTF file is back in pane space.
"""

import math
import os
import sys
import tempfile

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
LOW = "--low" in ARGS
PREVIEW = "--preview" in ARGS

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
GLB_PATH = os.path.join(ROOT, "public", "models", "shards-low.glb" if LOW else "shards.glb")
BLEND_PATH = os.path.join(HERE, "shards.blend")
PREVIEW_PATH = os.path.join(HERE, "preview-low.png" if LOW else "preview.png")

# ---- pattern numbers from the approved prototype (P5) ---------------------
SEED = 29
N_CRACKS = 34
RMAX = 120.0
CORE_R = 0.6  # everything inside this radius is powder; the splinter core starts here
RING_BREAKS = [(5, 2.5, 0.85), (11, 4, 0.75), (23, 8, 0.6), (44, 14, 0.5), (72, 16, 0.35)]
LOW_RING_ROWS = 3
MIN_SIZE = 0.35
LOW_MIN_SIZE = 2.5
FALLOUT = 0.16  # share of pieces larger than size 3 that have fallen out

# ---- realism additions (tuned against the visual checklist) ----------------
WANDER_GAIN = 1.5            # P5 wander amplitude is multiplied by this
WANDER_2 = (0.35, 0.9)       # second octave: sideways amplitude in units ...
WANDER_2_FREQ = (0.22, 0.45)  # ... and radians per unit of radius
WANDER_3 = (0.06, 0.16)      # third, finer octave
WANDER_3_FREQ = (0.9, 1.6)
SPLINTER_RADIUS = 30.0       # secondary breaks fade out towards this distance from the impact
SPLINTER_DEPTH = 3
BREAK_BOW = 0.06             # cross-breaks bow by up to this share of their length
SIDE_RINGS_NEAR = 2          # extra loops down each fracture face, close to the impact ...
SIDE_RINGS_FAR = 1           # ... and beyond NEAR_RADIUS, where nobody gets that close
NEAR_RADIUS = 22.0
BEVEL_SEGMENTS = 1 if LOW else 3
BEVEL_SEGMENTS_FAR = 1 if LOW else 2  # beyond FAR_RADIUS a bevel is a few pixels wide
FAR_RADIUS = 45.0
RIPPLE = 0.0 if LOW else 0.11  # in-and-out noise on the fracture faces, in units
BACK_SLOPE = (0.3, 0.7)      # how far the back face leans, as a share of the depth
STEP_SCALE = 2.2 if LOW else 1.0
# The prototype let every shard tilt by the same angles whatever its size, which swings
# the ends of the long wedges through each other and through the backing plane. Past
# these limits the angle is scaled down so the far end of a shard moves no further.
MAX_SWING = 1.8              # units a shard's far end may rise or sink through tilt
MAX_TWIST = 0.45             # units it may slide sideways through in-plane rotation
MIN_FACET = math.radians(0.8)  # neighbouring shards must face at least this far apart


# ---- seeded randomness -----------------------------------------------------
class Lcg:
    """The prototype's generator: seed = seed * 16807 mod (2^31 - 1)."""

    def __init__(self, seed):
        self.seed = seed

    def __call__(self):
        self.seed = (self.seed * 16807) % 2147483647
        return (self.seed - 1) / 2147483646

    def between(self, lo, hi):
        return lo + (hi - lo) * self()

    def sign(self):
        return 1.0 if self() < 0.5 else -1.0


rnd = Lcg(SEED)   # draws in the prototype's order, so the main pattern matches it
rnd2 = Lcg(7919)  # everything the prototype did not have


def _hash(ix, iy, iz, seed):
    h = (ix.astype(np.uint32) * np.uint32(374761393) + iy.astype(np.uint32) * np.uint32(668265263)
         + iz.astype(np.uint32) * np.uint32(2147483647) + np.uint32(seed * 144665 + 1013904223))
    h = (h ^ (h >> np.uint32(13))) * np.uint32(1274126177)
    h = h ^ (h >> np.uint32(16))
    return h.astype(np.float64) / 4294967295.0 * 2.0 - 1.0


def value_noise(p, seed):
    """Smooth noise in [-1, 1] for an (n, 3) array of points. Same input, same output."""
    with np.errstate(over="ignore"):
        base = np.floor(p)
        f = p - base
        f = f * f * (3.0 - 2.0 * f)
        i = base.astype(np.int64)
        out = np.zeros(len(p))
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = ((f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1])
                         * (f[:, 2] if dz else 1 - f[:, 2]))
                    out += w * _hash(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
    return out


# ---- the crack pattern (2D, pane space) ------------------------------------
def polar(theta, r):
    return (math.cos(theta) * r, math.sin(theta) * r)


def make_cracks():
    acc, raw = 0.0, []
    for _ in range(N_CRACKS):
        raw.append(acc)
        acc += 0.25 + rnd() ** 1.6 * 1.9
    cracks = []
    for v in raw:
        a = v / acc * 2 * math.pi
        w = (rnd() - 0.5) * 0.07
        f = 0.04 + rnd() * 0.07
        ph = rnd() * 6
        cracks.append({
            "a": a, "w": w * WANDER_GAIN, "f": f, "ph": ph,
            "a2": rnd2.sign() * rnd2.between(*WANDER_2), "f2": rnd2.between(*WANDER_2_FREQ), "ph2": rnd2() * 6,
            "a3": rnd2.sign() * rnd2.between(*WANDER_3), "f3": rnd2.between(*WANDER_3_FREQ), "ph3": rnd2() * 6,
        })
    # A crack may not wander into its neighbours: cap each one's swing by its tighter gap.
    for i, c in enumerate(cracks):
        prev_gap = (c["a"] - cracks[i - 1]["a"]) % (2 * math.pi)
        next_gap = (cracks[(i + 1) % N_CRACKS]["a"] - c["a"]) % (2 * math.pi)
        swing = abs(c["w"]) + (abs(c["a2"]) + abs(c["a3"])) / 12
        c["k"] = min(1.0, 0.4 * min(prev_gap, next_gap) / swing)
    return cracks


def crack_angle(c, turn=0.0):
    """Angle of a radial crack at radius r. It wanders more the further it runs."""

    def angle(r):
        ease = min(1.0, r / 12)
        slow = c["w"] * math.sin(r * c["f"] + c["ph"])
        fine = (c["a2"] * math.sin(r * c["f2"] + c["ph2"]) + c["a3"] * math.sin(r * c["f3"] + c["ph3"])) / max(r, 12)
        return c["a"] + turn + c["k"] * ease * (slow + fine)

    return angle


def step_at(r):
    """Spacing of outline points: fine at the impact, coarse out where the camera never looks."""
    return (6.0 if r > 75 else min(3.0, max(0.4, 0.3 + 0.04 * r))) * STEP_SCALE


def radii(r0, r1):
    """Sample radii from r0 to r1, close together near the impact and wider further out."""
    out, r = [r0], r0
    while True:
        r += step_at(r)
        if r >= r1 - 0.4 * step_at(r):
            break
        out.append(r)
    out.append(r1)
    return out


def lerp2(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


class Break:
    """A cross-break: a nearly straight snap from a point on one crack to a point on
    another. `u` is the position across the sector (0 at its left crack, 1 at its right)."""

    def __init__(self, u_a, p_a, u_b, p_b, bow=0.0, wobble=0.0, phase=0.0):
        self.u_a, self.p_a, self.u_b, self.p_b = u_a, p_a, u_b, p_b
        self.bow, self.wobble, self.phase = bow, wobble, phase
        length = math.dist(p_a, p_b)
        self.perp = ((p_a[1] - p_b[1]) / length, (p_b[0] - p_a[0]) / length)

    def offset(self, u):
        """How far the break sits off its straight chord at u."""
        s = (u - self.u_a) / (self.u_b - self.u_a)
        return math.sin(math.pi * s) * (self.bow + self.wobble * math.sin(9 * s + self.phase))

    def radius(self, u):
        x, y = lerp2(self.p_a, self.p_b, (u - self.u_a) / (self.u_b - self.u_a))
        off = self.offset(u)
        return math.hypot(x + self.perp[0] * off, y + self.perp[1] * off)


class Piece:
    """One shard outline: between two cracks (angle functions) and two cross-breaks."""

    def __init__(self, sector, left, right, u0, u1, inner, outer):
        self.sector, self.left, self.right = sector, left, right
        self.u0, self.u1, self.inner, self.outer = u0, u1, inner, outer

    def corner(self, brk, u, crack):
        r = brk.radius(u)
        return polar(crack(r), r)

    def spans(self):
        r_in = (self.inner.radius(self.u0) + self.inner.radius(self.u1)) / 2
        r_out = (self.outer.radius(self.u0) + self.outer.radius(self.u1)) / 2
        r_mid = (r_in + r_out) / 2
        return r_in, r_out, r_mid * (self.right(r_mid) - self.left(r_mid))

    def _across(self, brk):
        a, b = self.corner(brk, self.u0, self.left), self.corner(brk, self.u1, self.right)
        length = math.dist(a, b)
        perp = ((a[1] - b[1]) / length, (b[0] - a[0]) / length)
        off_a, off_b = brk.offset(self.u0), brk.offset(self.u1)
        n = max(1, math.ceil(length / step_at(math.hypot(*a))))
        pts = []
        for j in range(n + 1):
            s = j / n
            x, y = lerp2(a, b, s)
            off = brk.offset(self.u0 + (self.u1 - self.u0) * s) - (off_a + (off_b - off_a) * s)
            pts.append((x + perp[0] * off, y + perp[1] * off))
        return pts

    def outline(self):
        left = [polar(self.left(r), r) for r in radii(self.inner.radius(self.u0), self.outer.radius(self.u0))]
        right = [polar(self.right(r), r) for r in radii(self.inner.radius(self.u1), self.outer.radius(self.u1))]
        outer, inner = self._across(self.outer), self._across(self.inner)
        return left + outer[1:] + right[::-1][1:] + inner[::-1][1:-1]


def prototype_size(c_left, c_right, turn, l0, l1, r0, r1):
    """The size the prototype measured for this wedge (its own sampling and wander).
    Using it for the fall-out test keeps the same pieces missing as in the prototype."""

    def edge(c, turn, r_a, r_b):
        n = max(2, math.ceil((r_b - r_a) / 4))
        out = []
        for s in range(n + 1):
            r = r_a + (r_b - r_a) * s / n
            out.append(polar(c["a"] + turn + c["w"] / WANDER_GAIN * math.sin(r * c["f"] + c["ph"]) * min(1, r / 12), r))
        return out

    pts = edge(c_left, 0.0, l0, l1) + edge(c_right, turn, r0, r1)
    cx, cy = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    return max(math.dist(p, (cx, cy)) for p in pts)


def draw_shard(gen):
    """The nine random numbers each shard uses, in the prototype's order:
    depth, bevel height, bevel width, x and y nudge, lift, and three rotations."""
    return [gen() for _ in range(9)]


def make_pieces(cracks):
    """Returns (piece, draws) for every shard that is still in the pane."""
    out = []
    for i in range(N_CRACKS):
        c_left, c_right = cracks[i], cracks[(i + 1) % N_CRACKS]
        turn = 2 * math.pi if i == N_CRACKS - 1 else 0.0
        left, right = crack_angle(c_left), crack_angle(c_right, turn)
        # each sector snaps at its own radii, on a slant, so rings are broken and uneven
        ends, kept = [(CORE_R, CORE_R)], [True]
        for row, (r, jitter, chance) in enumerate(RING_BREAKS):
            if rnd() < chance:
                base = r + (rnd() - 0.5) * 2 * jitter
                slant = (rnd() - 0.5) * base * 0.35
                last = ends[-1]
                ends.append((max(last[0] + 1.2, base - slant), max(last[1] + 1.2, base + slant)))
                kept.append(not LOW or row < LOW_RING_ROWS)
        ends.append((RMAX, RMAX))
        kept.append(True)

        # Fall-out and each shard's own numbers come from the prototype's stream, wedge by
        # wedge. Low mode skips the outer breaks; a merged wedge takes the fate of its
        # innermost part, so both modes have the same pieces missing.
        fates = []
        for k in range(len(ends) - 1):
            size = prototype_size(c_left, c_right, turn, ends[k][0], ends[k + 1][0], ends[k][1], ends[k + 1][1])
            fallen = size > 3 and rnd() < FALLOUT  # some pieces have fallen out
            fates.append(None if fallen else draw_shard(rnd))

        breaks = {}
        for k, (l, r) in enumerate(ends):
            if not kept[k]:
                continue
            p_a, p_b = polar(left(l), l), polar(right(r), r)
            length = math.dist(p_a, p_b)
            inside = 0 < k < len(ends) - 1
            bow = rnd2.between(-BREAK_BOW, BREAK_BOW) * length if inside else 0.0
            wobble = rnd2.between(0.01, 0.025) * length if inside else 0.0
            breaks[k] = Break(0.0, p_a, 1.0, p_b, bow, wobble, rnd2() * 6)
        rows = sorted(breaks)
        for k, k_next in zip(rows, rows[1:]):
            draws = fates[k]
            if draws is None:
                continue
            kids = splinter(Piece((left, right), left, right, 0.0, 1.0, breaks[k], breaks[k_next]), 0)
            if len(kids) == 1:
                out.append((kids[0], draws))
            else:
                out.extend((kid, draw_shard(rnd2)) for kid in kids)
    return out


def splinter(piece, depth):
    """Secondary breaks near the impact: pieces there snap again, across or along."""
    if LOW or depth >= SPLINTER_DEPTH:
        return [piece]
    r_in, r_out, width = piece.spans()
    length = r_out - r_in
    if rnd2() >= max(0.0, 1.0 - (r_in + r_out) / 2 / SPLINTER_RADIUS):
        return [piece]
    p = piece
    if width > 0.8 and width > 0.5 * length:
        # along: a new short crack between the two sides, with a little wander of its own
        um = p.u0 + (p.u1 - p.u0) * rnd2.between(0.36, 0.64)
        swing = rnd2.between(-0.06, 0.06) * (p.u1 - p.u0)
        freq, phase = rnd2.between(0.3, 0.9), rnd2() * 6
        sl, sr = p.sector

        def mid(r, um=um, swing=swing, freq=freq, phase=phase):
            u = um + swing * math.sin(r * freq + phase)
            return (1 - u) * sl(r) + u * sr(r)

        kids = [Piece(p.sector, p.left, mid, p.u0, um, p.inner, p.outer),
                Piece(p.sector, mid, p.right, um, p.u1, p.inner, p.outer)]
    elif length > 1.3:
        # across: a new slanted cross-break part of the way out
        t, lean = rnd2.between(0.34, 0.66), rnd2.between(-0.14, 0.14)

        def at(u, t):
            return p.inner.radius(u) + (p.outer.radius(u) - p.inner.radius(u)) * t

        r_a, r_b = at(p.u0, t + lean), at(p.u1, t - lean)
        p_a, p_b = polar(p.left(r_a), r_a), polar(p.right(r_b), r_b)
        cut = Break(p.u0, p_a, p.u1, p_b, rnd2.between(-BREAK_BOW, BREAK_BOW) * math.dist(p_a, p_b))
        kids = [Piece(p.sector, p.left, p.right, p.u0, p.u1, p.inner, cut),
                Piece(p.sector, p.left, p.right, p.u0, p.u1, cut, p.outer)]
    else:
        return [piece]
    return [s for kid in kids for s in splinter(kid, depth + 1)]


# ---- one shard: outline -> solid -------------------------------------------
def area_centroid(pts):
    area = cx = cy = 0.0
    for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]):
        cross = x0 * y1 - x1 * y0
        area += cross
        cx += (x0 + x1) * cross
        cy += (y0 + y1) * cross
    return area / 2, (cx / (3 * area), cy / (3 * area))


def inward(outline):
    """Per-vertex inward direction and the room there is to move that way.

    `room` is how far a ray from the vertex travels before it meets the far side
    of the outline, which is what keeps bevels from folding over on thin slivers.
    """
    nxt = np.roll(outline, -1, axis=0)
    edge = nxt - outline
    edge_n = np.stack([-edge[:, 1], edge[:, 0]], axis=1) / np.linalg.norm(edge, axis=1)[:, None]
    normal = edge_n + np.roll(edge_n, 1, axis=0)
    normal /= np.maximum(np.linalg.norm(normal, axis=1), 1e-9)[:, None]
    miter = 1.0 / np.maximum(np.einsum("ij,ij->i", normal, edge_n), 0.6)

    n = len(outline)
    to_a = outline[None, :, :] - outline[:, None, :]            # [vertex, edge]
    denom = normal[:, None, 0] * edge[None, :, 1] - normal[:, None, 1] * edge[None, :, 0]
    with np.errstate(divide="ignore", invalid="ignore"):
        t = (to_a[:, :, 0] * edge[None, :, 1] - to_a[:, :, 1] * edge[None, :, 0]) / denom
        s = (to_a[:, :, 0] * normal[:, None, 1] - to_a[:, :, 1] * normal[:, None, 0]) / denom
    idx = np.arange(n)
    own = (idx[None, :] == idx[:, None]) | (idx[None, :] == (idx[:, None] - 1) % n)
    hit = (np.abs(denom) > 1e-12) & (t > 1e-6) & (s >= 0) & (s <= 1) & ~own
    room = np.where(hit, t, np.inf).min(axis=1)
    room = np.where(np.isfinite(room), room, 0.0)

    # Do not let the room jump between neighbours faster than half the distance between them.
    seg = np.linalg.norm(edge, axis=1)
    for _ in range(2):
        for i in range(n):
            room[i] = min(room[i], room[i - 1] + 0.5 * seg[i - 1])
        for i in range(n - 1, -1, -1):
            j = (i + 1) % n
            room[i] = min(room[i], room[j] + 0.5 * seg[i])
    return normal, miter, room


PANE_TO_BLENDER = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))


def noise_along(points, freq, layer, seed):
    """Noise in [-1, 1] at pane-space points; `layer` picks an unrelated slice of it."""
    return value_noise(np.column_stack([points * freq, np.full(len(points), layer)]), seed)


placed = []  # (centroid, facing direction) of every shard built so far


def build_shard(index, pts, draws, materials):
    """Turns one outline into a mesh object, or returns None if the piece is too small."""
    area, c = area_centroid(pts)
    if area < 0:
        pts = pts[::-1]
    size = max(math.dist(p, c) for p in pts)
    if size < (LOW_MIN_SIZE if LOW else MIN_SIZE):
        return None

    gap = min(0.5, size * 0.05)
    outline = (np.array(pts) - c) * (1 - gap / size)
    depth = 0.5 + draws[0] * 0.5
    bevel_z = min(0.22, size * 0.05) * (0.4 + draws[1])
    bevel_xy = min(0.2, size * 0.04) * (0.4 + draws[2])
    position = (c[0] + (draws[3] - 0.5) * size * 0.03, c[1] + (draws[4] - 0.5) * size * 0.03, draws[5] * 2.2)
    # each shard tilts on its own, so each reflects a different slice of the room
    tilt = min(0.10 + min(size, 20) * 0.002, MAX_SWING / size)
    twist = min(0.06, MAX_TWIST / size)
    rot = ((draws[6] - 0.5) * tilt * 2, (draws[7] - 0.5) * tilt * 2, (draws[8] - 0.5) * twist * 2)
    # No two neighbours may end up in the same plane: if this shard would face the same
    # way as one beside it, it gets a new tilt.
    beside = sorted(placed, key=lambda other: math.dist(other[0], c))[:8]
    for _ in range(20):
        facing = (math.sin(rot[1]), -math.sin(rot[0]) * math.cos(rot[1]), math.cos(rot[0]) * math.cos(rot[1]))
        if all(math.dist(facing, other[1]) >= MIN_FACET for other in beside):
            break
        rot = ((rnd2() - 0.5) * tilt * 2, (rnd2() - 0.5) * tilt * 2, rot[2])
    placed.append((c, facing))

    normal, miter, room = inward(outline)
    n = len(outline)
    where = outline + c  # pane-space position of each outline point, for noise lookups
    top = depth / 2 + bevel_z
    # the back face leans, so the glass is thicker on one side of the shard than the other
    lean_dir = rnd2() * 2 * math.pi
    slope = np.array([math.cos(lean_dir), math.sin(lean_dir)]) * rnd2.between(*BACK_SLOPE) * depth / size

    if RIPPLE:
        # A broken edge is not a machined chamfer: its width and height change along the crack.
        chip_xy = 0.35 + 1.3 * (0.5 + 0.5 * noise_along(where, 0.9, 0.5, 31)) ** 1.5
        # (kept within 0.6 to 1.3 so a bevel never reaches past the loop below it)
        chip_z = 0.6 + 0.7 * (0.5 + 0.5 * noise_along(where, 0.7, 1.5, 37))
        amp = np.minimum(RIPPLE, 0.12 * room)
    else:
        chip_xy = chip_z = np.ones(n)
        amp = np.zeros(n)
    inset = np.minimum(bevel_xy * chip_xy, 0.3 * room) * miter
    bz_front, bz_back = bevel_z * chip_z, bevel_z * chip_z[::-1]  # reversed: the back rim varies differently

    def ripple(layer):
        """How far the fracture face bulges in (+) or out (-) at each outline point."""
        return amp * (noise_along(where, 1.1, layer, 11) + 0.6 * noise_along(where, 2.7, layer, 23))

    # Rings from the front rim, round the bevel, down the fracture face, to the back rim:
    # (inward offset, depth below the front face, share of the back face's lean)
    rings = []
    far = math.hypot(*c)
    segments = BEVEL_SEGMENTS if far < FAR_RADIUS else BEVEL_SEGMENTS_FAR
    for j in range(segments + 1):
        a = j / segments * math.pi / 2
        rings.append((inset * (1 - math.sin(a)) + ripple(0.0) * 0.25 * j / segments,
                      bz_front * (1 - math.cos(a)), 0.0))
    side_rings = 0 if LOW else (SIDE_RINGS_NEAR if far < NEAR_RADIUS else SIDE_RINGS_FAR)
    for j in range(1, side_rings + 1):
        share = j / (side_rings + 1)
        wave = 0.12 * depth * noise_along(where, 0.8, 7.0 + j, 41) if RIPPLE else 0.0
        rings.append((ripple(3.0 * j), bevel_z + depth * share + wave, share))
    for j in range(segments + 1):
        a = (1 - j / segments) * math.pi / 2
        rings.append((inset * (1 - math.sin(a)) + ripple(19.0) * 0.8,
                      2 * bevel_z + depth - bz_back * (1 - math.cos(a)), 1.0))

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    verts = []
    for offset, drop, lean in rings:
        xy = outline + normal * np.broadcast_to(offset, (n,))[:, None]
        z = top - np.broadcast_to(drop, (n,)) + lean * (xy @ slope)
        verts.append([bm.verts.new(PANE_TO_BLENDER @ Vector((x, y, h))) for (x, y), h in zip(xy.tolist(), z.tolist())])
    # Materials: the two flat faces are glass_face, everything between them is glass_edge.
    front = bm.faces.new(verts[0])
    back = bm.faces.new(verts[-1][::-1])
    front.material_index = back.material_index = 0
    for a, b in zip(verts, verts[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i])).material_index = 1
    for face in bm.faces:
        face.smooth = True
        for loop in face.loops:
            # planar UVs in pane units, so one grime map runs unbroken across every shard
            x, _, y = loop.vert.co
            loop[uv_layer].uv = (x + c[0], y + c[1])
    mesh = bpy.data.meshes.new(f"shard_{index:03d}")
    bm.to_mesh(mesh)
    bm.free()

    # Flat faces must shade flat: pin the rim normals to the face normal, keep the rest smooth.
    normals = [tuple(v.vector) for v in mesh.vertex_normals]
    front_n, back_n = tuple(mesh.polygons[0].normal), tuple(mesh.polygons[1].normal)
    last = (len(rings) - 1) * n
    for i in range(n):
        normals[i] = front_n
        normals[last + i] = back_n
    mesh.normals_split_custom_set_from_vertices(normals)

    for mat in materials:
        mesh.materials.append(mat)
    obj = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    # three.js Euler order XYZ, as in the prototype: R = Rx * Ry * Rz
    spin = Matrix.Rotation(rot[0], 3, "X") @ Matrix.Rotation(rot[1], 3, "Y") @ Matrix.Rotation(rot[2], 3, "Z")
    world = (PANE_TO_BLENDER @ spin @ PANE_TO_BLENDER.transposed()).to_4x4()
    world.translation = PANE_TO_BLENDER @ Vector(position)
    obj.matrix_world = world
    return obj


# ---- scene, export, preview ------------------------------------------------
def make_material(name, color, roughness):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = color
    mat.roughness = roughness
    mat.metallic = 0.0
    return mat


def export_glb():
    os.makedirs(os.path.dirname(GLB_PATH), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=GLB_PATH,
        export_format="GLB",
        export_draco_mesh_compression_enable=False,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_vertex_color="NONE",
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_extras=False,
    )


def add_camera(name, eye, target, up, ortho_scale=None, lens=50.0):
    """Camera placed and aimed in pane space."""
    cam = bpy.data.cameras.new(name)
    if ortho_scale:
        cam.type = "ORTHO"
        cam.ortho_scale = ortho_scale
    cam.lens = lens
    cam.clip_start, cam.clip_end = 0.1, 1000
    obj = bpy.data.objects.new(name, cam)
    bpy.context.scene.collection.objects.link(obj)
    eye, target, up = (PANE_TO_BLENDER @ Vector(v) for v in (eye, target, up))
    forward = (target - eye).normalized()
    right = forward.cross(up).normalized()
    true_up = right.cross(forward)
    world = Matrix((right, true_up, -forward)).transposed().to_4x4()
    world.translation = eye
    obj.matrix_world = world
    return obj


def render_preview():
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.world = bpy.data.worlds.new("preview")
    scene.world.color = (0.004, 0.005, 0.005)
    scene.display.render_aa = "16"
    shading = scene.display.shading
    shading.light = "STUDIO"
    shading.color_type = "MATERIAL"
    shading.show_specular_highlight = True
    shading.show_cavity = True
    shading.cavity_type = "BOTH"
    shading.show_shadows = True
    shading.shadow_intensity = 0.6
    scene.display.light_direction = (0.35, -0.5, 0.8)
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Standard"

    views = [
        # top view: about what the site's camera sees, straight on
        (add_camera("preview_top", (0, 0, 300), (0, 0, 0), (0, 1, 0), ortho_scale=176), 1600, 1000),
        # close side view near the impact, to judge fracture faces and thickness
        (add_camera("preview_side", (17, -27, 13), (3, -3, 0.3), (0, 0, 1), lens=55), 1600, 800),
    ]
    tiles = []
    with tempfile.TemporaryDirectory() as tmp:
        for i, (cam, w, h) in enumerate(views):
            scene.camera = cam
            scene.render.resolution_x, scene.render.resolution_y = w, h
            scene.render.resolution_percentage = 100
            scene.render.filepath = os.path.join(tmp, f"view{i}.png")
            bpy.ops.render.render(write_still=True)
            img = bpy.data.images.load(scene.render.filepath)
            tiles.append(np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4))
            bpy.data.images.remove(img)
    for cam, _, _ in views:
        bpy.data.objects.remove(cam)
    # image rows run bottom to top, so the last tile goes first to end up underneath
    sheet = np.concatenate(tiles[::-1], axis=0)
    out = bpy.data.images.new("preview", width=sheet.shape[1], height=sheet.shape[0], alpha=True)
    out.pixels.foreach_set(sheet.ravel())
    out.filepath_raw = PREVIEW_PATH
    out.file_format = "PNG"
    out.save()
    bpy.data.images.remove(out)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    materials = [
        make_material("glass_face", (0.16, 0.22, 0.22, 1.0), 0.25),
        make_material("glass_edge", (0.75, 0.95, 0.88, 1.0), 0.3),
    ]
    pieces = make_pieces(make_cracks())
    shards = []
    for piece, draws in pieces:
        obj = build_shard(len(shards), piece.outline(), draws, materials)
        if obj:
            shards.append(obj)

    bpy.context.view_layer.update()
    z = [(o.matrix_world @ v.co).y * -1 for o in shards for v in o.data.vertices]
    vert_count = sum(len(o.data.vertices) for o in shards)
    print(f"fracture: {'low' if LOW else 'high'} mode, {len(shards)} shards from {len(pieces)} pieces, "
          f"{vert_count} vertices, z from {min(z):.2f} to {max(z):.2f}")

    if not LOW:
        bpy.context.preferences.filepaths.save_version = 0  # no shards.blend1 backup
        bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH, compress=True)
    export_glb()
    print(f"fracture: wrote {GLB_PATH} ({os.path.getsize(GLB_PATH)} bytes)")
    if PREVIEW:
        render_preview()
        print(f"fracture: wrote {PREVIEW_PATH}")


main()
