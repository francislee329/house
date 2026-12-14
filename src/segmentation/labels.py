"""Class taxonomy and pixel-label mapping for floor-plan segmentation.

Four classes. `floor` is the default fill (every pixel starts there).
Walls, doors, windows are painted on top in that order, so doors and windows
overwrite walls where they overlap (which matches the actual architecture —
a door is an opening *in* a wall).
"""

CLASS_NAMES: tuple[str, ...] = ("floor", "wall", "door", "window")
CLASS_TO_ID: dict[str, int] = {n: i for i, n in enumerate(CLASS_NAMES)}
NUM_CLASSES: int = len(CLASS_NAMES)
FLOOR_ID: int = CLASS_TO_ID["floor"]

# Order in which classes are painted onto the mask.  Later overwrites earlier.
PAINT_ORDER: tuple[str, ...] = ("wall", "door", "window")

# RGB colors for visualization only — not used during training.
CLASS_COLORS: dict[str, tuple[int, int, int]] = {
    "floor": (240, 240, 235),
    "wall": (40, 40, 45),
    "door": (230, 120, 50),
    "window": (60, 150, 220),
}
