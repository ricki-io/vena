"""Start a disposable loopback PostgreSQL cluster and exercise the compiled demo."""
import json
import os
import secrets
import socket
import subprocess
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from http.client import HTTPConnection
from pathlib import Path

APP = Path(__file__).resolve().parents[1] / ".blood" / "flags"
HOST = "127.0.0.1"
BASE = "/v1/flags/beta"


@contextmanager
def cluster():
    # Keep both the data and the trusted local socket in a private directory.
    with tempfile.TemporaryDirectory(prefix="vena-", dir="/tmp") as tmp:
        with socket.socket() as sock:
            sock.bind((HOST, 0))
            port = sock.getsockname()[1]
        data = Path(tmp) / "data"
        password = secrets.token_hex(18)
        pwfile = Path(tmp) / "password"
        pwfile.write_text(password)
        env = {k: v for k, v in os.environ.items() if not k.startswith("PG")}
        subprocess.run(["initdb", "-D", data, "-U", "vena", "--no-locale", "-E", "UTF8",
                        "--auth-local=trust", "--auth-host=scram-sha-256", f"--pwfile={pwfile}"],
                       env=env, check=True, stdout=subprocess.DEVNULL)
        ctl = ["pg_ctl", "-D", data, "-w", "-s"]
        subprocess.run(ctl + ["-l", tmp + "/server.log", "-o",
                              f"-h {HOST} -k {tmp} -p {port}", "start"], env=env, check=True)
        try:
            def sql(statement):
                return subprocess.check_output(
                    ["psql", "-XAtq", "-v", "ON_ERROR_STOP=1", "-h", tmp, "-p", str(port),
                     "-U", "vena", "-d", "postgres", "-c", statement], env=env, text=True).strip()

            yield f"postgres://vena:{password}@{HOST}:{port}/postgres?sslmode=disable", sql
        finally:
            subprocess.run(ctl + ["-m", "fast", "stop"], env=env, check=True)


def request(method="GET", path=BASE, expected=200, enabled=None, token="demo-editor"):
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    body = None if enabled is None else json.dumps({"enabled": enabled})
    client = HTTPConnection(HOST, 8080, timeout=5)
    try:
        client.request(method, path, body, headers)
        response = client.getresponse()
        payload = response.read()
        assert response.status == expected, (method, path, response.status, payload)
        assert response.getheader("Cache-Control") == "no-store"
        if expected >= 400:
            assert json.loads(payload)["status"] == expected
            assert b"flag_history" not in payload and b"test_reject" not in payload
        return json.loads(payload)
    finally:
        client.close()


def settings(url):
    return {**os.environ, "VENA_PORT": "8080", "VENA_DATABASE_URL": url, "VENA_EDITOR_KEY": "demo-editor",
            "VENA_READER_KEY": "demo-reader"}


def reject_startup(url):
    result = subprocess.run([APP], env=settings(url), capture_output=True, timeout=8)
    logs = result.stdout + result.stderr
    assert result.returncode > 0 and b"PostgreSQL ready" not in logs
    assert url.encode() not in logs


@contextmanager
def demo(url, applied):
    with tempfile.TemporaryFile() as logs:
        process = subprocess.Popen([APP], env=settings(url), stderr=logs)
        try:
            for _ in range(150):
                if process.poll() is not None:
                    logs.seek(0)
                    raise RuntimeError(logs.read().decode().replace(url, "<database>"))
                try:
                    with socket.create_connection((HOST, 8080), timeout=1):
                        break
                except ConnectionRefusedError:
                    time.sleep(0.05)
            else:
                raise TimeoutError("demo did not start")
            logs.seek(0)
            output = logs.read().decode()
            assert url not in output
            assert f"applied {applied} migrations" in output, output
            yield
            assert process.poll() is None
        finally:
            if process.poll() is None:
                process.terminate()
            process.wait(timeout=5)


def history():
    return [f["enabled"] for f in request(path=BASE + "/history", token="demo-reader")]


def main():
    with socket.socket() as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind((HOST, 8080))
    reject_startup("invalid-database-url")
    with cluster() as (url, sql):
        # Break the second DDL statement and verify rollback of the first.
        sql("CREATE TABLE flag_history (id INTEGER)")
        reject_startup(url)
        assert sql("SELECT to_regclass('flags') IS NULL") == "t"
        assert sql("SELECT count(*) FROM schema_migrations") == "0"
        sql("DROP TABLE flag_history")
        with demo(url, 2):
            assert request() == {"key": "beta", "enabled": False}
            assert history() == [False]
            request(path="/v1/flags/missing", expected=404)
            request("PUT", "/v1/flags/missing", 404, True)
            request(path="/v1/flags/missing/history", expected=404)
            request("PUT", expected=403, enabled=True, token="demo-reader")
            with ThreadPoolExecutor(max_workers=4) as threads:
                replies = list(threads.map(lambda _: request("PUT", enabled=True), range(4)))
            assert all(flag["enabled"] for flag in replies)
            assert history() == [False, True]
        with demo(url, 0):
            assert request()["enabled"] and history() == [False, True]
            sql("ALTER TABLE flag_history ADD CONSTRAINT test_reject CHECK (enabled) NOT VALID")
            request("PUT", expected=500, enabled=False)
            assert request()["enabled"] and history() == [False, True]
            sql("ALTER TABLE flag_history DROP CONSTRAINT test_reject")
            assert not request("PUT", enabled=False)["enabled"]
            assert history() == [False, True, False]
        assert sql("SELECT count(*) FROM schema_migrations") == "2"
        sql("UPDATE schema_migrations SET checksum = 'changed' WHERE version = 1")
        reject_startup(url)
        assert sql("SELECT count(*) FROM flag_history") == "3"
    print("PostgreSQL passed — migrations, persistence, authorization, duplicate writes and rollback")


if __name__ == "__main__":
    main()
