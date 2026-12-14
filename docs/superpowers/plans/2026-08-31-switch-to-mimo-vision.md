# Switch Floor Plan Analysis to MiMo V2.5 Vision Model

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace local Ollama LLaVA 7B with OpenCode Zen MiMo V2.5 Free for floor plan image analysis, improving accuracy and eliminating need for local GPU.

**Architecture:** Replace the Ollama API calls with OpenCode Zen API calls. Zen uses an OpenAI-compatible API format at `https://opencode.ai/zen`. The model `mimo-v2.5-free` is free and requires no API key.

**Tech Stack:** Python, httpx (already used), OpenCode Zen API (OpenAI-compatible)

**Spec:** User confirmed MiMo produces much better results than LLaVA for floor plan analysis

---

## Current State

- **Model:** `llava:7b` (local Ollama, requires GPU)
- **API:** Ollama `/api/generate` endpoint
- **Image format:** Raw base64 string in `"images": [b64]`
- **Location:** `agents/floor_plan_agent.py` lines 72-99, 332-359

## Target State

- **Model:** `mimo-v2.5-free` (cloud, free, no API key)
- **API:** OpenCode Zen `/v1/chat/completions` (OpenAI-compatible)
- **Image format:** `data:image/png;base64,{b64}` in content array
- **Location:** Same file, updated functions

---

### Task 1: Update Model Configuration

**Files:**
- Modify: `agents/floor_plan_agent.py:96-99`

**Interfaces:**
- Produces: `ZEN_URL`, `MODEL` constants used by `_call_ollama`

- [ ] **Step 1: Replace Ollama config with Zen config**

```python
# Old:
OLLAMA_URL = os.getenv("OLLAMA_URL") or find_ollama() or start_ollama()
MODEL = "llava:7b"

# New:
ZEN_URL = os.getenv("ZEN_URL", "https://opencode.ai/zen")
MODEL = os.getenv("ZEN_MODEL", "mimo-v2.5-free")
```

- [ ] **Step 2: Verify no other references to OLLAMA_URL**

Run: `grep -n "OLLAMA_URL" agents/floor_plan_agent.py`
Expected: Only the removed line and `find_ollama`/`start_ollama` functions (to be removed)

---

### Task 2: Replace _call_ollama with _call_zen

**Files:**
- Modify: `agents/floor_plan_agent.py:332-359`

**Interfaces:**
- Consumes: `ZEN_URL`, `MODEL` from Task 1
- Produces: `_call_zen(image_b64, prompt, max_tokens)` function used by `analyze_single_unit` and `analyze_multi_unit`

- [ ] **Step 1: Write new _call_zen function**

```python
def _call_zen(image_b64: str, prompt: str, max_tokens: int = 600) -> str | None:
    """Call OpenCode Zen API with an image and prompt, return raw text response."""
    if not ZEN_URL:
        print("[floor_plan] ERROR: No Zen endpoint available")
        return None

    payload = {
        "model": MODEL,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{image_b64}"}},
                ],
            }
        ],
        "max_tokens": max_tokens,
        "temperature": 0.1,
    }

    t0 = time.time()
    try:
        resp = httpx.post(f"{ZEN_URL}/v1/chat/completions", json=payload, timeout=180)
        resp.raise_for_status()
        elapsed = time.time() - t0
        raw = resp.json()["choices"][0]["message"]["content"].strip()
        print(f"[floor_plan] Zen responded in {elapsed:.0f}s, {len(raw)} chars")
        return raw
    except httpx.TimeoutException:
        print("[floor_plan] Zen timed out (180s)")
        return None
    except Exception as e:
        print(f"[floor_plan] Zen error: {e}")
        return None
```

- [ ] **Step 2: Update callers to use _call_zen**

Replace all `_call_ollama(` calls with `_call_zen(`:
- Line 393: `analyze_single_unit`
- Line 440: `analyze_multi_unit`

- [ ] **Step 3: Remove old _call_ollama function**

Delete lines 332-359 (the old `_call_ollama` function)

---

### Task 3: Remove Ollama Auto-Start Logic

**Files:**
- Modify: `agents/floor_plan_agent.py:72-94`

**Interfaces:**
- Removes: `find_ollama()`, `start_ollama()` functions
- Removes: Auto-start Ollama subprocess logic

- [ ] **Step 1: Remove find_ollama and start_ollama functions**

Delete lines 72-94 (both functions)

- [ ] **Step 2: Update run() function to remove Ollama auto-start**

In `run()` (~line 1065-1070) and `run_combined()` (~line 1385-1392), remove:
```python
# Old:
global OLLAMA_URL
if not OLLAMA_URL:
    OLLAMA_URL = find_ollama() or start_ollama()
if not OLLAMA_URL:
    print("ERROR: Cannot find or start Ollama. Aborting.")
    return {"analyzed": 0, "errors": 1, "skipped": 0}
print(f"Ollama: {OLLAMA_URL}")

# New:
print(f"Model: {MODEL} via {ZEN_URL}")
```

- [ ] **Step 3: Update top-level docstring**

Change line 9 from "Uses Ollama + LLaVA for vision analysis" to "Uses OpenCode Zen MiMo V2.5 for vision analysis"

---

### Task 4: Test the Integration

**Files:**
- Test: Run floor_plan_agent on a single estate

- [ ] **Step 1: Run floor plan analysis on one estate**

```bash
UV_PROJECT_ENVIRONMENT=/workspace/House/.venv-linux uv run python agents/floor_plan_agent.py --source centanet --max 2 --force 204
```

Expected: Agent completes without errors, prints "Zen responded in Xs"

- [ ] **Step 2: Verify database records are updated**

```bash
UV_PROJECT_ENVIRONMENT=/workspace/House/.venv-linux uv run python -c "
from src.database.db import SessionLocal
from src.database.models import FloorPlan
db = SessionLocal()
fps = db.query(FloorPlan).filter(FloorPlan.estate_id == 204).limit(5).all()
for fp in fps:
    print(f'{fp.block}/{fp.flat}: {fp.matched_centanet_type} — analyzed at {fp.analyzed_at}')
db.close()
"
```

Expected: Floor plans show recent analysis timestamp

---

### Task 5: Update AGENTS.md Documentation

**Files:**
- Modify: `AGENTS.md`

- [ ] **Step 1: Update vision model references**

Change all references from "Ollama + LLaVA 7B" to "OpenCode Zen MiMo V2.5 Free"

- [ ] **Step 2: Update floor plan analysis section**

Update the commands and description to reflect Zen API usage

---

## Rollback Plan

If MiMo produces worse results:
1. Revert `ZEN_URL`/`MODEL` back to `OLLAMA_URL`/`llava:7b`
2. Restore `_call_ollama` function
3. Re-enable Ollama auto-start logic

## Notes

- Zen API is free with `mimo-v2.5-free` model
- No API key required for free tier
- Image format uses OpenAI-compatible `image_url` with data URI
- Timeout set to 180s (same as before) for large images
- Temperature 0.1 for deterministic output (same as before)
