# Setup Guide

## Prerequisites

- Node.js >= 20
- pnpm >= 9
- Docker & Docker Compose

## Quick Start

```bash
./scripts/bootstrap.sh
```

Or step-by-step:

```bash
cp .env.example .env
pnpm install
pnpm docker:up
pnpm build:packages
pnpm db:migrate
pnpm db:seed
pnpm dev
```

## Running the Background Worker

```bash
pnpm dev:worker
```
