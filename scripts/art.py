"""產生 18 張商品插畫的 SVG 原稿（assets/products/*.svg）。全部為本專案自繪，非真實商品照。"""
import math
import os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "products")
INK = "#4a3728"


def rect(x, y, w, h, f, r=0, e=""): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{f}" {e}/>'
def circ(x, y, r, f, e=""): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{f}" {e}/>'
def oval(x, y, a, b, f, rot=0, e=""): return f'<ellipse cx="{x}" cy="{y}" rx="{a}" ry="{b}" fill="{f}" transform="rotate({rot} {x} {y})" {e}/>'
def path(d, f="none", s="none", w=0, e=""): return f'<path d="{d}" fill="{f}" stroke="{s}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" {e}/>'


def jar(x, y, w, h, body, lid):
    return rect(x, y, w, h, body, 26) + rect(x + 12, y - 34, w - 24, 44, lid, 10) + rect(x, y + h * .35, w, h * .38, "#fff8ea")


def pouch(x, y, w, h, body, band):
    return path(f"M{x} {y} h{w} l12 {h} q-{w / 2 + 12} 22 -{w + 24} 0 z", body) + rect(x, y, w, 26, band, 4)


def flower(x, y, r, f, c="#f6c945"):
    return "".join(oval(round(x + r * .75 * math.cos(a), 1), round(y + r * .75 * math.sin(a), 1), r * .6, r * .5, f, round(math.degrees(a))) for a in [i * math.tau / 5 for i in range(5)]) + circ(x, y, r * .34, c)


def pineapple(x, y, s):
    leaves = "".join(path(f"M{x} {y - 70 * s} q{d * s} {-50 * s} {d * 1.6 * s} {-95 * s} q{-d * .2 * s} {60 * s} {-d * 1.6 * s + 18 * s} {95 * s} z", "#5b8c4a") for d in (-45, -20, 8, 30, 50))
    lines = "".join(path(f"M{x - 60 * s} {y + k * s} l{120 * s} {50 * s} M{x + 60 * s} {y + k * s} l{-120 * s} {50 * s}", s="#c98a1b", w=4 * s) for k in (-60, -25, 10))
    return leaves + oval(x, y, 68 * s, 88 * s, "#f2b632") + lines


ART = {
    "TN-CAKE-01": ("#fbe9c6", pineapple(300, 225, 1.15) + "".join(rect(x, 385, 116, 82, "#e8b765", 12) + rect(x + 12, 397, 92, 20, "#f4d08c", 8) for x in (110, 242, 374))),
    "TN-CAKE-02": ("#f6e3d3", oval(300, 455, 210, 26, "#e2c6ad") + path("M120 430 q20 -190 180 -190 q160 0 180 190 q-180 46 -360 0 z", "#e9bd80") + path("M165 385 q25 -100 110 -115", s="#f8dcae", w=16) + "".join(circ(x, y, 5, "#fff3da") for x, y in ((300, 290), (340, 310), (270, 330), (380, 350), (320, 365), (230, 380))) + path("M390 440 q30 -34 74 -26 l-14 34 z", "#6b3f22")),
    "TN-SNACK-01": ("#fbdccd", "".join(oval(x, y, 92, 66, "#f3a57e", r) + oval(x, y, 66, 42, "#f8bf9d", r) for x, y, r in ((220, 380, -14), (385, 390, 12), (300, 300, 4))) + path("M250 215 q-10 -90 80 -90 q70 6 66 66 q-34 -34 -66 -18 q-34 16 -20 50 z", "#e8694a") + path("M385 170 q50 -30 70 -80 M380 160 q26 -36 30 -84", s="#c94f35", w=5) + circ(362, 146, 6, INK)),
    "TN-SNACK-02": ("#efe6c8", "".join(rect(x, 230, 124, 220, "#ffffff", 22, 'opacity=".75"') + rect(x + 10, 290, 104, 150, f, 16) + rect(x + 8, 200, 108, 42, "#b5523b", 9) + "".join(circ(x + a, b, 16, g) for a, b in ((36, 325), (80, 345), (44, 385), (86, 400))) for x, f, g in ((90, "#c5d86d", "#9ab53f"), (238, "#f4cf57", "#dba92b"), (386, "#b65a6c", "#8f3a50")))),
    "TN-SNACK-03": ("#f3dfe3", "".join(path(f"M{x - 62} {y} l-46 -34 v68 z M{x + 62} {y} l46 -34 v68 z", "#f7c948") + circ(x, y, 68, "#8e2f4a") + path(f"M{x - 34} {y - 22} q20 -28 52 -24", s="#c9708a", w=12) + path(f"M{x - 20} {y + 30} q24 14 46 -6", s="#6d2038", w=7) for x, y in ((300, 160), (180, 310), (420, 310), (300, 455)))),
    "TN-PUDDING-01": ("#fdf0cf", oval(300, 465, 220, 34, "#ffffff") + oval(300, 455, 176, 24, "#b5652a") + path("M190 230 h220 l50 215 q-160 40 -320 0 z", "#f9cf5a") + path("M190 230 l-14 62 q24 34 46 4 q28 44 58 6 q34 46 66 0 q30 34 50 -4 q20 14 28 -6 l-14 -62 z", "#8a4418") + oval(300, 230, 110, 28, "#a65a24") + path("M240 226 q30 -14 70 -10", s="#d79a5c", w=9) + path("M186 400 q6 -50 14 -80", s="#fde9a6", w=13)),
    "TN-FRUIT-01": ("#fff0c9", oval(300, 270, 180, 112, "#f6b52c", -28) + path("M186 366 q-50 -110 60 -190 q70 -46 140 -40 q-150 50 -200 230 z", "#e8593a", e='opacity=".75"') + path("M330 360 q76 -40 100 -110", s="#ffd978", w=16) + path("M440 170 q14 -30 10 -62", s="#6a4a2b", w=11) + path("M450 112 q-70 -50 -140 0 q70 40 140 0 z", "#5f9448") + "".join(oval(x, 478, 70, 22, "#f29a1f", r) for x, r in ((170, -8), (302, 6), (434, -5)))),
    "TN-FRUIT-02": ("#e6efc9", path("M300 130 q46 34 110 140 q70 180 -110 186 q-180 -6 -110 -186 q64 -106 110 -140 z", "#c3cf55") + path("M250 230 q-44 70 -42 130", s="#dfe88f", w=16) + path("M300 134 v-40", s="#6a4a2b", w=11) + path("M302 104 q70 -60 140 -14 q-60 50 -140 14 z", "#5f9448") + rect(180, 440, 240, 44, "#c4473a", 6)),
    "TN-FRUIT-03": ("#ecdcc5", path("M130 330 h340 q-10 150 -170 150 q-160 0 -170 -150 z", "#a8573a") + "".join(circ(x, y, 37, "#b98650") + circ(x - 9, y - 10, 9, "#d8ab76") for x, y in ((180, 318), (252, 326), (328, 318), (404, 326), (215, 262), (290, 262), (366, 262), (290, 204))) + path("M290 168 q10 -50 60 -72", s="#6a4a2b", w=8)),
    "TN-FARM-01": ("#dcebdc", "".join(oval(300 + dx, 230 - abs(dx) * .1, 40, 110, f, dx * .42) for dx, f in ((-120, "#f3b6c4"), (120, "#f3b6c4"), (-64, "#f7cad4"), (64, "#f7cad4"), (0, "#fbdfe5"))) + oval(300, 330, 120, 28, "#6fa35f") + "".join(oval(x, y, 27, 32, "#fbf3dc") + path(f"M{x} {y - 28} v14", s="#a9bf7a", w=5) for x, y in ((170, 440), (236, 456), (302, 440), (368, 456), (434, 440)))),
    "TN-FARM-02": ("#f3ecd2", path("M180 190 q120 -40 240 0 q46 150 14 280 q-134 36 -268 0 q-32 -130 14 -280 z", "#e6d3a3") + path("M190 192 q110 30 220 0", s="#a8573a", w=12) + circ(300, 340, 76, "#fff9ea") + path("M300 398 v-100 M300 330 q-32 -8 -36 -36 M300 330 q32 -8 36 -36 M300 366 q-32 -8 -36 -36 M300 366 q32 -8 36 -36", s="#c79a2c", w=11)),
    "TN-NOODLE-01": ("#f7e8cf", path("M110 340 h380 q-14 140 -190 140 q-176 0 -190 -140 z", "#3f6d86") + oval(300, 340, 190, 44, "#f4d99a") + "".join(path(f"M{150 + i * 34} 336 q26 -34 52 0 q26 32 52 0", s="#dcb562", w=9) for i in range(7)) + path("M330 330 L450 120 M362 334 L486 138", s="#8c5a35", w=12) + path("M130 400 h340", s="#8fb6c8", w=8)),
    "TN-FISH-01": ("#d9e8ee", path("M110 220 q130 -110 290 -10 l80 -56 q-16 66 0 132 l-80 -56 q-160 100 -290 -10 z", "#8fb0bf") + path("M130 226 q110 44 240 6", s="#c9dce4", w=16) + circ(170, 206, 10, INK) + jar(150, 350, 130, 134, "#d9a55c", "#b5523b") + jar(320, 350, 130, 134, "#d9a55c", "#b5523b")),
    "TN-OIL-01": ("#efe2cf", rect(264, 96, 72, 84, "#3a2a20", 8) + path("M264 176 h72 q4 40 44 70 v210 q0 30 -30 30 h-100 q-30 0 -30 -30 v-210 q40 -30 44 -70 z", "#6b3f22") + rect(220, 300, 160, 120, "#f8ecd2") + "".join(oval(x, y, 9, 14, "#3a2a20", r) for x, y, r in ((262, 340, 20), (300, 330, -15), (338, 344, 30), (280, 380, -30), (322, 384, 10))) + "".join(oval(x, 494, 8, 12, "#c9a46a", r) for x, r in ((120, 60), (160, 100), (440, 80), (484, 40)))),
    "TN-SALT-01": ("#d5e8ee", path("M60 470 L210 230 L330 470 z", "#ffffff") + path("M250 470 L380 270 L520 470 z", "#f1f6f8") + path("M210 230 l-60 96 l50 -14 l30 30 l34 -10 z", "#e3edf1") + circ(440, 150, 48, "#f6c56b") + path("M70 490 h460 M110 516 h380", s="#8db9c9", w=9)),
    "TN-COFFEE-01": ("#e9dccb", pouch(190, 130, 220, 330, "#7a4a2c", "#59341d") + circ(300, 300, 70, "#f3e2c6") + oval(300, 300, 32, 46, "#59341d", 25) + path("M284 336 q30 -34 32 -72", s="#f3e2c6", w=6) + "".join(oval(x, y, 22, 30, "#59341d", r) for x, y, r in ((130, 470, 50), (476, 464, -40), (498, 400, 15)))),
    "TN-BAG-01": ("#f9dfe0", path("M220 240 q0 -130 80 -130 q80 0 80 130", s="#8c2f39", w=17) + rect(150, 230, 300, 250, "#c8323f", 14) + flower(230, 310, 40, "#fbd3dc") + flower(368, 296, 34, "#fff1e0", "#e58b3a") + flower(320, 408, 44, "#f7a9bb") + flower(200, 424, 28, "#fff1e0", "#e58b3a") + oval(284, 338, 26, 11, "#3f7d5a", 35) + oval(400, 372, 26, 11, "#3f7d5a", -40)),
    "TN-BAG-02": ("#e3e6d6", path("M170 270 Q300 20 430 270", s="#7a6a45", w=15) + rect(130, 220, 340, 256, "#a99b6b", 16) + path("M130 236 q0 -16 16 -16 h308 q16 0 16 16 v110 q-170 40 -340 0 z", "#bfb181") + rect(200, 330, 24, 72, "#7a4a2c", 5) + rect(376, 330, 24, 72, "#7a4a2c", 5) + path("M146 236 h308", s="#e6dcb8", w=4, e='stroke-dasharray="12 10"')),
}

os.makedirs(OUT, exist_ok=True)
for sku, (bg, art) in ART.items():
    with open(os.path.join(OUT, sku + ".svg"), "w") as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><rect width="600" height="600" fill="{bg}"/>{art}</svg>\n')
print(len(ART), "張 SVG")
