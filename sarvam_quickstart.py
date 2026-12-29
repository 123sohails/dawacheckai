import os
import sys
from pathlib import Path
from sarvamai import SarvamAI


def load_dotenv_file(env_path: Path = Path(".env")) -> None:
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def main() -> None:
    load_dotenv_file()
    api_key = os.environ.get("SARVAM_API_KEY", "").strip()
    if not api_key:
        print("SARVAM_API_KEY is not set in .env or environment.", file=sys.stderr)
        sys.exit(1)

    client = SarvamAI(api_subscription_key=api_key)
    response = client.chat.completions(
        model="sarvam-105b-conversations",
        messages=[
            {"role": "user", "content": "Hello! In one short sentence, how can you help elderly patients understand their medicines?"}
        ],
        max_tokens=100,
    )
    print(response.choices[0].message.content)


if __name__ == "__main__":
    main()
