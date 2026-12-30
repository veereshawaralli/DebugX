# Hosting DebugX

DebugX is one installation for one operator. The API serves the dashboard and stays on `127.0.0.1:8000`. The worker is the only process that mounts the Docker socket, and it uses that socket to start restricted sibling containers. Give this installation its own machine. The Docker socket is root-equivalent on that host.

The sandbox image runs pytest, Ruff, mypy, and Bandit. It verifies Python repositories whose tools are already in that image. The paid-model path that opens a real draft pull request has not been run. It needs `DEBUGX_API_KEY`, `DEBUGX_MODEL`, and the provider's real per-million token prices before the manual `validate` workflow can be dispatched.

Keep the admin token, database password, provider key, and GitHub token in `.env`. Do not commit that file.

## Local Windows

Requirements: Python 3.12+, Node.js 22+, Git.

From the repository root:

```powershell
py -3.12 start.py
```

The launcher creates `.venv`, installs dependencies, builds the dashboard, writes a token under `.debugx/admin-token` when `DEBUGX_ADMIN_TOKEN` is unset, prints `DebugX: http://localhost:8000`, and opens the dashboard. Leave that terminal open. Ctrl+C stops the API and the worker.

**Run demo** does not need Docker or a model key. A real repair does.

Install Docker Desktop, then build the sandbox image and point both processes at the same database and the target repository:

```powershell
docker build -f Dockerfile.sandbox -t debugx-sandbox:local .
$env:DEBUGX_DB = ".debugx/events.db"
$env:DEBUGX_REPO = "C:\absolute\path\to\your\python\repo"
py -3.12 -m debugx.worker
```

Start the API with the same `DEBUGX_DB` and `DEBUGX_REPO`. `start.py` already does that for the bundled fixture when those variables are unset.

## Dedicated Linux VM

Use a Linux VM with Docker Engine (Hetzner, DigitalOcean, Azure, EC2, or another provider you control). Install Docker Engine and the Compose plugin. Open firewall ports 22, 80, and 443 only. Do not publish port 8000 on a public interface. [compose.yml](../compose.yml) already publishes the API as `127.0.0.1:8000:8000`.

```bash
git clone https://github.com/veereshawaralli/IRONCLAD.git DebugX
cd DebugX
cp .env.example .env
```

Edit `.env`:

- `DEBUGX_ADMIN_TOKEN`: at least 24 random characters.
- `DEBUGX_POSTGRES_PASSWORD`: a strong database password.
- `DEBUGX_API_KEY`, `DEBUGX_MODEL`, `DEBUGX_INPUT_USD_PER_MILLION`, and `DEBUGX_OUTPUT_USD_PER_MILLION` when you want hosted diagnosis. Use the provider's actual prices.
- `DEBUGX_REPO_HOST`: absolute path on the VM of the repository under repair.
- `DEBUGX_SECURE_COOKIE=1` once HTTPS is in front of the API.

Build the sandbox image, then start Postgres (pgvector), Redis, the API, and the worker:

```bash
docker build -f Dockerfile.sandbox -t debugx-sandbox:local .
docker compose -f compose.yml -f compose.production.yml up -d --build
```

Confirm the process before changing DNS:

```bash
curl -fsS http://127.0.0.1:8000/healthz
```

`/healthz` returns `{"status":"ok"}` with no session. `/api/health` stays behind the installation login and includes fleet detail.

### TLS

Install Caddy or nginx on the host and proxy HTTPS to `127.0.0.1:8000`. Example Caddy site block:

```
your-domain.example {
    reverse_proxy 127.0.0.1:8000
}
```

Set `DEBUGX_SECURE_COOKIE=1` in `.env` and recreate the API container so the session cookie is marked Secure. Sign in at `https://your-domain.example` with `DEBUGX_ADMIN_TOKEN`.

Draft pull requests are the only publication path. There is no auto-merge and no second user account.

If you run the manual GitHub Actions acceptance job, create the repository secret `DEBUGX_API_KEY` and the variables `DEBUGX_MODEL`, `DEBUGX_INPUT_USD_PER_MILLION`, and `DEBUGX_OUTPUT_USD_PER_MILLION`. A routine push does not run that job.
