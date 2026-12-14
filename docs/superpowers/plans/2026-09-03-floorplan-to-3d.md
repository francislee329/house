# 2D 平面圖自動轉換為 3D 模型系統

## Context

將現有嘅 2D 平面圖（PNG/SVG）自動轉換為可互動嘅 3D 模型。基於 `Yytsi/floorplan-to-3d`（18 stars, MIT）嘅架構，建立三階段 pipeline：

1. **語意分割** — ResNet-UNet 將平面圖分割為 Floor/Wall/Door/Window
2. **向量提取** — 形態學處理 + 輪廓檢測 + Douglas-Peucker 簡化
3. **3D 擠出** — Three.js ExtrudeGeometry + 動畫 + OrbitControls

與現有系統並存：AI 視覺分析（room_details）保留，新模組提供像素級精度嘅替代方案。

## Global Constraints

- Python 3.11 + `uv run` 一律使用
- 前端 TypeScript + Three.js 0.172.0（已 pinned）
- 不改變現有 `room_details` 流程
- 模型权重從 HuggingFace 下載，唔需要自己訓練
- 所有新文件放喺 `src/segmentation/`（Python）同 `frontend/src/engine/`（TS）

## Tasks

### Task 1: Python 分割核心模組
建立 `src/segmentation/` 目錄，包含：
- `__init__.py` — 模組初始化
- `labels.py` — CLASS_NAMES, CLASS_TO_ID, CLASS_COLORS（4 類）
- `model.py` — build_model() 用 smp.Unet(resnet34, imagenet)
- `preprocess.py` — letterbox_resize(), imagenet_normalize(), svg_to_png()
- `predict.py` — SegmentPredictor class：load model, run inference, output mask
- `config.yaml` — 預設配置

**Files created:**
- `src/segmentation/__init__.py`
- `src/segmentation/labels.py`
- `src/segmentation/model.py`
- `src/segmentation/preprocess.py`
- `src/segmentation/predict.py`
- `src/segmentation/config.yaml`

**Dependencies:** 新增 `segmentation-models-pytorch>=0.3.3`, `opencv-python-headless>=4.10`, `cairosvg>=2.7`, `safetensors>=0.4` 到 pyproject.toml

**Verification:** 單元測試 — 用合成图像驗證 mask 輸出 shape (512,512) 同 dtype uint8

---

### Task 2: 向量幾何提取
建立多邊形提取 pipeline：
- `src/segmentation/extract_polygons.py` — mask_to_polygons(), PolygonExtractor class
- 算法：Morphological Closing (3×3) → findContours(RETR_CCOMP) → approxPolyDP(ε=1.5) → 過濾面積<30px²

**Files created:**
- `src/segmentation/extract_polygons.py`

**Dependencies:** Task 1 的 labels.py

**Verification:** 用合成方形 mask 驗證 polygon 提取，確認 outer ring + holes 正確

---

### Task 3: FastAPI 分割端點
新增 API 端點：
- `POST /api/segment` — 接收 floor_plan_id，執行分割 pipeline，返回 polygon JSON
- `GET /api/segment/{id}` — 獲取已保存嘅分割結果

**Files modified:**
- `src/api/main.py` — 新增 2 個端點

**Dependencies:** Task 1 + Task 2

**Verification:** curl 測試端點，確認返回正確 JSON 格式

---

### Task 4: 前端 3D 擠出引擎
建立 polygon-to-3D 轉換：
- `frontend/src/engine/segmentation-to-3d.ts` — 將 polygon JSON 轉為 Three.js Group
- `frontend/src/engine/extrude-helpers.ts` — buildShape(), buildExtrudedMesh()
- `frontend/src/engine/rise-animation.ts` — 從 2D 平面升起嘅動畫系統

**高度定義：**
- Wall: 2.8m, 白色不透明
- Door: 2.1m, 白色不透明
- Window: 0.16–0.45m, 半透明玻璃

**Files created:**
- `frontend/src/engine/segmentation-to-3d.ts`
- `frontend/src/engine/extrude-helpers.ts`
- `frontend/src/engine/rise-animation.ts`

**Dependencies:** 無（純前端）

**Verification:** 用 fixture polygon 驗證 3D 幾何生成

---

### Task 5: 前端整合頁面
建立新嘅分割視覺化頁面：
- `frontend/src/app/segment-viewer/page.tsx` — 上傳平面圖 → 分割 → 3D 查看
- 整合 API 調用 + 3D 渲染

**Files created:**
- `frontend/src/app/segment-viewer/page.tsx`

**Dependencies:** Task 3 + Task 4

**Verification:** 端到端測試 — 上傳 PNG → 看到 3D 模型

---

### Task 6: 數據庫 Migration
新增欄位到 floor_plans 表：
- `segmentation_result` TEXT — JSON polygon 結果
- `segmentation_model` TEXT — 模型名稱
- `segmented_at` TEXT — 時間戳

**Files modified:**
- `src/database/models.py` — 新增 3 個欄位
- `src/database/db.py` — 自動 migration 邏輯

**Dependencies:** 無

**Verification:** SQLite 查詢確認新欄位存在
