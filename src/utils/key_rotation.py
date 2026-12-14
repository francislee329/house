"""API Key Rotation for OpenCode.

Manages multiple API keys and rotates between them to avoid rate limits.
"""
import json
import os
import time
from pathlib import Path
from threading import Lock
from typing import Optional


KEYS_FILE = Path(__file__).parent.parent.parent / "data" / "api_keys.json"


class KeyRotation:
    def __init__(self, keys_file: Optional[Path] = None):
        self.keys_file = keys_file or KEYS_FILE
        self._lock = Lock()
        self._state = self._load_state()

    def _load_state(self) -> dict:
        if self.keys_file.exists():
            return json.loads(self.keys_file.read_text())

        env_keys = os.environ.get("OPENCODE_API_KEYS", "")
        keys = []
        if env_keys:
            for i, k in enumerate(env_keys.split(",")):
                k = k.strip()
                if k:
                    keys.append({
                        "key": k,
                        "name": f"key_{i + 1}",
                        "added_at": time.time(),
                        "disabled": False,
                    })

        return {
            "keys": keys,
            "current_index": 0,
            "usage": {},
        }

    def _save_state(self) -> None:
        self.keys_file.parent.mkdir(parents=True, exist_ok=True)
        self.keys_file.write_text(json.dumps(self._state, indent=2))

    def add_key(self, key: str, name: str = "") -> None:
        with self._lock:
            for k in self._state["keys"]:
                if k["key"] == key:
                    return
            self._state["keys"].append({
                "key": key,
                "name": name or f"key_{len(self._state['keys']) + 1}",
                "added_at": time.time(),
                "disabled": False,
            })
            self._save_state()

    def remove_key(self, key: str) -> None:
        with self._lock:
            self._state["keys"] = [k for k in self._state["keys"] if k["key"] != key]
            if self._state["current_index"] >= len(self._state["keys"]):
                self._state["current_index"] = 0
            self._save_state()

    def get_current_key(self) -> Optional[str]:
        with self._lock:
            active_keys = [k for k in self._state["keys"] if not k["disabled"]]
            if not active_keys:
                return None
            idx = self._state["current_index"] % len(active_keys)
            return active_keys[idx]["key"]

    def rotate(self) -> Optional[str]:
        with self._lock:
            active_keys = [k for k in self._state["keys"] if not k["disabled"]]
            if not active_keys:
                return None
            self._state["current_index"] = (self._state["current_index"] + 1) % len(active_keys)
            self._save_state()
            return self.get_current_key()

    def mark_limited(self, key: str, duration: int = 3600) -> None:
        with self._lock:
            self._state["usage"][key] = {
                "limited_at": time.time(),
                "duration": duration,
            }
            self._save_state()
            self.rotate()

    def is_limited(self, key: str) -> bool:
        usage = self._state["usage"].get(key)
        if not usage:
            return False
        elapsed = time.time() - usage["limited_at"]
        return elapsed < usage["duration"]

    def get_available_key(self) -> Optional[str]:
        with self._lock:
            active_keys = [k for k in self._state["keys"] if not k["disabled"]]
            for k in active_keys:
                if not self.is_limited(k["key"]):
                    return k["key"]
            return None

    def list_keys(self) -> list:
        with self._lock:
            return [
                {
                    "name": k["name"],
                    "key_preview": k["key"][:8] + "..." + k["key"][-4:],
                    "disabled": k["disabled"],
                    "limited": self.is_limited(k["key"]),
                }
                for k in self._state["keys"]
            ]

    def disable_key(self, key: str) -> None:
        with self._lock:
            for k in self._state["keys"]:
                if k["key"] == key:
                    k["disabled"] = True
            self._save_state()

    def enable_key(self, key: str) -> None:
        with self._lock:
            for k in self._state["keys"]:
                if k["key"] == key:
                    k["disabled"] = False
            self._save_state()


rotation = KeyRotation()
