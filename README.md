<h1 align="center">DebugX</h1>

<p align="center"><b>An AI debugging workbench that turns a failing Python test into a verified patch and a draft pull request.</b></p>

<p align="center">
  <a href="https://github.com/veereshawaralli/IRONCLAD/actions/workflows/ci.yml"><img alt="CI status" src="https://github.com/veereshawaralli/IRONCLAD/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Python 3.12" src="https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white">
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white">
  <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white">
  <img alt="MIT license" src="https://img.shields.io/badge/License-MIT-green">
</p>

<p align="center">
  <a href="#how-it-works">How it works</a> ·
  <a href="#walkthrough">Walkthrough</a> ·
  <a href="#engineering-highlights">Engineering highlights</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#quick-start">Quick start</a>
</p>

![DebugX sign-in page showing an example repair from traceback to verified patch](docs/screenshots/sign-in.png)

## What is DebugX?

When a test fails, a developer reads the traceback, finds the cause, writes a fix, and reruns the checks. DebugX does that first pass automatically. It finds the relevant code, asks an LLM for a small patch, proves the patch in an isolated Docker sandbox, and prepares a draft GitHub pull request. A person always reviews the result, and nothing is merged automatically.

## How it works

| Step | Agent | What happens |
| --- | --- | --- |
| 1. Detect | **Watcher** | Receives an error log or a signed GitHub webhook for a failed CI check. |
| 2. Diagnose | **Diagnostician** | Retrieves the relevant Python functions and classes and explains the likely cause, citing exact lines. |
| 3. Repair | **Surgeon** | Writes a minimal patch limited to the cited files. Unsafe paths and invalid Python are rejected. |
| 4. Verify | **Verifier** | Runs pytest, Ruff, mypy and Bandit in a fresh, locked-down container. A failed check sends feedback back for another attempt. |
| 5. Report | **Reporter** | Summarizes the fix for review and opens a draft pull request after approval. |

A sixth role, the **Supervisor**, enforces limits on spending, steps, attempts and files changed. When a limit is reached or the same patch repeats, it stops and hands the incident back to the developer.

## Walkthrough

The screenshots use the built-in simulated demo, so you can try the same flow without Docker or an API key.

### 1. See every incident at a glance

The overview shows what is ready for review, what needs attention, and how much AI budget is reserved. The chart breaks down the time spent on each step of the latest repair.

![Overview dashboard with incident counts and a timing chart of the latest repair](docs/screenshots/overview.png)

### 2. Follow a repair live

Each step streams to the browser over WebSockets. Here the first patch fails its checks, DebugX reconsiders the cause, and the second patch passes. The cited source code and the proposed diff sit beside the timeline.

![Incident page with the activity timeline, diagnosis evidence and proposed patch](docs/screenshots/incident.png)

### 3. Replay any run step by step

Every decision is stored in an append-only event log. Replay lets you scrub through a run to see why a patch failed, without calling the model or running code again.

![Replay player paused on a failed verification step](docs/screenshots/replay.png)

### 4. Review and approve

The review screen puts the diff next to the test, lint, type and security results. A draft pull request is created only after a reviewer confirms the patch. Simulated runs cannot be published.

![Pull request review screen with the diff, verification results and approval panel](docs/screenshots/pr-review.png)

### 5. Search the code DebugX reasons over

The knowledge view searches the same indexed functions and classes that the diagnosis step uses as evidence.

![Knowledge search showing matching Python functions](docs/screenshots/knowledge.png)

### 6. Set guardrails

Budget, attempts, patch size and timeouts are configurable. The dashboard also has a light theme, a `Ctrl+K` command palette and a mobile layout.

![Settings page in the light theme with configurable repair limits](docs/screenshots/settings.png)

## Engineering highlights

- **Event sourcing.** An immutable event log drives live updates, reconnects and replay.
- **Fault-tolerant workers.** Durable job leases with heartbeats and fencing stop an expired worker from writing events or spending budget.
- **Safe execution of untrusted code.** Patches run in non-root, read-only, network-disabled containers with resource limits. DebugX never falls back to running them on the host.
- **Hybrid code retrieval.** AST-based chunks are ranked with BM25, with optional pgvector embeddings merged through reciprocal rank fusion.
- **Cost control.** Estimated model spend is reserved in storage before each request.
- **Careful GitHub integration.** Signed and deduplicated webhooks, stale-code detection before publishing, and idempotent draft pull requests.
- **Measured delivery.** 75,000 ordered events reached 500 clients in 30 seconds with a 59.79 ms p95 and no failures on a GitHub Actions runner.

## Tech stack

| Layer | Tools |
| --- | --- |
| Backend | Python 3.12, FastAPI, Pydantic, WebSockets |
| Frontend | Next.js 15, React 19, TypeScript, TanStack Virtual |
| Storage and messaging | SQLite, PostgreSQL with pgvector, Redis Streams |
| Sandbox | Docker, pytest, Ruff, mypy, Bandit |
| Quality and operations | pytest, Vitest, axe-core, OpenTelemetry, GitHub Actions, Docker Compose |

## Architecture

```mermaid
flowchart TD
  A[Log or signed CI failure] --> B[Durable queue and Watcher]
  B --> C[Diagnostician and cited evidence]
  C --> D[Surgeon and scoped patch]
  D --> E[Restricted Docker Verifier]
  E -->|Failure within limits| C
  E -->|Passing checks| F[Reporter and human review]
  F --> G[Draft GitHub PR]
  E -->|Budget or attempt cap| H[Escalation]
```

Every agent transition is recorded in an immutable event log. Reconnecting clients supply the last sequence number; the server sends subsequent events. Replay reads recorded outputs without invoking models or executing code. Concise evidence-based rationales are stored, not private model chain-of-thought.

## Quick start

You need Python 3.12+, Node.js 22+ and Git.

```bash
git clone https://github.com/veereshawaralli/IRONCLAD.git DebugX
cd DebugX
python3 start.py        # Windows: py -3.12 start.py
```

The launcher installs dependencies, builds the dashboard, starts the API and worker, and opens http://localhost:8000. Sign in with the access token printed in the terminal, then click **Run demo**.

## Project structure

```text
debugx/             Agents, event store, API, worker, sandbox and GitHub publisher
web/                Next.js dashboard and UI tests
tests/              Unit, API, workflow, webhook and publication tests
examples/           Sample broken Python repository and failure log
docs/               Screenshots, hosting guide, schemas and validation results
scripts/            Load, smoke and acceptance test scripts
Dockerfile          Image for the API, dashboard and worker
Dockerfile.sandbox  Image for isolated verification
compose*.yml        Local and production deployments
```

## Project status

The repair flow has passed with real Docker containers in CI, along with the PostgreSQL, pgvector and Redis integrations. The end-to-end run from a paid model to a real GitHub pull request is implemented and covered by mocked tests, but it has not been run with live provider credentials. Each installation serves one operator and one repository.

See the [acceptance matrix](docs/acceptance-matrix.md), [validation results](VALIDATION.md) and [delivery status](ROADMAP.md).

## More documentation

<details>
<summary><b>Design decisions and trade-offs</b></summary>

| Area | Implementation and trade-off |
| --- | --- |
| Graph | Explicit bounded transitions; no uncontrolled autonomous loop. Repair iterations are bounded and repeated diffs are detected. |
| Durability | SQLite WAL is the zero-service default; `DEBUGX_DATABASE_URL` enables PostgreSQL for event history, queue, settings and budget reservations. `DEBUGX_REDIS_URL` enables durable typed Streams mirroring with catch-up. Workers use durable leases and heartbeat/fencing checks; expired owners cannot append events or spend another request budget. |
| Retrieval | AST chunks ranked with BM25 and exact-symbol boosts. Optional pgvector embeddings combine with BM25 through reciprocal-rank fusion; stale indexed chunks are excluded. |
| Model spend | Calls reserve conservative configured estimates in durable storage before network requests. Actual billing depends on provider prices/accounting; configure provider-side caps for a financial ceiling. |
| Crash recovery | Recorded steps replay exactly. Completed terminal runs are idempotent. Interrupted executing jobs are reclaimed after lease expiry and escalate instead of repeating unknown side effects. Resume does not reconstruct historical filesystem snapshots. |
| Isolation | Fresh non-root, network-disabled, read-only containers with capability/PID/CPU/memory/time limits. No fallback to host execution. Docker itself remains a required trusted boundary. |
| Review | Separate review confirmation and publication gates; only draft PRs. Existing PRs are reused. |
| UI | Next.js 15 / React 19 / strict TypeScript and custom CSS. Static export is served by FastAPI. This replaces the proposed Tailwind/shadcn state-library stack to keep the initial installation smaller. TanStack Virtual renders incident rows efficiently; the API paginates history and the dashboard can load older incidents. |
| Observability | Structured event logs, authenticated Prometheus-format counters and optional per-step OpenTelemetry OTLP export. |

</details>

<details>
<summary><b>Run a real repair</b></summary>

Build the sandbox image, configure one local target repository, then start a worker in a second terminal:

```bash
docker build -f Dockerfile.sandbox -t debugx-sandbox:local .
# Set DEBUGX_REPO to an absolute path to your Python repository.
# API and worker must use the same DEBUGX_DB and DEBUGX_REPO.
python -m debugx.worker
```

Set the hosted model variables in `.env.example` in the API/worker environment. Supply real provider prices and one chat-completions-compatible coding model. **New incident** uses hosted mode when configured; otherwise it supports the bundled empty-input fixture. The worker refuses host execution when Docker is unavailable. Non-Python assets, arbitrary dependency installation, and external service integration tests are outside the initial verifier image's supported target.

A failing baseline is required before a fix can pass. The verifier rejects patches that fail tests, lint, types or Bandit. Failed checks return feedback to the next diagnostic step. Three attempts maximum; repeated identical patches escalate sooner. CLI Phase 1 only proposes; the dashboard worker executes the complete bounded graph.

</details>

<details>
<summary><b>Draft GitHub pull requests and CI webhooks</b></summary>

Set `DEBUGX_GITHUB_REPO=owner/repo` and a fine-grained `DEBUGX_GITHUB_TOKEN` limited to that repository with contents and pull-request write permissions. The local checkout must match the intended target revision. Review a passing incident's diff and checks, confirm review, then create its draft PR. The remote file hashes are checked against the original diagnosis before publication. Changed code is rejected. No auto-merge exists.

For CI ingestion, configure `/api/webhooks/github` with a high-entropy `DEBUGX_WEBHOOK_SECRET` and check-run events. Signatures, repository scope and delivery IDs are checked. Duplicate deliveries reuse the run. CI head SHA is recorded; automatic checkout of arbitrary webhook revisions is deliberately not performed.

No co-author trailers or assistant attribution are generated by the application.

</details>

<details>
<summary><b>Deploy with Docker Compose</b></summary>

Copy `.env.example` to `.env`, set the admin token, provider/GitHub credentials as needed, and `DEBUGX_REPO_HOST` to the target repository's absolute host path. Then:

```bash
docker build -f Dockerfile.sandbox -t debugx-sandbox:local .
docker compose up --build
```

The API binds localhost only. Shared state uses a volume. The worker has the Docker socket so it can launch restricted sibling sandboxes; **run this installation on a dedicated development machine or VM** because Docker socket access gives the worker control over the Docker host. Target-generated code never receives that socket, credentials, host network, or the full repository. Shared sandbox temp paths have the same absolute path in worker and host.

Before exposing remotely, follow [docs/hosting.md](docs/hosting.md): use a TLS reverse proxy, set `DEBUGX_SECURE_COOKIE=1`, and keep installation credentials private. There is no multi-tenant authorization model.

</details>

<details>
<summary><b>PostgreSQL, Redis and semantic search</b></summary>

```bash
python -m pip install -e ".[production]"
# Configure .env with a URL-safe DEBUGX_POSTGRES_PASSWORD and embedding settings.
docker compose -f compose.yml -f compose.production.yml up --build
```

Set `DEBUGX_DATABASE_URL` for local Python use; Compose's production override sets it for API and worker. An optional pgvector index uses `DEBUGX_EMBEDDING_KEY`, `DEBUGX_EMBEDDING_MODEL`, `DEBUGX_EMBEDDING_DIMENSIONS`, and the actual `DEBUGX_EMBEDDING_USD_PER_MILLION`. Build explicitly:

```bash
python scripts/index_repo.py --repo /absolute/repo --budget 1.00
```

Embedding inputs are repository source. Index builds reserve an explicit bounded budget before every request. Runtime embedding retrieval shares incident budgets; standalone knowledge queries have a durable installation-wide reservation cap. Without embeddings, BM25 remains available. The index is replaced atomically; retrieval also rejects stale source digests.

Optional `DEBUGX_OTLP_ENDPOINT` exports agent spans using the run ID as trace ID. `DEBUGX_REDIS_URL` mirrors committed messages into per-run Streams; the PostgreSQL/SQLite log remains authoritative when Redis is unavailable. This is one installation, not a distributed multi-tenant service.

</details>

<details>
<summary><b>Manual setup and CLI</b></summary>

Requirements: Python 3.12+, Node.js 22+, Git. Actual code verification also requires Docker.

```bash
git clone https://github.com/veereshawaralli/IRONCLAD.git DebugX
cd DebugX
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# Linux/macOS: source .venv/bin/activate
python -m pip install -e ".[dev]"
cd web
npm ci
npm run build
cd ..
```

Set a random installation access token (at least 24 characters):

```bash
# Linux/macOS
export DEBUGX_ADMIN_TOKEN="$(python -c 'import secrets; print(secrets.token_urlsafe(32))')"
python -m uvicorn debugx.api:create_app --factory --host 127.0.0.1 --port 8000
```

Windows PowerShell:

```powershell
$env:DEBUGX_ADMIN_TOKEN = python -c "import secrets; print(secrets.token_urlsafe(32))"
python -m uvicorn debugx.api:create_app --factory --host 127.0.0.1 --port 8000
```

Open **http://localhost:8000**, sign in using your installation token, and choose **Run demo**. The demo is a recorded synthetic scenario; no code or model runs. The standalone CLI remains available:

```bash
python -m debugx.cli run --repo examples/broken_repo --log examples/failure.log
python -m debugx.cli replay RUN_ID
python -m debugx.cli export RUN_ID --output proposed.patch
```

</details>

<details>
<summary><b>Tests and validation</b></summary>

```bash
python -m ruff check debugx tests
python -m mypy debugx
python -m pytest --cov=debugx --cov-report=term-missing
cd web && npm test && npm run typecheck && npm run build
```

See [VALIDATION.md](VALIDATION.md) for measured results and remaining verification limits. The real Docker fixture and PostgreSQL/Redis/pgvector acceptance jobs passed on GitHub runners. Paid-provider-to-real-PR acceptance still needs configured external credentials. Mocked integration tests establish program behaviour, not production security or a guarantee that generated fixes are correct.

The sustained transport test delivered 75,000 ordered events to 500 clients over 30 seconds with no failures and 59.79ms p95 delivery on a GitHub runner. This excludes browser rendering and does not establish unlimited scale. Automated UI/accessibility checks are included; full manual WCAG certification is not claimed.

</details>

<details>
<summary><b>Live paid-provider acceptance</b></summary>

The full acceptance script is `scripts/hosted_acceptance.py`. GitHub Actions exposes it only through a manually dispatched workflow so a routine push cannot silently spend API credit or create repair PRs.

Configure repository secret **DEBUGX_API_KEY** and repository variables **DEBUGX_MODEL**, **DEBUGX_INPUT_USD_PER_MILLION**, **DEBUGX_OUTPUT_USD_PER_MILLION** (and optionally **DEBUGX_API_URL**). Use the provider's actual prices. Run the `validate` workflow from Actions with `workflow_dispatch`. Its hosted acceptance job caps the run at $1 of configured estimated reservations and six calls, verifies the fixture in Docker, and opens a draft PR using the job's repository-scoped token. GitHub must permit Actions to create pull requests. No auto-merge or co-author trailer is added.

For a local subdirectory target, configure `DEBUGX_REPO_SUBDIR` so the publisher maps local evidence paths to the correct GitHub paths. Provider keys are never needed in chat or committed to the repository.

See [docs/acceptance-matrix.md](docs/acceptance-matrix.md) for measured acceptance status and external configuration requirements.

</details>

## License

[MIT](LICENSE)
