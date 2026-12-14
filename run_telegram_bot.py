"""Run the Telegram bot."""
import os
import sys

from src.telegram_bot.bot import main

if __name__ == "__main__":
    if not os.environ.get("TELEGRAM_BOT_TOKEN"):
        print("Set TELEGRAM_BOT_TOKEN environment variable")
        print("Get one from @BotFather on Telegram")
        sys.exit(1)
    if not os.environ.get("TELEGRAM_ALLOWED_USER_ID"):
        print("Set TELEGRAM_ALLOWED_USER_ID environment variable")
        print("Your Telegram user ID (use @userinfobot to find it)")
        sys.exit(1)
    main()
