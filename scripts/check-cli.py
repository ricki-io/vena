"""Exercise the CLI against a fresh standalone project, using the real compiler."""
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time

CLI = Path(__file__).resolve().parents[1] / "bin" / "vena"


def wait_for(process, logs, predicate, timeout=180):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline and process.poll() is None:
        if predicate():
            return
        time.sleep(0.2)
    raise AssertionError(logs.read_text())


def health(port):
    client = HTTPConnection("127.0.0.1", port, timeout=2)
    try:
        client.request("GET", "/v1/health")
        response = client.getresponse()
        assert response.status == 200
        return json.loads(response.read())
    except OSError:
        return None
    finally:
        client.close()


def reload_test(project, cli):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    source = project / "app" / "main.blood"
    original = source.read_text()
    logs = project / "server.log"
    expected = {"service": project.name, "status": "ok"}
    with logs.open("w") as stream:
        process = subprocess.Popen(
            [cli, "dev", "--port", str(port)], cwd=project, stdout=stream, stderr=stream,
            env={**os.environ, "VENA_PORT": "invalid"})
        try:
            wait_for(process, logs, lambda: health(port) == expected)
            for path in ("/", "/docs", "/docs.js", "/styles.css", "/openapi.json"):
                client = HTTPConnection("127.0.0.1", port, timeout=3)
                try:
                    client.request("GET", path)
                    response = client.getresponse()
                    assert response.status == 200 and response.read(), path
                finally:
                    client.close()
            source.write_text(original + "\nfn unfinished(\n")
            wait_for(process, logs, lambda: "keeping the running server" in logs.read_text())
            assert health(port) == expected
            source.write_text(original.replace('status: "ok"', 'status: "ready"'))
            wait_for(process, logs, lambda: health(port) == {**expected, "status": "ready"})
        finally:
            process.terminate()
            process.wait(timeout=10)
    assert health(port) is None
    assert not list((project / ".blood").glob("dev-*"))


def main():
    with tempfile.TemporaryDirectory(prefix="vena cli ") as tmp:
        project = Path(tmp) / "books-api"
        cli = project / "bin" / "vena"
        subprocess.run([CLI, "new", project], check=True)
        for args in ([CLI, "new", project], [CLI, "new", "bad name"], [cli, "dev", "--port", "65536"]):
            result = subprocess.run(args, cwd=tmp, capture_output=True, timeout=10)
            assert result.returncode > 0 and b"Traceback" not in result.stderr
        assert not (Path(tmp) / "bad name").exists()
        assert not (project / ".blood").exists()
        for command in ("check", "test", "build"):
            subprocess.run([cli, command], cwd=project / "app", check=True, timeout=180)
        routes = subprocess.check_output([cli, "routes"], cwd=project, timeout=180, text=True)
        assert routes == "public GET /v1/health -> health (200)\n", routes
        server = project / ".blood" / "server"
        assert subprocess.check_output([server, "--routes"], text=True) == routes
        doc = json.loads(subprocess.check_output([cli, "openapi"], cwd=project, timeout=180))
        assert doc["openapi"] == "3.1.0"
        assert doc["paths"]["/v1/health"]["get"]["operationId"] == "health"
        assert "securitySchemes" not in doc["components"]
        assert doc["components"]["schemas"]["Health"]["required"] == ["service", "status"]
        reload_test(project, cli)
    print("Vena CLI passed — scaffold, checks, build, routes, live reload, recovery and shutdown")


if __name__ == "__main__":
    main()
