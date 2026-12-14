# Floor Plan Analysis Service

Ollama + LLaVA 7B — 下載 28Hse 平面圖 → AI 分析朝向、房型。

## 啟動

```bat
start.bat
```

## API Endpoints

| Endpoint | Method | 說明 |
|----------|--------|------|
| `/health` | GET | 檢查 Ollama 狀態 |
| `/analyze` | POST | 上傳圖片分析 |
| `/analyze-url` | POST | 用 URL 分析 |
| `/floor-plans/{28hse_id}` | GET | 抓取屋苑平面圖 URL |
| `/scrape-and-analyze/{28hse_id}` | POST | 抓取 + 分析全部平面圖 |

## 使用例子

```powershell
# 健康檢查
curl http://localhost:8080/health

# 抓取嘉匯 (28Hse ID: 22114) 所有平面圖
curl http://localhost:8080/floor-plans/22114

# 抓取 + AI 分析全部
curl -X POST http://localhost:8080/scrape-and-analyze/22114

# 分析單張圖片
curl -X POST http://localhost:8080/analyze -F "file=@floor_plan.jpg"

# 用 URL 分析
curl -X POST "http://localhost:8080/analyze-url?image_url=https://i1.28hse.com/..._large.jpg"
```

## 回傳格式

```json
{
  "success": true,
  "analysis": {
    "compass_direction": "南",
    "rooms": ["客廳", "主人房", "睡房", "廚房", "廁所"],
    "has_balcony": true,
    "overall_orientation": "南",
    "compass_found": true
  }
}
```

## 常用 28Hse 屋苑 ID

| 屋苑 | 28Hse ID |
|------|----------|
| 嘉匯 | 22114 |
| 柏景灣 | 22051 |
| 海濱南岸 | 22179 |
| 奧運站各期 | 11046, 11047, 11048... |
