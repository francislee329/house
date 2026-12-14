# 單位分析方法

## 概述
本文檔記錄如何分析嘉匯單位嘅平面圖，提取房間資料（方向、尺寸、位置），並存入資料庫。

## 數據格式

### room_details JSON 結構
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
    }
  ]
}
```

### 房間類型
| 類型 | 中文名 | Centanet 標籤 | 有窗口？ |
|------|--------|--------------|---------|
| `living_dining` | 客飯廳 | LIV.&DIN. | ✓ |
| `master_bedroom` | 主人房 | M.B.R. | ✓ |
| `bedroom` | 睡房 | B.R. | ✓ |
| `kitchen` | 廚房 | KIT. / OPEN KIT. | ✗ |
| `bathroom` | 浴室 | BATH | ✗ |
| `balcony` | 露台 | BAL. | N/A |

### 方向映射
- `position: "bottom"` → 整體坐向（0° offset）
- `position: "right"` → 整體坐向 + 90°（順時針）
- `position: "left"` → 整體坐向 - 90°（逆時針）
- `position: "top"` → 整體坐向 + 180°（通常係走廊側，冇窗口）

## 分析流程

### Step 1: 確認坐向
從中原地產（Centanet）獲取單位坐向作為 ground truth。
確認坐向列表：
- 1座 E/F/G: S
- 2座 B/C: NW, F: SW
- 3座 C: NW, F: SE
- 7座 C: SE, D: NW
- 8座 A/B: NW, C: NE, E: SE
- 9座 C: N, E: S

### Step 2: 分析平面圖
使用 MiMo 視覺模型分析平面圖：
1. 找到入口門（扇形弧線）
2. 找到所有房間（根據標籤）
3. 找到所有窗口（ thin parallel lines）
4. 提取尺寸（數字標註，單位 mm）

### Step 3: 轉換方向
如果冇確認坐向，用以下規則轉換位置到方向：
```
"bottom" → overall_facing
"right" → overall_facing + 90°
"left" → overall_facing - 90°
"top" → overall_facing + 180°
```

### Step 4: 計算面積
```
area_sqft = (width_mm × length_mm) / 92903.04
```

### Step 5: 存入資料庫
更新 `floor_plans` 表：
- `compass_direction`: 確認坐向
- `rooms`: 房間方向列表（JSON）
- `room_details`: 詳細房間資料（JSON）
- `overall_orientation`: 整體坐向

## 批量分析

### 使用腳本
```bash
# 分析所有嘉匯單位
uv run python scripts/analyze_kaihui_units.py

# 分析特定單位
uv run python scripts/analyze_kaihui_units.py --unit 1/E

# 分析特定座
uv run python scripts/analyze_kaihui_units.py --block 1

# 試運行（唔存入資料庫）
uv run python scripts/analyze_kaihui_units.py --dry-run
```

### 注意事項
- Zen API 有免費限額（~$0.30/日）
- 如果限流，等幾分鐘再試
- 可以用 `--dry-run` 先測試

## 數據驗證

### 1座E室 測試案例
```
Compass: S
Rooms: 6
  客飯廳: 2700x5250mm = 151sqft
  主人房: 2450x3375mm = 90sqft
  睡房: 2050x2400mm = 53sqft
  廚房: 650x1000mm = 7sqft
  浴室: 1600x2150mm = 37sqft
  露台: 750x450mm = 4sqft
```

## 錯誤修正

### 之前嘅錯誤
- 1座E室: 客廳=SW, 主人房=NW, 睡房=SE（錯誤）
- 原因：AI 分析位置時冇用確認坐向作為 ground truth

### 正確方法
1. 用確認坐向作為 ground truth
2. 根據位置計算方向（bottom → overall_facing）
3. 不要依賴 AI 直接判斷方向
