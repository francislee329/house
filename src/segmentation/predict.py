"""High-level inference API: load model, run on an image, extract polygons."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import numpy as np
import torch
import yaml

from .extract_polygons import ExtractionResult, mask_to_polygons
from .labels import FLOOR_ID
from .model import build_model
from .preprocess import load_image


def _resolve_device(name: str) -> torch.device:
    if name != "auto":
        return torch.device(name)
    if torch.cuda.is_available():
        return torch.device("cuda")
    if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
        return torch.device("mps")
    return torch.device("cpu")


def _load_checkpoint(path: Path, device: torch.device) -> tuple[dict[str, torch.Tensor], int | None]:
    """Load model weights from .safetensors or .pt."""
    if path.suffix == ".safetensors":
        from safetensors.torch import load_file

        target = "cuda" if device.type == "cuda" else "cpu"
        state = load_file(str(path), device=target)
        # Try to read epoch from metadata
        try:
            from safetensors import safe_open
            with safe_open(str(path), framework="pt") as f:
                meta = f.metadata() or {}
            epoch = int(meta["epoch"]) if meta.get("epoch") else None
        except Exception:
            epoch = None
        return state, epoch

    ckpt = torch.load(path, map_location=device, weights_only=False)
    return ckpt["model"], ckpt.get("epoch")


class SegmentPredictor:
    """Stateful wrapper: load model once, extract for many images.

    Usage::

        predictor = SegmentPredictor(weights_path="weights/best.safetensors")
        result = predictor.extract(Path("floor_plan.png"))
        # result["polygons"]["wall"] → list of Polygon dicts
    """

    def __init__(
        self,
        weights_path: Path,
        config_path: Path | None = None,
        device: str = "auto",
    ) -> None:
        self.device = _resolve_device(device)

        # Load config
        if config_path is None:
            config_path = weights_path.parent / "config.yaml"
        if config_path.exists():
            with config_path.open() as f:
                self.cfg = yaml.safe_load(f)
        else:
            self.cfg = {
                "data": {"image_size": [512, 512], "normalize": True, "letterbox": True},
                "model": {"encoder_name": "resnet34"},
            }

        self.image_size: tuple[int, int] = tuple(self.cfg["data"]["image_size"])
        self.letterbox: bool = self.cfg["data"].get("letterbox", True)
        self.normalize: bool = self.cfg["data"].get("normalize", True)

        # Build and load model
        self.model = build_model(
            encoder_name=self.cfg["model"]["encoder_name"],
            encoder_weights=None,
        ).to(self.device)
        state, self.epoch = _load_checkpoint(weights_path, self.device)
        self.model.load_state_dict(state)
        self.model.eval()

    @torch.no_grad()
    def predict_mask(self, image_path: Path) -> tuple[np.ndarray, tuple[int, int, int, int]]:
        """Run the model on one image.  Returns (mask H×W uint8, content_rect)."""
        image_t, rect = load_image(
            image_path,
            target_size=self.image_size,
            letterbox=self.letterbox,
            normalize=self.normalize,
        )
        logits = self.model(image_t.unsqueeze(0).to(self.device))
        mask = logits.argmax(dim=1).squeeze(0).to("cpu", torch.uint8).numpy()
        return mask, rect

    def extract(self, image_path: Path) -> ExtractionResult:
        """Full pipeline: image → mask → polygons JSON."""
        mask, (left, top, inner_w, inner_h) = self.predict_mask(image_path)

        # Zero out letterbox padding so we don't extract stray polygons
        if (inner_h, inner_w) != mask.shape:
            cleaned = np.full_like(mask, FLOOR_ID)
            cleaned[top:top + inner_h, left:left + inner_w] = mask[
                top:top + inner_h, left:left + inner_w
            ]
            mask = cleaned

        H, W = mask.shape
        return {
            "canvas_size": [W, H],
            "content_rect": [left, top, inner_w, inner_h],
            "polygons": mask_to_polygons(mask),
        }


def main() -> None:
    p = argparse.ArgumentParser(description="Run floor-plan segmentation")
    p.add_argument("--image", required=True, type=Path, help="path to floor plan image (PNG/SVG)")
    p.add_argument("--weights", required=True, type=Path, help="path to model weights")
    p.add_argument("--config", type=Path, default=None, help="path to config.yaml")
    p.add_argument("--out", required=True, type=Path, help="output JSON path")
    p.add_argument("--device", default="auto")
    args = p.parse_args()

    predictor = SegmentPredictor(
        weights_path=args.weights,
        config_path=args.config,
        device=args.device,
    )
    print(f"device: {predictor.device}   epoch: {predictor.epoch}")

    result = predictor.extract(args.image)
    args.out.write_text(json.dumps(result))
    n_per_class = {k: len(v) for k, v in result["polygons"].items()}
    print(f"wrote {args.out}   polygons: {n_per_class}")


if __name__ == "__main__":
    main()
