#!/usr/bin/env python3
"""ZLS neon sci-fi app icon: terminal prompt >_ inside an HUD tile with SSH connection nodes."""
import math
from PIL import Image, ImageDraw, ImageFilter

S = 1024
SS = S * 3
NEON_CYAN = (0, 240, 255)
NEON_PURPLE = (168, 85, 247)
NEON_GREEN = (57, 255, 136)

def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

# ---------- base rounded tile ----------
margin = int(SS * 0.09)
radius = int(SS * 0.225)
box = [margin, margin, SS - margin, SS - margin]

grad = Image.new("RGBA", (SS, SS), (0, 0, 0, 0))
gd = ImageDraw.Draw(grad)
top, bot = (11, 22, 46), (3, 8, 20)
for y in range(margin, SS - margin):
    t = (y - margin) / (SS - 2 * margin)
    gd.line([(margin, y), (SS - margin, y)], fill=lerp(top, bot, t) + (255,))

mask = Image.new("L", (SS, SS), 0)
ImageDraw.Draw(mask).rounded_rectangle(box, radius=radius, fill=255)
tile = Image.new("RGBA", (SS, SS), (0, 0, 0, 0))
tile.paste(grad, (0, 0), mask)

# ---------- ambient glow blobs ----------
def blob(cx, cy, r, color, alpha):
    b = Image.new("RGBA", (SS, SS), (0, 0, 0, 0))
    ImageDraw.Draw(b).ellipse([cx - r, cy - r, cx + r, cy + r], fill=color + (alpha,))
    return b.filter(ImageFilter.GaussianBlur(int(r * 0.6)))

glow = Image.new("RGBA", (SS, SS), (0, 0, 0, 0))
glow = Image.alpha_composite(glow, blob(int(SS*0.30), int(SS*0.28), int(SS*0.24), NEON_CYAN, 130))
glow = Image.alpha_composite(glow, blob(int(SS*0.72), int(SS*0.74), int(SS*0.24), NEON_PURPLE, 120))
glow = Image.composite(glow, Image.new("RGBA", (SS, SS), (0,0,0,0)), mask)
tile = Image.alpha_composite(tile, glow)

# ---------- faint HUD grid inside tile ----------
gridimg = Image.new("RGBA", (SS, SS), (0, 0, 0, 0))
ggd = ImageDraw.Draw(gridimg)
step = int(SS * 0.055)
for x in range(margin, SS - margin, step):
    ggd.line([(x, margin), (x, SS - margin)], fill=NEON_CYAN + (16,), width=2)
for y in range(margin, SS - margin, step):
    ggd.line([(margin, y), (SS - margin, y)], fill=NEON_CYAN + (16,), width=2)
gridimg = Image.composite(gridimg, Image.new("RGBA",(SS,SS),(0,0,0,0)), mask)
tile = Image.alpha_composite(tile, gridimg)

# ---------- neon gradient border ----------
ring = Image.new("RGBA", (SS, SS), (0, 0, 0, 0))
bw = int(SS * 0.017)
ImageDraw.Draw(ring).rounded_rectangle(box, radius=radius, outline=(255,255,255,255), width=bw)
cg = Image.new("RGBA", (SS, SS), (0, 0, 0, 0))
cgd = ImageDraw.Draw(cg)
# full diagonal cyan->purple: iterate anti-diagonals (x+y const) as lines
for s in range(0, 2 * SS, 4):
    t = s / (2 * SS)
    c = lerp(NEON_CYAN, NEON_PURPLE, t) + (255,)
    cgd.line([(max(0, s - SS), min(s, SS)), (min(s, SS), max(0, s - SS))], fill=c, width=5)
border = Image.composite(cg, Image.new("RGBA",(SS,SS),(0,0,0,0)), ring.split()[3])

# ---------- SSH multiplex nodes: HUD corner frame (does NOT cross center) ----------
nodes = [
    (int(SS*0.27), int(SS*0.27)),
    (int(SS*0.73), int(SS*0.27)),
    (int(SS*0.27), int(SS*0.73)),
    (int(SS*0.73), int(SS*0.73)),
]
seg = int(SS * 0.075)   # short bracket arms
link = Image.new("RGBA", (SS, SS), (0, 0, 0, 0))
ld = ImageDraw.Draw(link)
lwn = int(SS * 0.006)
for i, (nx, ny) in enumerate(nodes):
    hx = nx + (seg if nx < SS//2 else -seg)
    vy = ny + (seg if ny < SS//2 else -seg)
    ld.line([(nx, ny), (hx, ny)], fill=NEON_CYAN + (70,), width=lwn)
    ld.line([(nx, ny), (nx, vy)], fill=NEON_CYAN + (70,), width=lwn)
link = Image.composite(link, Image.new("RGBA",(SS,SS),(0,0,0,0)), mask)
tile = Image.alpha_composite(tile, link)
nd_layer = Image.new("RGBA", (SS, SS), (0, 0, 0, 0))
ndd = ImageDraw.Draw(nd_layer)
nr = int(SS*0.014)
for nx, ny in nodes:
    ndd.ellipse([nx-nr, ny-nr, nx+nr, ny+nr], fill=NEON_GREEN + (230,))
nd_glow = nd_layer.filter(ImageFilter.GaussianBlur(int(SS*0.011)))
tile = Image.alpha_composite(tile, nd_glow)
tile = Image.alpha_composite(tile, nd_layer)

# ---------- central terminal prompt  >_  ----------
prompt = Image.new("RGBA", (SS, SS), (0, 0, 0, 0))
pd = ImageDraw.Draw(prompt)
lw = int(SS * 0.05)
# chevron ">"
ch_x = int(SS * 0.36)
ch_top = int(SS * 0.38)
ch_mid = int(SS * 0.50)
ch_bot = int(SS * 0.62)
ch_w = int(SS * 0.13)
pd.line([(ch_x, ch_top), (ch_x + ch_w, ch_mid)], fill=NEON_CYAN + (255,), width=lw, joint="curve")
pd.line([(ch_x + ch_w, ch_mid), (ch_x, ch_bot)], fill=NEON_CYAN + (255,), width=lw, joint="curve")
# underscore cursor "_"
und_y = int(SS * 0.60)
und_x1 = int(SS * 0.54)
und_x2 = int(SS * 0.66)
pd.line([(und_x1, und_y), (und_x2, und_y)], fill=NEON_CYAN + (255,), width=lw, joint="curve")

prompt_glow = prompt.filter(ImageFilter.GaussianBlur(int(SS*0.02)))
tile = Image.alpha_composite(tile, prompt_glow)
tile = Image.alpha_composite(tile, prompt)

# ---------- compose ----------
out = Image.alpha_composite(tile, border)
out = out.resize((S, S), Image.LANCZOS)
out.save("app-icon-src.png")
print("wrote app-icon-src.png", out.size)
