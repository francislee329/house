import os
from dataclasses import dataclass


@dataclass
class Config:
    telegram_token: str
    allowed_user_id: int
    opencode_path: str = "opencode"
    workspace: str = ""
    timeout: int = 120

    @classmethod
    def from_env(cls) -> "Config":
        token = os.environ.get("TELEGRAM_BOT_TOKEN", "")
        user_id = int(os.environ.get("TELEGRAM_ALLOWED_USER_ID", "0"))
        workspace = os.environ.get("TELEGRAM_WORKSPACE", "")
        if not token:
            raise ValueError("TELEGRAM_BOT_TOKEN environment variable is required")
        if not user_id:
            raise ValueError("TELEGRAM_ALLOWED_USER_ID environment variable is required")
        return cls(telegram_token=token, allowed_user_id=user_id, workspace=workspace)
