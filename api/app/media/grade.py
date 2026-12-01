"""Colour filters (applied to the picture before the frame, logo and texts, so
those keep their own colours) and the mirror mode."""
from functools import lru_cache

import numpy as np

# key: (saturation, contrast, brightness, (R, G, B) gains, lift of the blacks, curve)
FILTERS: dict[str, tuple] = {
    "vivo": (1.35, 1.08, 0, (1.0, 1.0, 1.0), 0, None),
    "calido": (1.12, 1.04, 4, (1.08, 1.0, 0.9), 0, None),
    "frio": (1.0, 1.04, 0, (0.92, 1.0, 1.1), 0, None),
    "bn": (0.0, 1.12, 0, (1.0, 1.0, 1.0), 0, None),
    "vintage": (0.75, 0.95, 6, (1.07, 1.0, 0.88), 22, None),
    "cine": (1.05, 1.12, -4, (1.0, 1.0, 1.0), 0, "teal_orange"),
    "dramatico": (0.9, 1.28, -10, (1.0, 1.0, 1.0), 0, None),
    "brillante": (1.15, 1.02, 14, (1.02, 1.02, 1.0), 0, None),
    "rosa": (1.08, 1.02, 6, (1.08, 0.96, 1.04), 8, None),
}


@lru_cache(maxsize=16)
def _lut(key: str) -> np.ndarray:
    """256x1x3 BGR lookup table for everything but saturation."""
    _, contrast, bright, (gr, gg, gb), lift, curve = FILTERS[key]
    x = np.arange(256, dtype=np.float32)
    chans = []
    for gain, ch in ((gb, "b"), (gg, "g"), (gr, "r")):
        y = (x - 128) * contrast + 128 + bright
        y = y * gain
        if curve == "teal_orange":            # shadows to teal, highlights to orange
            t = x / 255
            if ch == "b":
                y = y + 18 * (1 - t) ** 2 - 14 * t ** 2
            elif ch == "r":
                y = y - 10 * (1 - t) ** 2 + 16 * t ** 2
            else:
                y = y + 6 * (1 - t) ** 2
        y = lift + y * (255 - lift) / 255
        chans.append(np.clip(y, 0, 255))
    return np.stack(chans, axis=-1).astype(np.uint8).reshape(256, 1, 3)


def apply(img: np.ndarray, key: str | None, mirror: bool = False) -> np.ndarray:
    import cv2
    if mirror:
        img = cv2.flip(img, 1)
    if not key or key not in FILTERS:
        return img
    sat = FILTERS[key][0]
    if sat != 1.0:
        gray = cv2.cvtColor(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR)
        img = gray if sat == 0 else cv2.addWeighted(img, sat, gray, 1 - sat, 0)
    return cv2.LUT(img, _lut(key))
