import asyncio
import os
import shutil
import subprocess
from pathlib import Path

from telegram import Update
from telegram.ext import ContextTypes

from .config import Config
from ..utils.key_rotation import rotation

WORKSPACE = Path(__file__).parent.parent.parent


def find_opencode() -> str:
    path = shutil.which("opencode")
    if path:
        return path
    for p in ["opencode", "opencode.exe", "C:\\opencode\\opencode.exe"]:
        if shutil.which(p):
            return p
    return "opencode"


async def check_auth(update: Update, config: Config) -> bool:
    if update.effective_user.id != config.allowed_user_id:
        await update.message.reply_text("Unauthorized")
        return False
    return True


async def start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    config = context.bot_data["config"]
    if not await check_auth(update, config):
        return
    await update.message.reply_text(
        "OpenCode Telegram Bot\n\n"
        "Commands:\n"
        "/ask <question> - Ask AI a question\n"
        "/edit <file> <content> - Edit a file\n"
        "/run <command> - Run a shell command\n"
        "/status - Check status & API keys\n"
        "/addkey <api_key> [name] - Add API key\n"
        "/removekey <api_key> - Remove API key\n"
        "/rotatekey - Rotate to next key\n"
        "/help - Show this help"
    )


async def help_cmd(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    config = context.bot_data["config"]
    if not await check_auth(update, config):
        return
    await start(update, context)


async def status(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    config = context.bot_data["config"]
    if not await check_auth(update, config):
        return
    keys = rotation.list_keys()
    msg = "Bot is running.\n\nAPI Keys:\n"
    if not keys:
        msg += "  No keys configured\n"
    for k in keys:
        status = "LIMITED" if k["limited"] else ("disabled" if k["disabled"] else "active")
        msg += f"  {k['name']}: {k['key_preview']} [{status}]\n"
    await update.message.reply_text(msg)


async def addkey(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    config = context.bot_data["config"]
    if not await check_auth(update, config):
        return
    if not context.args:
        await update.message.reply_text("Usage: /addkey <api_key> [name]")
        return
    key = context.args[0]
    name = context.args[1] if len(context.args) > 1 else ""
    rotation.add_key(key, name)
    await update.message.reply_text(f"Key added: {name or key[:8] + '...'}")


async def removekey(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    config = context.bot_data["config"]
    if not await check_auth(update, config):
        return
    if not context.args:
        await update.message.reply_text("Usage: /removekey <api_key>")
        return
    rotation.remove_key(context.args[0])
    await update.message.reply_text("Key removed")


async def rotatekey(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    config = context.bot_data["config"]
    if not await check_auth(update, config):
        return
    key = rotation.rotate()
    if key:
        await update.message.reply_text(f"Rotated to: {key[:8]}...{key[-4:]}")
    else:
        await update.message.reply_text("No keys available")


async def ask(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    config = context.bot_data["config"]
    if not await check_auth(update, config):
        return

    if not context.args:
        await update.message.reply_text("Usage: /ask <question>")
        return

    question = " ".join(context.args)
    await update.message.reply_text("Thinking...")

    opencode = find_opencode()
    cwd = str(Path(config.workspace)) if config.workspace else str(WORKSPACE)

    for attempt in range(2):
        api_key = rotation.get_available_key()
        if not api_key:
            await update.message.reply_text("No API keys available")
            return

        env = os.environ.copy()
        env["OPENAI_API_KEY"] = api_key

        try:
            proc = await asyncio.create_subprocess_exec(
                opencode, "run", question,
                cwd=cwd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                env=env,
            )
            stdout, stderr = await asyncio.wait_for(
                proc.communicate(), timeout=config.timeout
            )
            output = stdout.decode().strip() or stderr.decode().strip()

            if "rate" in output.lower() and "limit" in output.lower():
                rotation.mark_limited(api_key)
                if attempt == 0:
                    await update.message.reply_text("Rate limited, rotating key...")
                    continue

            if len(output) > 4000:
                output = output[:4000] + "\n... (truncated)"
            await update.message.reply_text(output or "No output")
            return
        except asyncio.TimeoutError:
            await update.message.reply_text("Command timed out")
            return
        except FileNotFoundError:
            await update.message.reply_text(f"OpenCode not found at: {opencode}")
            return
        except Exception as e:
            await update.message.reply_text(f"Error: {e}")
            return


async def edit(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    config = context.bot_data["config"]
    if not await check_auth(update, config):
        return

    if len(context.args) < 2:
        await update.message.reply_text("Usage: /edit <file> <content>")
        return

    filepath = context.args[0]
    content = " ".join(context.args[1:])
    cwd = str(Path(config.workspace)) if config.workspace else str(WORKSPACE)
    opencode = find_opencode()

    try:
        proc = await asyncio.create_subprocess_exec(
            opencode, "run", f"Edit file {filepath}: {content}",
            cwd=cwd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await asyncio.wait_for(
            proc.communicate(), timeout=config.timeout
        )
        output = stdout.decode().strip() or stderr.decode().strip()
        await update.message.reply_text(output or "Done")
    except asyncio.TimeoutError:
        await update.message.reply_text("Command timed out")
    except Exception as e:
        await update.message.reply_text(f"Error: {e}")


async def run(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    config = context.bot_data["config"]
    if not await check_auth(update, config):
        return

    if not context.args:
        await update.message.reply_text("Usage: /run <command>")
        return

    command = " ".join(context.args)
    cwd = str(Path(config.workspace)) if config.workspace else str(WORKSPACE)
    await update.message.reply_text(f"Running: {command}")

    try:
        proc = await asyncio.create_subprocess_shell(
            command,
            cwd=cwd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await asyncio.wait_for(
            proc.communicate(), timeout=config.timeout
        )
        output = stdout.decode().strip()
        errors = stderr.decode().strip()
        result = output
        if errors:
            result += f"\n\nSTDERR:\n{errors}"
        if len(result) > 4000:
            result = result[:4000] + "\n... (truncated)"
        await update.message.reply_text(result or "No output")
    except asyncio.TimeoutError:
        await update.message.reply_text("Command timed out")
    except Exception as e:
        await update.message.reply_text(f"Error: {e}")
