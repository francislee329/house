# 嘉匯單位分析計劃

## 目標
分析嘉匯所有 64 個 block-level 單位嘅平面圖，提取房間資料（方向、尺寸、位置），存入資料庫，為排序系統做準備。

## 現狀
- 64 個 block-level 單位有平面圖
- 16 個單位有確認坐向（來自中原地產）
- 48 個單位冇確認坐向
- 現有分析數據有錯誤（房間方向唔準確）

## 數據格式

### 資料庫結構（FloorPlan 表擴展）
```sql
-- 現有欄位
id, estate_id, block, flat, image_path, compass_found, compass_direction, 
rooms, overall_orientation, analyzed_at, min_area, max_area, 
bedroom_category, matched_centanet_type

-- 新增欄位（JSON 格式）
room_details JSON  -- 詳細房間資料
```

### room_details JSON 格式
```json
{
  "rooms": [
    {
      "name": "客飯廳",
      "type": "living_dining",
      "position": "bottom",
      "has_window": true,
      "window_side": "bottom",
      "window_facing": "S",
      "width_mm": 2700,
      "length_mm": 5250,
      "area_sqft": 151
    },
    {
      "name": "主人房",
      "type": "master_bedroom",
      "position": "left",
      "has_window": true,
      "window_side": "bottom",
      "window_facing": "S",
      "width_mm": 2450,
      "length_mm": 3375,
      "area_sqft": 90
    },
    {
      "name": "睡房",
      "type": "bedroom",
      "position": "center",
      "has_window": true,
      "window_side": "bottom",
      "window_facing": "S",
      "width_mm": 2050,
      "length_mm": 2400,
      "area_sqft": 53
    },
    {
      "name": "廚房",
      "type": "kitchen",
      "position": "top_right",
      "has_window": false,
      "window_side": null,
      "window_facing": null,
      "width_mm": 650,
      "length_mm": 1000,
      "area_sqft": 7
    },
    {
      "name": "浴室",
      "type": "bathroom",
      "position": "top_left",
      "has_window": false,
      "window_side": null,
      "window_facing": null,
      "width_mm": 1600,
      "length_mm": 2150,
      "area_sqft": 37
    },
    {
      "name": "露台",
      "type": "balcony",
      "position": "bottom_right",
      "has_window": false,
      "window_side": null,
      "window_facing": null,
      "width_mm": 750,
      "length_mm": 450,
      "area_sqft": 4
    }
  ],
  "total_rooms": 6,
  "has_balcony": true,
  "kitchen_type": "open",
  "bathroom_count": 1,
  "total_living_area_sqft": 453
}
```

## 分析流程

### Step 1: 更新 Prompt
修改 `SINGLE_UNIT_PROMPT`，加入：
- 房間尺寸提取（從平面圖嘅數字標註）
- 房間類型分類
- 更準確嘅位置描述

需要提取嘅房間類型：
1. **客飯廳** (LIV.&DIN.) — 主要生活空間
2. **主人房** (M.B.R.) — 主臥室
3. **睡房** (B.R.) — 次臥室
4. **廚房** (KIT. / OPEN KIT.) — 廚房
5. **浴室** (BATH) — 浴室
6. **露台** (BAL.) — 露台

### Step 2: 分析腳本
寫 `scripts/analyze_kaihui_units.py`：
```python
def analyze_all_units():
    # 1. 獲取所有嘉匯 block-level 單位
    # 2. 對於每個單位：
    #    a. 讀取平面圖
    #    b. 用 MiMo 分析
    #    c. 如果有確認坐向，轉換位置到方向
    #    d. 提取房間尺寸
    #    e. 存入資料庫
```

### Step 3: 數據驗證
- 檢查房間尺寸是否合理
- 驗證方向轉換是否正確
- 確保數據格式一致

## 單位分組

### 有確認坐向（16個）
| 座 | 單位 | 坐向 |
|---|------|------|
| 1 | E, F, G | S |
| 2 | B, C | NW |
| 2 | F | SW |
| 3 | C | NW |
| 3 | F | SE |
| 7 | C | SE |
| 7 | D | NW |
| 8 | A, B | NW |
| 8 | C | NE |
| 8 | E | SE |
| 9 | C | N |
| 9 | E | S |

### 冇確認坐向（48個）
- 標記 `compass_confirmed: false`
- 方向標記為 `unknown`
- 仍然提取房間尺寸同位置

## 實施步驟

### Phase 1: 準備工作
1. 更新 `SINGLE_UNIT_PROMPT` 加入尺寸提取
2. 寫 `analyze_kaihui_units.py` 腳本
3. 測試分析 1-2 個單位

### Phase 2: 批量分析
1. 分析所有 64 個單位
2. 存入資料庫 `room_details` 欄位
3. 保持現有 `rooms` 欄位兼容

### Phase 3: 文檔
1. 寫 `docs/unit-analysis-method.md` — 分析方法
2. 寫 `docs/unit-data-format.md` — 數據格式
3. 更新 `AGENTS.md` — 加入分析流程說明

## 預期結果
- 64 個單位有完整房間資料
- 數據格式統一
- 為排序系統提供數據基礎

## 時間估算
- Phase 1: 30 分鐘
- Phase 2: 2-3 小時（每個單位約 2-3 分鐘）
- Phase 3: 30 分鐘
