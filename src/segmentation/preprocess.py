"""Image preprocessing for the segmentation model.

Handles aspect-preserving letterboxing, ImageNet normalization,
and SVG-to-PNG rendering via cairosvg.

Note: torch is required for imagenet_normalize() and load_image().
It is imported lazily to allow testing non-torch parts independently.
"""

from __future__ import annotations

from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image

IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)

# ImageNet mean in 0-255 RGB — used as cairosvg background color
_IMAGENET_MEAN_RGB = "rgb(124, 116, 104)"


def letterbox_resize(
    img: Image.Image,
    target_size: tuple[int, int] = (512, 512),
) -> tuple[Image.Image, tuple[int, int, int, int]]:
    """Aspect-preserving resize + center pad to target_size.

    Returns (padded_image, (left, top, inner_w, inner_h)).
    """
    H, W = target_size
    inner_w, inner_h = img.size  # PIL is (W, H)

    scale = min(W / inner_w, H / inner_h)
    new_w = max(1, int(round(inner_w * scale)))
    new_h = max(1, int(round(inner_h * scale)))

    resized = img.resize((new_w, new_h), Image.Resampling.LANCZOS)

    canvas = Image.new("RGB", (W, H), _IMAGENET_MEAN_RGB)
    left = (W - new_w) // 2
    top = (H - new_h) // 2
    canvas.paste(resized, (left, top))

    return canvas, (left, top, new_w, new_h)


def imagenet_normalize(tensor) -> "torch.Tensor":
    """Apply ImageNet mean/std normalization to a (3, H, W) float tensor."""
    import torch

    mean = torch.tensor(IMAGENET_MEAN).view(3, 1, 1)
    std = torch.tensor(IMAGENET_STD).view(3, 1, 1)
    return (tensor - mean) / std


def read_svg_dims(svg_path: Path) -> tuple[float, float]:
    """Return the SVG's native (width, height) in user units."""
    import xml.etree.ElementTree as ET

    root = ET.parse(svg_path).getroot()
    viewbox = (root.get("viewBox") or "").split()
    w = float(root.get("width") or (viewbox[2] if len(viewbox) == 4 else 0))
    h = float(root.get("height") or (viewbox[3] if len(viewbox) == 4 else 0))
    if w <= 0 or h <= 0:
        raise ValueError(f"could not determine SVG size for {svg_path}")
    return w, h


def svg_to_png(svg_path: Path, out_size: tuple[int, int]) -> bytes:
    """Render a structural SVG to PNG bytes at (W, H)."""
    import xml.etree.ElementTree as ET

    import cairosvg

    ET.register_namespace("", "http://www.w3.org/2000/svg")

    DROP_TOKENS = frozenset({
        "FixedFurniture", "FixedFurnitureSet", "Faucet", "Hanger",
        "Railing", "InnerDrain", "OuterDrain", "OuterCircle",
        "Dimension", "DimensionMark", "Direction", "TextLabel",
        "Name", "SpaceDimensionsLabel", "electricitySign",
    })

    def _prune(elem: ET.Element) -> None:
        for child in list(elem):
            tokens = (child.get("class") or "").split()
            if any(t in DROP_TOKENS for t in tokens):
                elem.remove(child)
            else:
                _prune(child)

    tree = ET.parse(svg_path)
    _prune(tree.getroot())
    filtered_bytes = ET.tostring(tree.getroot())

    W, H = out_size
    return cairosvg.svg2png(
        bytestring=filtered_bytes,
        output_width=W,
        output_height=H,
        background_color=_IMAGENET_MEAN_RGB,
    )


def load_image(
    image_path: Path,
    target_size: tuple[int, int] = (512, 512),
    letterbox: bool = True,
    normalize: bool = True,
) -> tuple:
    """Load an image (PNG or SVG) and prepare it for model inference.

    Returns (tensor (3, H, W), content_rect (left, top, inner_w, inner_h)).
    Requires torch.
    """
    import torch

    H, W = target_size

    if image_path.suffix.lower() == ".svg":
        svg_w, svg_h = read_svg_dims(image_path)
        if letterbox:
            scale = min(W / svg_w, H / svg_h)
            inner_w = max(1, int(round(svg_w * scale)))
            inner_h = max(1, int(round(svg_h * scale)))
        else:
            inner_w, inner_h = W, H
        png_bytes = svg_to_png(image_path, out_size=(inner_w, inner_h))
        img = Image.open(BytesIO(png_bytes)).convert("RGB")
    else:
        img = Image.open(image_path).convert("RGB")
        inner_w, inner_h = img.size

    if letterbox:
        padded, rect = letterbox_resize(img, target_size)
    else:
        padded = img.resize((W, H), Image.Resampling.LANCZOS)
        rect = (0, 0, W, H)

    arr = np.array(padded)
    tensor = torch.from_numpy(arr).permute(2, 0, 1).contiguous().float().div_(255.0)

    if normalize:
        tensor = imagenet_normalize(tensor)

    return tensor, rect
