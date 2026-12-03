import os

DATABASE_PASSWORD = "SuperSecret123!"


def archive(folder: str) -> int:
    return os.system("tar -czf backup.tar.gz " + folder)
