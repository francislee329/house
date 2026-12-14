"""Integration wrapper for Yytsi/floorplan-to-3d.

Runs the floorplan-to-3d extractor as a sidecar service and provides
a simple API for our frontend to use.
"""

import os
import sys
import tempfile
import base64
from pathlib import Path

# Add the floorplan-to-3d src to path
# __file__ = src/api/floorplan3d_integration.py → parent.parent.parent = project root
FLOORPLAN_TO_3D_ROOT = Path(__file__).resolve().parent.parent.parent / "tools" / "floorplan-to-3d"
sys.path.insert(0, str(FLOORPLAN_TO_3D_ROOT / "src"))

# Try real cairosvg first; fall back to PIL-based mock
try:
    import cairosvg
    print("[floorplan-3d] using real cairosvg")
except ImportError:
    import types
    from PIL import Image
    from io import BytesIO

    cairosvg_mock = types.ModuleType("cairosvg")
    def _svg2png(bytestring=None, output_width=None, output_height=None, **kw):
        """Fallback: try to open as image; if SVG, render via PIL or return placeholder."""
        try:
            img = Image.open(BytesIO(bytestring)).convert("RGBA")
        except Exception:
            # SVG can't be rendered without cairo — try xml parsing for basic rects
            try:
                import xml.etree.ElementTree as ET
                root = ET.fromstring(bytestring)
                ns = {"svg": "http://www.w3.org/2000/svg"}
                # Find viewBox or width/height
                vb = root.get("viewBox", "")
                w = output_width or 512
                h = output_height or 512
                if vb:
                    parts = vb.split()
                    if len(parts) == 4:
                        w, h = int(float(parts[2])), int(float(parts[3]))
                img = Image.new("RGBA", (w, h), (245, 240, 230, 255))
                # Draw basic rects from SVG elements
                draw = Image.ImageDraw.Draw(img) if hasattr(Image, 'ImageDraw') else None
                if draw:
                    for rect in root.iter("{http://www.w3.org/2000/svg}rect"):
                        x = int(float(rect.get("x", 0)))
                        y = int(float(rect.get("y", 0)))
                        rw = int(float(rect.get("width", 0)))
                        rh = int(float(rect.get("height", 0)))
                        fill = rect.get("fill", "#cccccc")
                        draw.rectangle([x, y, x + rw, y + rh], fill=fill, outline="#333333")
            except Exception:
                img = Image.new("RGBA", (output_width or 512, output_height or 512), (245, 240, 230, 255))
        if output_width and output_height:
            img = img.resize((output_width, output_height), Image.LANCZOS)
        buf = BytesIO()
        img.save(buf, format="PNG")
        return buf.getvalue()
    cairosvg_mock.svg2png = _svg2png
    sys.modules["cairosvg"] = cairosvg_mock
    print("[floorplan-3d] using PIL fallback (install cairosvg for better SVG support)")

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

# Import the extractor from the cloned repo
from buildingcv.extract_polygons import PolygonExtractor

app = FastAPI(title="Floorplan to 3D Integration")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Default paths
DEFAULT_RUN_DIR = FLOORPLAN_TO_3D_ROOT / "weights"
DEFAULT_CKPT = "best.safetensors"
DEFAULT_DEVICE = "cpu"  # Use CPU for compatibility

extractor = None


@app.on_event("startup")
async def startup():
    global extractor
    run_dir = Path(os.environ.get("BUILDINGCV_RUN_DIR", str(DEFAULT_RUN_DIR)))
    ckpt = os.environ.get("BUILDINGCV_CKPT", DEFAULT_CKPT)
    device = os.environ.get("BUILDINGCV_DEVICE", DEFAULT_DEVICE)
    
    extractor = PolygonExtractor(run_dir=run_dir, ckpt=ckpt, device=device)
    print(f"[floorplan-3d] loaded {run_dir/ckpt} on {extractor.device}")


@app.get("/healthz")
def healthz():
    return {"ok": extractor is not None}


@app.post("/extract")
async def extract(file: UploadFile = File(...)):
    """Extract polygons from an uploaded floor plan image (SVG or PNG)."""
    if extractor is None:
        raise HTTPException(status_code=503, detail="Model not loaded")
    
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="empty upload")
    
    # Determine file extension
    suffix = Path(file.filename).suffix if file.filename else ".svg"
    
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        tmp.write(raw)
        tmp.flush()
        tmp_path = Path(tmp.name)
    
    try:
        result = extractor.extract(tmp_path)
        return result
    except Exception as e:
        raise HTTPException(status_code=422, detail=f" extraction failed: {e}")
    finally:
        tmp_path.unlink(missing_ok=True)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)
