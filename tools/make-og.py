#!/usr/bin/env python3
"""og.png (1200x630) 와 아이콘을 만든다. 외부 의존성: Pillow, numpy.

    python3 tools/make-og.py
"""
from __future__ import annotations

import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")
FONT_PATH = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf"

W, H = 1200, 630


def font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT_PATH, size)


def rounded(draw, box, radius, fill=None, outline=None, width=1):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def text(draw, xy, s, f, fill, anchor="la", bold=0):
    """Noto Regular 만 있어서 같은 색 외곽선을 겹쳐 굵게 흉내낸다."""
    if bold:
        draw.text(xy, s, font=f, fill=fill, anchor=anchor,
                  stroke_width=bold, stroke_fill=fill)
    else:
        draw.text(xy, s, font=f, fill=fill, anchor=anchor)


def gradient_base() -> Image.Image:
    y = np.linspace(0, 1, H)[:, None]
    x = np.linspace(0, 1, W)[None, :]
    t = np.clip(0.35 * y + 0.65 * ((x + y) / 2), 0, 1)

    c0 = np.array([10, 15, 31])
    c1 = np.array([24, 18, 60])
    c2 = np.array([8, 18, 36])
    img = np.zeros((H, W, 3))
    for i in range(3):
        img[..., i] = np.interp(t, [0, 0.55, 1], [c0[i], c1[i], c2[i]])
    return Image.fromarray(img.astype(np.uint8), "RGB")


def radial_glow(size, color, alpha):
    """가장자리에서 정확히 0으로 떨어지는 원형 글로우 (사각 테두리 없음)."""
    yy, xx = np.mgrid[0:size, 0:size]
    r = np.sqrt((xx - size / 2) ** 2 + (yy - size / 2) ** 2) / (size / 2)
    a = np.clip(1.0 - r, 0.0, 1.0) ** 2.4 * alpha
    arr = np.zeros((size, size, 4), dtype=np.uint8)
    arr[..., 0], arr[..., 1], arr[..., 2] = color
    arr[..., 3] = a.astype(np.uint8)
    return Image.fromarray(arr, "RGBA")


def dot_grid(img: Image.Image):
    d = ImageDraw.Draw(img, "RGBA")
    for y in range(28, H, 34):
        for x in range(28, W, 34):
            d.ellipse((x, y, x + 2.4, y + 2.4), fill=(255, 255, 255, 16))


def build_og() -> Image.Image:
    img = gradient_base().convert("RGBA")
    img.alpha_composite(radial_glow(760, (124, 92, 255), 150), (-160, -300))
    img.alpha_composite(radial_glow(620, (34, 211, 238), 90), (760, -320))
    img.alpha_composite(radial_glow(560, (163, 230, 53), 46), (300, 420))
    dot_grid(img)

    d = ImageDraw.Draw(img, "RGBA")

    # ── 왼쪽: 타이틀 ─────────────────────────────
    x = 84
    rounded(d, (x, 72, x + 196, 112), 20, fill=(124, 92, 255, 60),
            outline=(124, 92, 255, 130), width=2)
    text(d, (x + 22, 92), "1분 두뇌 배터리", font(21), (207, 198, 255, 255), anchor="lm", bold=1)

    text(d, (x - 4, 150), "내 반응속도", font(72), (255, 255, 255, 255), bold=1)
    text(d, (x - 4, 236), "뇌 나이 측정기", font(72), (199, 184, 255, 255), bold=1)

    text(d, (x, 340), "순발력 · 동체시력 · 집중력 · 타이밍", font(27), (163, 173, 201, 255))
    text(d, (x, 382), "4단계 미니게임 1분이면 끝", font(27), (163, 173, 201, 255))

    chips = [("순발력", (52, 211, 153)), ("동체시력", (56, 189, 248)),
             ("집중력", (251, 191, 36)), ("타이밍", (251, 113, 133))]
    cx = x
    for label, color in chips:
        label_w = d.textlength(label, font=font(21))
        w = label_w + 46
        rounded(d, (cx, 432, cx + w, 476), 22, fill=(255, 255, 255, 18),
                outline=(255, 255, 255, 42), width=1)
        d.ellipse((cx + 15, 448, cx + 23, 456), fill=color + (255,))
        text(d, (cx + 31, 454), label, font(21), (226, 232, 255, 255), anchor="lm")
        cx += w + 10

    text(d, (x, 552), "yeonggyulim.github.io/brain-age-test", font(22), (140, 150, 178, 255))

    # ── 오른쪽: 미니 결과 카드 ───────────────────
    card_x, card_y, card_w, card_h = 742, 96, 372, 476
    card = Image.new("RGBA", (card_w, card_h), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    rounded(cd, (0, 0, card_w - 1, card_h - 1), 34, fill=(255, 255, 255, 20),
            outline=(255, 255, 255, 60), width=2)
    card = card.filter(ImageFilter.GaussianBlur(0.3))
    img.alpha_composite(card, (card_x, card_y))

    dc = ImageDraw.Draw(img, "RGBA")
    text(dc, (card_x + card_w / 2, card_y + 46), "예상 뇌 나이", font(21),
         (203, 194, 255, 255), anchor="mm")
    text(dc, (card_x + card_w / 2 - 14, card_y + 128), "27", font(104),
         (255, 255, 255, 255), anchor="mm", bold=1)
    text(dc, (card_x + card_w / 2 + 66, card_y + 146), "세", font(34),
         (220, 226, 255, 190), anchor="mm")

    pill_w = 150
    rounded(dc, (card_x + card_w / 2 - pill_w / 2, card_y + 182,
                 card_x + card_w / 2 + pill_w / 2, card_y + 222),
            20, fill=(52, 211, 153, 255))
    text(dc, (card_x + card_w / 2, card_y + 202), "청춘 두뇌", font(20),
         (6, 33, 15, 255), anchor="mm", bold=1)

    rows = [("순발력", "248ms", "S", (52, 211, 153), 0.86),
            ("동체시력", "8개", "A", (56, 189, 248), 0.74),
            ("집중력", "26.4초", "A", (56, 189, 248), 0.7),
            ("타이밍", "오차 92ms", "A", (56, 189, 248), 0.72)]
    for i, (name, value, grade, color, ratio) in enumerate(rows):
        ry = card_y + 258 + i * 54
        text(dc, (card_x + 26, ry + 12), name, font(19), (238, 242, 255, 255), anchor="lm")
        text(dc, (card_x + card_w - 62, ry + 12), value, font(19), (255, 255, 255, 255), anchor="rm")
        rounded(dc, (card_x + card_w - 50, ry - 2, card_x + card_w - 22, ry + 26), 9, fill=color + (255,))
        text(dc, (card_x + card_w - 36, ry + 12), grade, font(16), (6, 8, 15, 255), anchor="mm", bold=1)
        rounded(dc, (card_x + 26, ry + 30, card_x + card_w - 26, ry + 38), 4,
                fill=(255, 255, 255, 26))
        rounded(dc, (card_x + 26, ry + 30,
                     card_x + 26 + (card_w - 52) * ratio, ry + 38), 4, fill=color + (230,))

    # 미묘한 테두리 (가장자리 어둡게)
    edge = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(edge).rectangle((0, 0, W - 1, H - 1), outline=(0, 0, 0, 90), width=3)
    img.alpha_composite(edge)

    return img.convert("RGB")


def build_icon(size: int) -> Image.Image:
    """앱 아이콘 — 보라→시안 그라데이션 + 뇌 모양 점선."""
    scale = 4
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for y in range(s):
        t = y / s
        r = int(124 * (1 - t) + 34 * t)
        g = int(92 * (1 - t) + 211 * t)
        b = int(255 * (1 - t) + 238 * t)
        d.line([(0, y), (s, y)], fill=(r, g, b, 255))
    mask = Image.new("L", (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, s - 1, s - 1), radius=int(s * 0.24), fill=255)
    img.paste(layer, (0, 0), mask)
    dd = ImageDraw.Draw(img)
    # 뇌 실루엣: 원 여러 개로 형태를 만들고, 가운데에 뇌 아이콘 대신 굵은 선
    c = s / 2
    dd.ellipse((c - s * 0.30, c - s * 0.24, c + s * 0.02, c + s * 0.10), outline=(8, 11, 22, 235), width=int(s * 0.045))
    dd.ellipse((c - s * 0.02, c - s * 0.30, c + s * 0.30, c + s * 0.04), outline=(8, 11, 22, 235), width=int(s * 0.045))
    dd.arc((c - s * 0.18, c - s * 0.02, c + s * 0.18, c + s * 0.32), 200, 340, fill=(8, 11, 22, 235), width=int(s * 0.045))
    dd.line([(c, c - s * 0.26), (c, c + s * 0.22)], fill=(8, 11, 22, 235), width=int(s * 0.035))
    dd.ellipse((c - s * 0.055, c + s * 0.30, c + s * 0.055, c + s * 0.41), fill=(163, 230, 53, 255))
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    os.makedirs(ASSETS, exist_ok=True)
    og = build_og()
    og.save(os.path.join(ASSETS, "og.png"), optimize=True)
    build_icon(192).save(os.path.join(ASSETS, "icon-192.png"), optimize=True)
    build_icon(512).save(os.path.join(ASSETS, "icon-512.png"), optimize=True)
    print("og.png", og.size, os.path.getsize(os.path.join(ASSETS, "og.png")), "bytes")


if __name__ == "__main__":
    main()
