import os

from dotenv import load_dotenv

load_dotenv()

OPENROUTER_API_KEY = os.environ["OPENROUTER_API_KEY"]
MODEL_NAME = os.environ.get("MODEL_NAME", "openai/gpt-4o-mini")
