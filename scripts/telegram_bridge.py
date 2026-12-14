#!/usr/bin/env python3
"""
Telegram ↔ OpenCode Bridge v2
Uses OpenCode HTTP API (opencode serve) + python-telegram-bot.
"""

import asyncio
import json
import logging
import os
import signal
import subprocess
import sys
import time
from pathlib import Path
from typing import Optional

import httpx
from telegram import Update
from telegram.ext import (
    Application,
    CommandHandler,
    ContextTypes,
    MessageHandler,
    filters,
)

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------

CONFIG_PATH = Path(__file__).parent / "telegram_config.json"

logging.basicConfig(
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    level=logging.INFO,
)
logger = logging.getLogger("tg_bridge")


def load_config() -> dict:
    if not CONFIG_PATH.exists():
        logger.error(f"Config not found: {CONFIG_PATH}")
        sys.exit(1)
    with open(CONFIG_PATH) as f:
        return json.load(f)


CFG = load_config()
OPENCODE_URL = CFG.get("opencode_url", "http://127.0.0.1:4096")

# Resolve opencode_dir relative to project root (parent of scripts/)
_opencode_dir = CFG.get("opencode_dir", ".")
if not os.path.isabs(_opencode_dir):
    _opencode_dir = str(Path(__file__).parent.parent / _opencode_dir)
CFG["opencode_dir"] = os.path.abspath(_opencode_dir)

# Session tracking: telegram_user_id -> opencode_session_id
SESSIONS: dict[int, str] = {}

# Track the main session for the current project
MAIN_SESSION: Optional[str] = None

# Process handle for opencode serve
OPENCODE_PROCESS: Optional[subprocess.Popen] = None

# ---------------------------------------------------------------------------
# OpenCode Server Management
# ---------------------------------------------------------------------------


def start_opencode_server() -> bool:
    """Start opencode serve in background if not already running."""
    global OPENCODE_PROCESS

    # Check if already running
    if is_opencode_running():
        logger.info("OpenCode server already running")
        return True

    opencode_dir = CFG.get("opencode_dir", "/workspace/House")
    port = int(OPENCODE_URL.rsplit(":", 1)[-1])

    logger.info(f"Starting opencode serve on port {port}...")

    try:
        OPENCODE_PROCESS = subprocess.Popen(
            ["opencode", "serve", "--port", str(port), "--hostname", "127.0.0.1"],
            cwd=opencode_dir,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            env={**os.environ, "TERM": "dumb"},
        )

        # Wait for server to start
        for i in range(20):
            time.sleep(1)
            if is_opencode_running():
                logger.info("OpenCode server started successfully")
                return True
            if OPENCODE_PROCESS and OPENCODE_PROCESS.poll() is not None:
                stderr = OPENCODE_PROCESS.stderr.read().decode() if OPENCODE_PROCESS.stderr else ""
                logger.error(f"OpenCode server exited: {stderr[:500]}")
                return False

        logger.error("OpenCode server failed to start within 20s")
        return False

    except FileNotFoundError:
        logger.error("opencode binary not found. Is opencode installed?")
        return False
    except Exception as e:
        logger.error(f"Failed to start OpenCode: {e}")
        return False


def is_opencode_running() -> bool:
    """Check if OpenCode server is reachable."""
    try:
        r = httpx.get(f"{OPENCODE_URL}/session", timeout=3)
        return r.status_code == 200
    except Exception:
        return False


def stop_opencode_server():
    """Stop the OpenCode server."""
    global OPENCODE_PROCESS
    if OPENCODE_PROCESS:
        OPENCODE_PROCESS.terminate()
        try:
            OPENCODE_PROCESS.wait(timeout=5)
        except subprocess.TimeoutExpired:
            OPENCODE_PROCESS.kill()
        OPENCODE_PROCESS = None
        logger.info("OpenCode server stopped")


# ---------------------------------------------------------------------------
# OpenCode HTTP API helpers
# ---------------------------------------------------------------------------


def create_session(title: str = "Telegram") -> Optional[str]:
    """Create a new OpenCode session, return session ID."""
    try:
        r = httpx.post(
            f"{OPENCODE_URL}/session",
            json={"title": title},
            timeout=10,
        )
        if r.status_code == 200:
            data = r.json()
            session_id = data.get("id")
            logger.info(f"Created session: {session_id}")
            return session_id
    except Exception as e:
        logger.error(f"Failed to create session: {e}")
    return None


def send_prompt(session_id: str, message: str, timeout: int = 600) -> Optional[dict]:
    """Send a prompt to OpenCode and wait for the full response.

    Uses synchronous prompt endpoint which blocks until the response is complete.
    Returns the last assistant message.
    """
    try:
        r = httpx.post(
            f"{OPENCODE_URL}/session/{session_id}/message",
            json={
                "parts": [{"type": "text", "text": message}],
            },
            timeout=timeout,
        )
        if r.status_code == 200:
            data = r.json()
            # Extract assistant message from the response
            messages = data if isinstance(data, list) else data.get("messages", [data])
            for msg in reversed(messages):
                if msg.get("role") == "assistant":
                    parts = msg.get("parts", [])
                    texts = []
                    for part in parts:
                        if isinstance(part, dict) and part.get("type") == "text":
                            texts.append(part.get("text", ""))
                        elif isinstance(part, str):
                            texts.append(part)
                    if texts:
                        return {
                            "ok": True,
                            "response": "\n".join(texts),
                            "session_id": session_id,
                        }
            # No assistant message found, return raw
            return {"ok": True, "response": json.dumps(data, indent=2)[:4000], "session_id": session_id}
        else:
            return {"ok": False, "error": f"API error {r.status_code}: {r.text[:200]}"}
    except httpx.TimeoutException:
        return {"ok": False, "error": f"⏰ Timed out after {timeout}s. Task may still be running."}
    except Exception as e:
        return {"ok": False, "error": f"Request failed: {e}"}


def send_prompt_async(session_id: str, message: str) -> bool:
    """Send a prompt asynchronously (fire-and-forget). Use poll_for_response to get result."""
    try:
        r = httpx.post(
            f"{OPENCODE_URL}/session/{session_id}/prompt_async",
            json={
                "parts": [{"type": "text", "text": message}],
            },
            timeout=30,
        )
        return r.status_code in (200, 204)
    except Exception as e:
        logger.error(f"Async prompt failed: {e}")
        return False


def poll_for_response(session_id: str, timeout: int = 600, interval: float = 2.0) -> Optional[str]:
    """Poll session status until idle, then get the last message."""
    start_time = time.time()

    while time.time() - start_time < timeout:
        try:
            # Check session status
            r = httpx.get(f"{OPENCODE_URL}/session/{session_id}/message", timeout=10)
            if r.status_code == 200:
                messages = r.json()
                if isinstance(messages, list) and messages:
                    last_msg = messages[-1]
                    if last_msg.get("role") == "assistant":
                        parts = last_msg.get("parts", [])
                        texts = []
                        for part in parts:
                            if isinstance(part, dict) and part.get("type") == "text":
                                texts.append(part.get("text", ""))
                        if texts:
                            return "\n".join(texts)
        except Exception:
            pass
        time.sleep(interval)

    return None


def list_sessions(limit: int = 5) -> list[dict]:
    """List recent sessions."""
    try:
        r = httpx.get(f"{OPENCODE_URL}/session", timeout=10)
        if r.status_code == 200:
            sessions = r.json()
            return sessions[:limit] if isinstance(sessions, list) else []
    except Exception:
        pass
    return []


# ---------------------------------------------------------------------------
# Telegram message handling
# ---------------------------------------------------------------------------


async def send_long_message(
    context: ContextTypes.DEFAULT_TYPE,
    chat_id: int,
    text: str,
    reply_to: Optional[int] = None,
):
    """Split and send long messages."""
    max_len = 4000
    parts = []
    while text:
        if len(text) <= max_len:
            parts.append(text)
            break
        split_at = text.rfind("\n", 0, max_len)
        if split_at == -1:
            split_at = max_len
        parts.append(text[:split_at])
        text = text[split_at:].lstrip("\n")

    for i, part in enumerate(parts):
        kwargs = {}
        if i == 0 and reply_to:
            kwargs["reply_to_message_id"] = reply_to
        try:
            await context.bot.send_message(chat_id=chat_id, text=part, **kwargs)
        except Exception as e:
            logger.error(f"Failed to send message: {e}")
        if len(parts) > 1 and i < len(parts) - 1:
            await asyncio.sleep(0.3)


def is_allowed(update: Update) -> bool:
    user_id = update.effective_user.id if update.effective_user else None
    return user_id in CFG.get("allowed_user_ids", [])


# ---------------------------------------------------------------------------
# Command handlers
# ---------------------------------------------------------------------------


async def cmd_start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle /start — create session and connect."""
    if not is_allowed(update):
        await update.message.reply_text("⛔ Unauthorized.")
        return

    user_id = update.effective_user.id
    status_msg = await update.message.reply_text("🔄 Connecting to OpenCode...")

    # Ensure server is running
    if not is_opencode_running():
        await status_msg.edit_text("🔄 Starting OpenCode server...")
        loop = asyncio.get_event_loop()
        ok = await loop.run_in_executor(None, start_opencode_server)
        if not ok:
            await status_msg.edit_text("❌ Failed to start OpenCode server. Check logs.")
            return

    # Create session
    loop = asyncio.get_event_loop()
    session_id = await loop.run_in_executor(None, create_session)

    if session_id:
        SESSIONS[user_id] = session_id
        await status_msg.edit_text(
            f"✅ Connected!\n"
            f"Session: `{session_id[:16]}...`\n\n"
            f"Send any message to interact with OpenCode.",
            parse_mode="Markdown",
        )
    else:
        await status_msg.edit_text(
            "❌ Failed to create session. Server may be busy.\n"
            "Try /status to check server health."
        )


async def cmd_status(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle /status — show connection status."""
    if not is_allowed(update):
        await update.message.reply_text("⛔ Unauthorized.")
        return

    user_id = update.effective_user.id
    session_id = SESSIONS.get(user_id)
    running = is_opencode_running()

    status = "🟢 Running" if running else "🔴 Stopped"
    session_info = f"`{session_id[:16]}...`" if session_id else "None"

    await update.message.reply_text(
        f"📡 **Status**\n\n"
        f"Server: {status}\n"
        f"URL: `{OPENCODE_URL}`\n"
        f"Session: {session_info}\n\n"
        f"Use /opencode_start to restart server.\n"
        f"Use /new for a new session.",
        parse_mode="Markdown",
    )


async def cmd_new(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle /new — create a new session."""
    if not is_allowed(update):
        await update.message.reply_text("⛔ Unauthorized.")
        return

    user_id = update.effective_user.id
    status_msg = await update.message.reply_text("🔄 Creating new session...")

    loop = asyncio.get_event_loop()
    session_id = await loop.run_in_executor(None, create_session)

    if session_id:
        SESSIONS[user_id] = session_id
        await status_msg.edit_text(
            f"🆕 New session: `{session_id[:16]}...`",
            parse_mode="Markdown",
        )
    else:
        await status_msg.edit_text("❌ Failed to create session.")


async def cmd_sessions(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle /sessions — list recent sessions."""
    if not is_allowed(update):
        await update.message.reply_text("⛔ Unauthorized.")
        return

    loop = asyncio.get_event_loop()
    sessions = await loop.run_in_executor(None, lambda: list_sessions(10))

    if not sessions:
        await update.message.reply_text("No sessions found.")
        return

    lines = ["📋 **Recent Sessions**\n"]
    for s in sessions[:10]:
        sid = s.get("id", "?")[:12]
        title = s.get("title", "Untitled")
        agent = s.get("agent", "?")
        lines.append(f"• `{sid}...` — {title} ({agent})")

    await update.message.reply_text("\n".join(lines), parse_mode="Markdown")


async def cmd_opencode_start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle /opencode_start — start OpenCode server."""
    if not is_allowed(update):
        await update.message.reply_text("⛔ Unauthorized.")
        return

    if is_opencode_running():
        await update.message.reply_text("✅ OpenCode server is already running.")
        return

    status_msg = await update.message.reply_text("🔄 Starting OpenCode server...")
    loop = asyncio.get_event_loop()
    ok = await loop.run_in_executor(None, start_opencode_server)

    if ok:
        await status_msg.edit_text("✅ OpenCode server started!")
    else:
        await status_msg.edit_text("❌ Failed to start OpenCode server.")


async def cmd_opencode_stop(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle /opencode_stop — stop OpenCode server."""
    if not is_allowed(update):
        await update.message.reply_text("⛔ Unauthorized.")
        return

    stop_opencode_server()
    await update.message.reply_text("🛑 OpenCode server stopped.")


async def cmd_help(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle /help — show available commands."""
    if not is_allowed(update):
        await update.message.reply_text("⛔ Unauthorized.")
        return

    await update.message.reply_text(
        "🤖 **OpenCode Telegram Bot**\n\n"
        "**Commands:**\n"
        "/start — Connect and create session\n"
        "/status — Server and session info\n"
        "/new — Create a new session\n"
        "/sessions — List recent sessions\n"
        "/opencode_start — Start OpenCode server\n"
        "/opencode_stop — Stop OpenCode server\n"
        "/help — Show this help\n\n"
        "**Usage:**\n"
        "Any other message is sent to OpenCode as a prompt.\n"
        "Examples:\n"
        "• `ls -la`\n"
        "• `git status`\n"
        "• `uv run python -m src.scrapers.seed_data --update`\n"
        "• What's in the database?",
        parse_mode="Markdown",
    )


async def handle_message(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle regular messages — forward to OpenCode."""
    if not is_allowed(update):
        await update.message.reply_text("⛔ Unauthorized.")
        return

    user_id = update.effective_user.id
    chat_id = update.effective_chat.id
    message_text = update.message.text

    if not message_text or not message_text.strip():
        return

    # Get or create session
    session_id = SESSIONS.get(user_id)
    if not session_id:
        # Auto-create session
        status_msg = await update.message.reply_text("🔄 No active session. Creating one...")
        loop = asyncio.get_event_loop()
        session_id = await loop.run_in_executor(None, create_session)
        if not session_id:
            await status_msg.edit_text("❌ Failed to create session. Use /start first.")
            return
        SESSIONS[user_id] = session_id
        await status_msg.edit_text("⏳ Processing...")

    # Check server
    if not is_opencode_running():
        await update.message.reply_text("❌ OpenCode server is not running. Use /opencode_start")
        return

    # Send to OpenCode (blocking wait)
    status_msg = await update.message.reply_text("⏳ Processing...")

    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(
        None, lambda: send_prompt(session_id, message_text, timeout=CFG.get("timeout_seconds", 600))
    )

    if result and result.get("ok"):
        response = result["response"]
        try:
            await status_msg.edit_text(response)
        except Exception:
            # Message too long or markdown failed, send as new
            try:
                await status_msg.delete()
            except Exception:
                pass
            await send_long_message(context, chat_id, response)
    else:
        error = result.get("error", "Unknown error") if result else "No response"
        await status_msg.edit_text(f"❌ {error}")


async def handle_non_text(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle non-text messages."""
    if not is_allowed(update):
        return
    await update.message.reply_text(
        "📎 Only text messages are currently supported."
    )


async def error_handler(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handle errors."""
    logger.error(f"Error: {context.error}", exc_info=context.error)
    if update and update.effective_chat:
        try:
            await context.bot.send_message(
                chat_id=update.effective_chat.id,
                text=f"❌ Error: {context.error}",
            )
        except Exception:
            pass


# ---------------------------------------------------------------------------
# Cleanup on exit
# ---------------------------------------------------------------------------


def cleanup(signum, frame):
    logger.info("Shutting down...")
    stop_opencode_server()
    sys.exit(0)


signal.signal(signal.SIGINT, cleanup)
signal.signal(signal.SIGTERM, cleanup)


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------


def main():
    token = CFG.get("telegram_token", "")
    if not token or token == "YOUR_BOT_TOKEN_HERE":
        logger.error(
            "Please set your Telegram bot token in telegram_config.json.\n"
            "Get one from @BotFather on Telegram."
        )
        sys.exit(1)

    allowed = CFG.get("allowed_user_ids", [])
    if not allowed:
        logger.warning("No allowed_user_ids in config! Bot will reject all messages.")

    logger.info(f"Starting Telegram bridge. Allowed users: {allowed}")
    logger.info(f"OpenCode URL: {OPENCODE_URL}")

    # Start OpenCode server if auto_start is enabled
    if CFG.get("auto_start_opencode", True):
        logger.info("Auto-starting OpenCode server...")
        if not start_opencode_server():
            logger.warning("Failed to auto-start OpenCode server. Use /opencode_start in Telegram.")

    app = Application.builder().token(token).build()

    # Register handlers
    app.add_handler(CommandHandler("start", cmd_start))
    app.add_handler(CommandHandler("status", cmd_status))
    app.add_handler(CommandHandler("new", cmd_new))
    app.add_handler(CommandHandler("sessions", cmd_sessions))
    app.add_handler(CommandHandler("opencode_start", cmd_opencode_start))
    app.add_handler(CommandHandler("opencode_stop", cmd_opencode_stop))
    app.add_handler(CommandHandler("help", cmd_help))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, handle_message))
    app.add_handler(MessageHandler(~filters.TEXT & ~filters.COMMAND, handle_non_text))
    app.add_error_handler(error_handler)

    # Start polling
    logger.info("Bot started. Listening for messages...")
    app.run_polling(drop_pending_updates=True)


if __name__ == "__main__":
    main()
