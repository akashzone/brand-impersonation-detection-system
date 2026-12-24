# Brand Impersonation Detection System

A web application that helps independent content creators check whether a brand collaboration message shows signs of fraud, phishing or impersonation.

A creator pastes a message or uploads a screenshot. The system checks it with several independent signals and returns a risk report that shows the evidence behind the score.

> **Status:** the application works from the website to the report. The evaluation with real messages has not been done yet. See the [roadmap](docs/implementation-roadmap.md) for current progress.

## What it checks

| Module | Checks | Weight |
|---|---|---|
| M1 Text analysis | Payment requests, urgency, requests for sensitive data | 15% |
| M2 Link and file reputation | VirusTotal, Google Safe Browsing, risky file types | 35% |
| M3 Domain analysis | Domain age, lookalike domains | 30% |
| M4 Sandboxed webpage | Login forms, redirects, downloads, brand mismatch | 20% |
| M5 Community database | Moderated reports from other creators | Can raise the tier after scoring |

## What the result means

| Tier | Score | Meaning |
|---|---|---|
| UNVERIFIED | 0–33 | Few or no warning signs were found. This does not verify the message or the sender. |
| CAUTION | 34–66 | Some warning signs were found. |
| HIGH_RISK | 67–100 | Strong warning signs were found. |

The system never says that an offer is safe. An AI model helps to extract names and links from the message, but fixed rules decide the score.

## What it doesn't do

- No user accounts for creators
- No access to Instagram, Meta or anyone's inbox
- No automatic blocking or reporting of accounts
- No judgement on whether a deal is genuine or fair
- English messages only, for now

## Setup

You need Node.js 22.13 or later in the 22 series, or Node.js 24 or later, and Docker Desktop. From the project root, run:

```
npm install
```

This installs the packages, links the `server` workspace and generates the Prisma database client. Copy `server/.env.example` to `server/.env`, and change the values if you need to.

Open Docker Desktop, then start PostgreSQL and Redis:

```
npm run services:up
```

Create the database tables:

```
npm run db:deploy
```

Start the sandbox that opens suspicious links. The first time, this downloads about 1 GB:

```
npm run sandbox:up
```

Then start the API, the worker and the website, each in its own terminal:

```
npm run dev
```

```
npm run worker:dev
```

```
npm run dev:client
```

Open http://localhost:5173.

If the API can't start because of `EACCES`, Windows has reserved its port. Choose another `PORT` in `server/.env`.

It listens on http://127.0.0.1:4300 by default and restarts when you change a file. Open http://127.0.0.1:4300/api/health to check that it can reach both services. The [API documentation](docs/api-documentation.md) lists all endpoints. Press Ctrl+C to stop it.

### Settings

| Setting | Default | Meaning |
|---|---|---|
| `NODE_ENV` | `production` | `development`, `test` or `production` |
| `HOST` | `127.0.0.1` | Address to listen on; the default accepts connections from your computer only |
| `PORT` | `4300` | Port to listen on, from 1 to 65535 |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Address of the frontend, without a slash at the end; no other website can read API responses in a browser |
| `POSTGRES_PASSWORD` | None, required by Docker Compose | Password for the PostgreSQL container, set when the database is first created |
| `DATABASE_URL` | None, required | Address of the database, including the same password as `POSTGRES_PASSWORD` |
| `REDIS_URL` | None, required | Address of Redis |
| `LOG_LEVEL` | `info` | How much to log: `debug` (most), `info`, `warn` or `error` (least) |

The API checks its settings when it starts. `POSTGRES_PASSWORD` is checked by Docker Compose instead. PostgreSQL stores its password when the database is first created, so changing `server/.env` later doesn't change the database. If one is wrong, it stops and tells you which. A variable set in your terminal takes priority over the same one in `server/.env`.

Logs are written to the terminal, one JSON object per line. Every response has an `X-Request-Id` header, which matches the `requestId` in that request's log lines.

### Commands

| Command | What it does |
|---|---|
| `npm run services:up` | Starts PostgreSQL and Redis, and waits until they are ready |
| `npm run services:down` | Stops them and keeps their data |
| `npm run dev` | Starts the API and restarts it on changes |
| `npm run worker:dev` | Starts the worker, which does the analysis, and restarts it on changes |
| `npm run moderator:create -- <name>` | Creates a moderator, or gives one a new password |
| `npm run sandbox:up`, `npm run sandbox:down` | Starts or stops the sandbox containers |
| `npm run test:sandbox` | Attacks and tests a separate copy of the sandbox; needs Docker |
| `npm run dev:client`, `npm run build` | Starts the website for development, or builds it into `client/dist` |
| `npm run test:e2e` | Tests the whole application in a real browser; needs the local services |
| `npm run db:deploy` | Creates or updates the database tables |
| `npm start` | Starts the API without watching for changes |
| `npm test` | Runs the tests that don't need PostgreSQL or Redis |
| `npm run test:db` | Runs the tests that need PostgreSQL and Redis; start the services first |
| `npm run db:migrate` | Updates the database after a change to `server/prisma/schema.prisma` |
| `npm run lint` | Reports likely mistakes |
| `npm run lint:fix` | Fixes the mistakes that can be fixed automatically |
| `npm run format` | Rewrites files in the standard layout |
| `npm run format:check` | Reports layout problems without changing files |

### Automatic checks

GitHub Actions runs [these checks](.github/workflows/ci.yml) after every push to `main` and on every pull request: lint, format, all tests, and a real start of the API, on Node.js 22 and 24. Separate jobs attack the sandbox and test the evaluation. Another job fails if a package used by the application has a known high-severity vulnerability.

### Local services

| Service | Address | Data |
|---|---|---|
| PostgreSQL 18 | `127.0.0.1:5433` | User and database are both called `impersonation` |
| Redis 8 | `127.0.0.1:6380` | No password |

Only your computer can connect to them. The ports differ from the usual 5432 and 6379 so that they don't clash with other projects. These settings are for development only.

## Documentation

- [Architecture](docs/architecture.md)
- [Roadmap and progress](docs/implementation-roadmap.md)
- [Security design](docs/security-design.md)
- [Decision records](docs/decisions/README.md)
- [Database design](docs/database-design.md)
- [API documentation](docs/api-documentation.md)
- [Evaluation](evaluation/README.md)
- [Demonstration](docs/demonstration.md)

The design follows an academic research proposal. It contains personal details, so it is kept out of this repository.


## Use of third-party services

This is an academic research prototype. The free VirusTotal and Google Safe Browsing APIs are limited to non-commercial use. Check their current terms before any other use.
