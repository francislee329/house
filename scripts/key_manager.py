"""CLI for managing API key rotation."""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from src.utils.key_rotation import rotation


def main():
    parser = argparse.ArgumentParser(description="Manage API key rotation")
    sub = parser.add_subparsers(dest="command")

    add = sub.add_parser("add", help="Add a new API key")
    add.add_argument("key", help="API key")
    add.add_argument("--name", default="", help="Key name")

    remove = sub.add_parser("remove", help="Remove an API key")
    remove.add_argument("key", help="API key to remove")

    sub.add_parser("list", help="List all keys")
    sub.add_parser("current", help="Show current key")
    sub.add_parser("rotate", help="Rotate to next key")

    limited = sub.add_parser("limited", help="Mark a key as rate-limited")
    limited.add_argument("key", help="API key")
    limited.add_argument("--duration", type=int, default=3600, help="Seconds")

    args = parser.parse_args()

    if args.command == "add":
        rotation.add_key(args.key, args.name)
        print(f"Added key: {args.name or args.key[:8] + '...'}")
    elif args.command == "remove":
        rotation.remove_key(args.key)
        print("Key removed")
    elif args.command == "list":
        keys = rotation.list_keys()
        if not keys:
            print("No keys configured")
        for k in keys:
            status = "LIMITED" if k["limited"] else ("disabled" if k["disabled"] else "active")
            print(f"  {k['name']}: {k['key_preview']} [{status}]")
    elif args.command == "current":
        key = rotation.get_current_key()
        if key:
            print(f"Current: {key[:8]}...{key[-4:]}")
        else:
            print("No active key")
    elif args.command == "rotate":
        key = rotation.rotate()
        if key:
            print(f"Rotated to: {key[:8]}...{key[-4:]}")
        else:
            print("No keys available")
    elif args.command == "limited":
        rotation.mark_limited(args.key, args.duration)
        print(f"Key marked as limited for {args.duration}s")
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
