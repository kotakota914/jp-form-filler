"""アイコン(PNG)を作り直すスクリプト。絵柄は「入力欄が2つ並んだフォーム」。

使い方:  python3 tools/make_icons.py
外部ライブラリは使わず、Python に最初から入っている機能だけで PNG を書き出す。
"""
import struct
import zlib
from pathlib import Path

BACKGROUND = (15, 118, 110)  # 青緑
FIELD = (255, 255, 255)  # 入力欄(白)
TEXT = (15, 118, 110)  # 入力済みの文字を表す線(背景と同じ色)
SUPERSAMPLE = 4  # 1ピクセルを 4x4 に分けて計算し、ふちをなめらかにする

# (画像の一辺, 周囲の透明な余白)。
# Chrome ウェブストアの規定で、128px のアイコンは絵の部分を 96px にして
# 周囲に 16px ずつ透明な余白を取る。小さいサイズは余白なしで全面に描く。
SIZES = [(16, 0), (48, 0), (128, 16)]


def in_rounded_rect(x, y, left, top, right, bottom, radius):
    """点 (x, y) が角の丸い四角形の中にあるか。"""
    if not (left <= x <= right and top <= y <= bottom):
        return False
    cx = min(max(x, left + radius), right - radius)
    cy = min(max(y, top + radius), bottom - radius)
    return (x - cx) ** 2 + (y - cy) ** 2 <= radius**2


def color_at(x, y):
    """絵の中の位置 (x, y)(どちらも 0〜1)の色を (赤, 緑, 青, 不透明度) で返す。"""
    if not in_rounded_rect(x, y, 0, 0, 1, 1, 0.22):
        return (0, 0, 0, 0)  # 角の外側は透明
    # 上の入力欄: 文字が入っている(短い線で表す)
    if in_rounded_rect(x, y, 0.16, 0.20, 0.84, 0.45, 0.06):
        if in_rounded_rect(x, y, 0.25, 0.285, 0.60, 0.365, 0.04):
            return (*TEXT, 255)
        return (*FIELD, 255)
    # 下の入力欄: これから入力する(カーソルの縦線だけ)
    if in_rounded_rect(x, y, 0.16, 0.55, 0.84, 0.80, 0.06):
        if in_rounded_rect(x, y, 0.25, 0.60, 0.31, 0.75, 0.02):
            return (*TEXT, 255)
        return (*FIELD, 255)
    return (*BACKGROUND, 255)


def render(size, padding=0):
    """size x size ピクセル分の色データを作る。"""
    art = size - 2 * padding  # 絵の部分の一辺
    rows = []
    for py in range(size):
        row = bytearray([0])  # PNG では各行の先頭に「フィルタ種別」を置く(0 = なし)
        for px in range(size):
            total = [0, 0, 0, 0]
            for sy in range(SUPERSAMPLE):
                for sx in range(SUPERSAMPLE):
                    x = (px + (sx + 0.5) / SUPERSAMPLE - padding) / art
                    y = (py + (sy + 0.5) / SUPERSAMPLE - padding) / art
                    r, g, b, a = color_at(x, y)
                    total[0] += r * a
                    total[1] += g * a
                    total[2] += b * a
                    total[3] += a
            alpha = total[3] // (SUPERSAMPLE * SUPERSAMPLE)
            rgb = [total[i] // total[3] if total[3] else 0 for i in range(3)]
            row += bytes([*rgb, alpha])
        rows.append(bytes(row))
    return b"".join(rows)


def chunk(kind, data):
    """PNG ファイルを構成する1区画(長さ + 種類 + 中身 + 検査用の値)。"""
    body = kind + data
    return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))


def write_png(path, size, padding=0):
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(render(size, padding), 9))
    png += chunk(b"IEND", b"")
    Path(path).write_bytes(png)


if __name__ == "__main__":
    icons = Path(__file__).resolve().parent.parent / "icons"
    icons.mkdir(exist_ok=True)
    for size, padding in SIZES:
        write_png(icons / f"icon{size}.png", size, padding)
        print(f"icons/icon{size}.png を書き出しました")
