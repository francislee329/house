"""Smoke tests for the segmentation module.

Verifies imports, label definitions, and preprocessing logic.
Does NOT require torch — tests only the pure-Python parts.
"""

from pathlib import Path

import numpy as np
import pytest


def test_label_definitions():
    """Verify label constants are correct."""
    from src.segmentation.labels import CLASS_COLORS, CLASS_NAMES, CLASS_TO_ID, FLOOR_ID, NUM_CLASSES

    assert NUM_CLASSES == 4
    assert CLASS_NAMES == ("floor", "wall", "door", "window")
    assert CLASS_TO_ID == {"floor": 0, "wall": 1, "door": 2, "window": 3}
    assert FLOOR_ID == 0
    assert len(CLASS_COLORS) == 4
    for name in CLASS_NAMES:
        assert name in CLASS_COLORS
        assert len(CLASS_COLORS[name]) == 3


def test_extract_polygons():
    """Verify polygon extraction on a synthetic mask."""
    from src.segmentation.extract_polygons import mask_to_polygons

    # Create a simple mask: wall ring with a door hole
    mask = np.zeros((100, 100), dtype=np.uint8)
    # Wall: border around the edge
    mask[5:15, :] = 1   # top wall
    mask[85:95, :] = 1  # bottom wall
    mask[:, 5:15] = 1   # left wall
    mask[:, 85:95] = 1  # right wall
    # Door: small rectangle in bottom wall
    mask[85:95, 45:55] = 2

    result = mask_to_polygons(mask)
    assert "wall" in result
    assert "door" in result
    assert "window" in result
    assert len(result["wall"]) > 0
    assert len(result["door"]) > 0


def test_letterbox_resize():
    """Verify aspect-preserving letterbox."""
    from src.segmentation.preprocess import letterbox_resize
    from PIL import Image

    # Create a non-square image (200x100)
    img = Image.new("RGB", (200, 100), (128, 128, 128))
    padded, rect = letterbox_resize(img, target_size=(512, 512))

    assert padded.size == (512, 512)
    left, top, inner_w, inner_h = rect
    # Inner dimensions should preserve aspect ratio
    assert inner_w == 512
    assert inner_h == 256
    assert top > 0  # vertically centered with padding


def test_imagenet_normalize():
    """Verify ImageNet normalization (requires torch)."""
    try:
        import torch
    except ImportError:
        pytest.skip("torch not installed")
    from src.segmentation.preprocess import IMAGENET_MEAN, IMAGENET_STD, imagenet_normalize

    tensor = torch.ones(3, 4, 4)
    normalized = imagenet_normalize(tensor)

    for c in range(3):
        expected = (1.0 - IMAGENET_MEAN[c]) / IMAGENET_STD[c]
        assert abs(normalized[c, 0, 0].item() - expected) < 1e-5


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
