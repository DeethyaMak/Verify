import os

# app.config reads this at import time; tests never call the real LLM.
os.environ.setdefault("OPENROUTER_API_KEY", "test-key")

# Tests never touch a real database, whatever is in a developer's .env (load_dotenv keeps existing values).
os.environ["SAVE_ANALYSES"] = "false"
os.environ["SUPABASE_URL"] = ""
os.environ["SUPABASE_SERVICE_ROLE_KEY"] = ""
os.environ["SUPABASE_ANON_KEY"] = ""
