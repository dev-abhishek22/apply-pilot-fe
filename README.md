# Next.js Dashboard

This is the local dashboard for the Job Apply MCP backend. It provides account
access, profile and skill management, resume uploads, platform connection
status, job discovery, recommendations, saved jobs and application-run review.

## Setup

```bash
npm install
cp .env.example .env.local
```

Only copy the example when `.env.local` does not already exist. The default
configuration points to the Python API at `http://127.0.0.1:8000`.

## Run

Start the Python backend first, then run:

```bash
npm run dev
```

Open `http://127.0.0.1:8787`. Both the development and production start
scripts bind only to the local loopback address.

## Environment values

```dotenv
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
NEXT_PUBLIC_JOB_APPLY_QUEUE_BACKEND=mysql
```

`NEXT_PUBLIC_JOB_APPLY_QUEUE_BACKEND` is display-only. Change the real queue in
the Python backend repository's `.env` with `JOB_APPLY_QUEUE_BACKEND`. Use
`mysql` to keep Redis off.

## Checks and production preview

```bash
npm run lint
npm run build
npm run start
```

This project is intended for local use. It does not require Vercel, Docker or
another hosting service.
