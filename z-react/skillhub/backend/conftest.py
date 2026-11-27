import os
import secrets
import shutil
import socket
import subprocess
import tempfile
from pathlib import Path


def _find_pg_bin(name: str) -> str | None:
    found = shutil.which(name)
    if found:
        return found
    for root in (
        Path(r"C:\Program Files\PostgreSQL"),
        Path(r"C:\Program Files (x86)\PostgreSQL"),
    ):
        if root.exists():
            matches = sorted(root.glob(f"*/bin/{name}*"), reverse=True)
            if matches:
                return str(matches[0])
    return None


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


_test_directory = None
_server = None
_pg_ctl = None


def _start_isolated_postgres() -> str:
    global _test_directory, _server, _pg_ctl

    if env_url := os.environ.get("TEST_DATABASE_URL"):
        return env_url

    try:
        import pgserver  # type: ignore

        _test_directory = tempfile.TemporaryDirectory(prefix="skillhub-pytest-")
        _server = pgserver.get_server(Path(_test_directory.name))
        return _server.get_uri().replace("postgresql:", "postgresql+psycopg:", 1)
    except ModuleNotFoundError:
        pass

    initdb = _find_pg_bin("initdb")
    pg_ctl = _find_pg_bin("pg_ctl")
    if not initdb or not pg_ctl:
        raise RuntimeError(
            "Neither pgserver nor local PostgreSQL binaries (initdb/pg_ctl) were found. "
            "Set TEST_DATABASE_URL or install PostgreSQL."
        )

    _pg_ctl = pg_ctl
    _test_directory = tempfile.TemporaryDirectory(prefix="skillhub-pytest-", ignore_cleanup_errors=True)
    data_dir = Path(_test_directory.name)
    port = _free_port()
    logfile = data_dir / "postgres.log"

    subprocess.run(
        [initdb, "-D", str(data_dir), "-U", "postgres", "-A", "trust", "--encoding=UTF8", "--no-sync"],
        check=True,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    subprocess.run(
        [
            pg_ctl,
            "-D",
            str(data_dir),
            "-l",
            str(logfile),
            "-o",
            f"-p {port} -h 127.0.0.1 -k {data_dir.as_posix()}",
            "-w",
            "start",
        ],
        check=True,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return f"postgresql+psycopg://postgres@127.0.0.1:{port}/postgres"


# Configure the isolated cluster before application imports create the engine.
os.environ["DATABASE_URL"] = _start_isolated_postgres()
os.environ["JWT_SECRET_KEY"] = secrets.token_hex(32)
for _smtp_var in ("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "MAIL_FROM"):
    os.environ[_smtp_var] = ""


def pytest_sessionstart(session):
    from fastapi_app.main import app  # noqa: F401
    from shared.database import Base, engine

    Base.metadata.create_all(engine)


def pytest_sessionfinish(session, exitstatus):
    from shared.database import engine

    engine.dispose()
    if _server is not None:
        _server.cleanup()
    elif _pg_ctl is not None and _test_directory is not None:
        subprocess.run(
            [_pg_ctl, "-D", _test_directory.name, "-m", "immediate", "stop"],
            check=False,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    if _test_directory is not None:
        _test_directory.cleanup()
