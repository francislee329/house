"""Floor-plan segmentation via ResNet-UNet.

Provides pixel-level classification of architectural drawings into
floor / wall / door / window classes.

Note: model.py and predict.py require torch + segmentation-models-pytorch.
They are imported lazily to avoid import errors when those deps are absent.
"""

from .labels import CLASS_COLORS, CLASS_NAMES, CLASS_TO_ID, FLOOR_ID, NUM_CLASSES

__all__ = [
    "CLASS_NAMES",
    "CLASS_TO_ID",
    "NUM_CLASSES",
    "FLOOR_ID",
    "CLASS_COLORS",
]


def build_model(*args, **kwargs):
    """Lazy import of model.build_model."""
    from .model import build_model as _build_model
    return _build_model(*args, **kwargs)


def SegmentPredictor(*args, **kwargs):
    """Lazy import of predict.SegmentPredictor."""
    from .predict import SegmentPredictor as _SegmentPredictor
    return _SegmentPredictor(*args, **kwargs)
