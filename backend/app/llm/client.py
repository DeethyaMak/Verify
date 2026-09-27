import instructor
from openai import OpenAI

from app.config import OPENROUTER_API_KEY

_client = instructor.from_openai(
    OpenAI(base_url="https://openrouter.ai/api/v1", api_key=OPENROUTER_API_KEY),
    mode=instructor.Mode.JSON,
)


def get_client() -> instructor.Instructor:
    return _client
