import logging

from telegram.ext import (
    Application,
    CommandHandler,
    MessageHandler,
    filters,
)

from .config import Config
from .handlers import addkey, ask, edit, help_cmd, removekey, rotatekey, run, start, status

logging.basicConfig(
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    level=logging.INFO,
)
logger = logging.getLogger(__name__)


class TelegramBot:
    def __init__(self, config: Config):
        self.config = config
        self.app = Application.builder().token(config.telegram_token).build()
        self._setup_handlers()

    def _setup_handlers(self) -> None:
        self.app.bot_data["config"] = self.config

        self.app.add_handler(CommandHandler("start", start))
        self.app.add_handler(CommandHandler("help", help_cmd))
        self.app.add_handler(CommandHandler("status", status))
        self.app.add_handler(CommandHandler("ask", ask))
        self.app.add_handler(CommandHandler("edit", edit))
        self.app.add_handler(CommandHandler("run", run))
        self.app.add_handler(CommandHandler("addkey", addkey))
        self.app.add_handler(CommandHandler("removekey", removekey))
        self.app.add_handler(CommandHandler("rotatekey", rotatekey))

        self.app.add_handler(
            MessageHandler(filters.TEXT & ~filters.COMMAND, self._handle_message)
        )

    async def _handle_message(self, update, context) -> None:
        config = context.bot_data["config"]
        if update.effective_user.id != config.allowed_user_id:
            return
        text = update.message.text
        await update.message.reply_text(
            "Unknown command. Use /help to see available commands."
        )

    def run(self) -> None:
        logger.info("Starting bot...")
        self.app.run_polling(allowed_updates=["message"])


def main() -> None:
    config = Config.from_env()
    bot = TelegramBot(config)
    bot.run()
