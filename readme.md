# Vault Dev Stack

A local development environment for HashiCorp Vault with two sample Next.js applications, Keycloak SSO, and Caddy as a reverse proxy with automatic HTTPS.

## Architecture

```
Browser
  │
  ├─ https://vault.dev.local  ──▸ Caddy ──▸ oauth2-proxy ──▸ Keycloak (login)
  │                                  └──▸ vault-manager:3001 (secret management UI)
  │
  ├─ https://test.dev.local   ──▸ Caddy ──▸ oauth2-proxy ──▸ Keycloak (login)
  │                                  └──▸ nextjs-app:3000    (demo app)
  │
  └─ https://identity.dev.local ──▸ Caddy ──▸ keycloak:8080 (admin console)
```

## Services

| Service | Image | Description |
|---------|-------|-------------|
| **caddy** | `caddy:2-alpine` | Reverse proxy with automatic local TLS, handles routing for all `*.dev.local` domains |
| **oauth2-proxy** | `quay.io/oauth2-proxy/oauth2-proxy` | Authenticates requests via Keycloak OIDC before forwarding to backend apps |
| **keycloak** | `quay.io/keycloak/keycloak` | Identity provider (OIDC/OAuth2). Runs in dev mode with auto-imported DEV realm |
| **postgres** | `postgres:16-alpine` | Database backend for Keycloak |
| **vault** | `hashicorp/vault` | HashiCorp Vault with persistent file-based storage |
| **nextjs-app** | Custom (`./nextjs-app`) | Minimal demo app — reads and displays a Vault secret via server-side rendering |
| **vault-manager** | Custom (`./vault-manager`) | Full-featured Vault secrets management UI with CRUD operations |

## Networks

| Network | Driver | Purpose |
|---------|--------|---------|
| **frontend** | bridge | Connects Caddy, oauth2-proxy, Keycloak, and the two apps. Caddy has DNS aliases for `identity.dev.local`, `vault.dev.local`, and `test.dev.local`. |
| **backend** | bridge | Connects Vault, Postgres, Keycloak, and the two apps. Keeps database and Vault traffic isolated from the public-facing proxy. |

## Ports

| Port | Service | Protocol |
|------|---------|----------|
| **80** | Caddy | HTTP (redirects to HTTPS) |
| **443** | Caddy | HTTPS (TLS with local CA) |

All other services communicate internally on the Docker networks. Vault listens on port 8200 inside the `backend` network (not exposed to the host).

## Volumes

| Volume | Mount Point | Purpose |
|--------|-------------|---------|
| `caddy_data` | `/data` | Caddy TLS certificates and local CA |
| `caddy_config` | `/config` | Caddy runtime configuration |
| `postgres_data` | `/var/lib/postgresql/data` | Keycloak database |
| `vault_data` | `/vault/data` | Persistent Vault secrets and metadata (file storage backend) |

## Caddy & Caddyfile

Caddy serves as the single entrypoint for all traffic. The Caddyfile configures:

- **`identity.dev.local`** — Direct reverse proxy to Keycloak (port 8080). No authentication layer.
- **`vault.dev.local`** — Routes `/oauth2/*` to oauth2-proxy for login flows. All other requests pass through `forward_auth` (oauth2-proxy validates the session), then proxy to `vault-manager:3001`.
- **`test.dev.local`** — Same auth pattern as above, proxying to `nextjs-app:3000`.

Caddy uses `local_certs` (Caddy's built-in local CA) to auto-generate trusted TLS certificates for all `*.dev.local` domains.

## Keycloak & Realm Provisioning

Keycloak runs in **dev mode** (`start-dev`) and automatically imports a pre-configured realm on startup via `--import-realm`. The realm file (`keycloak/DEV-realm.json`) is bind-mounted into the container at `/opt/keycloak/data/import/`.

**Admin console**: https://identity.dev.local — login with `admin` / `admin`.

### DEV Realm

| Setting | Value |
|---------|-------|
| Realm name | `DEV` |
| SSL required | `external` |
| Registration | disabled |
| Login with email | enabled |
| Brute-force protection | enabled |
| Password reset | enabled |

### Client: `caddy`

A confidential OIDC client used by oauth2-proxy to authenticate users against Keycloak.

| Setting | Value |
|---------|-------|
| Client ID | `caddy` |
| Client secret | `caddy-client-secret` |
| Protocol | `openid-connect` |
| Public client | `false` (confidential) |
| Standard flow (authorization code) | enabled |
| Direct access grants | disabled |
| Redirect URIs | `https://vault.dev.local/oauth2/callback`, `https://test.dev.local/oauth2/callback` |
| Web origins | `https://vault.dev.local`, `https://test.dev.local` |
| Post-logout redirect URIs | `https://vault.dev.local/*`, `https://test.dev.local/*` |
| Default scopes | `web-origins`, `acr`, `profile`, `roles`, `email` |

### Pre-provisioned User

| Field | Value |
|-------|-------|
| Username | `testuser` |
| Password | `testuser` |
| Email | `test@dev.local` |
| Email verified | `true` |

### How realm import works

1. `keycloak/DEV-realm.json` is mounted read-only into the container at the import directory.
2. Keycloak's `--import-realm` flag scans that directory on startup and creates any realms that don't already exist.
3. If the `DEV` realm already exists in the Postgres database, the import is **skipped** (it does not overwrite). To re-import, delete the realm via the admin console or reset the database (`docker compose down -v`).

### Authentication flow

```
Browser ──▸ Caddy (forward_auth) ──▸ oauth2-proxy ──▸ Keycloak (OIDC)
                                          │
                                    validates session
                                          │
                                    ◂── 200 OK + headers (X-Auth-Request-User, X-Auth-Request-Email)
                                          │
                              Caddy proxies to backend app
```

oauth2-proxy is configured as a Keycloak OIDC provider with issuer URL `https://identity.dev.local/realms/DEV`. On first access to a protected domain, the user is redirected to Keycloak's login page. After authentication, oauth2-proxy sets a session cookie scoped to `.dev.local`, so the user is authenticated across both `vault.dev.local` and `test.dev.local`.

## Vault

Vault runs in **server mode** with persistent file-based storage (not dev mode).

**Configuration** (`vault/config.hcl`):
- Storage: file backend at `/vault/data`
- Listener: TCP on `0.0.0.0:8200`, TLS disabled (behind Caddy)
- UI: enabled
- `disable_mlock = true` (required for containers)

The container entrypoint runs `chown` on the data directory before dropping privileges to the `vault` user.

**Seal/Unseal**: After every container restart, Vault starts **sealed** and must be unsealed with 3 of 5 unseal keys before it can serve requests.

**Vault credentials** (save securely (***sure, but its just a demo***)):
- Root token: `$TOKEN`
- Unseal keys (need 3 of 5):
  1. `$KEY01`
  2. `$KEY02`
  3. `$KEY03`
  4. `$KEY04`
  5. `$KEY06`

## Sample Apps

### nextjs-app (test.dev.local)

A minimal Next.js app demonstrating Vault integration. Fetches a secret from Vault via server-side rendering (`getServerSideProps`) and displays it on the page.

- **Tech**: Next.js 14, React 18, Node 18
- **Port**: 3000 (internal)
- **Vault access**: Reads from KV v2 (`secret/data/`) using the `VAULT_TOKEN` env var
- **Auth**: Protected by oauth2-proxy + Keycloak via Caddy

### vault-manager (vault.dev.local)

A full-featured web UI for managing Vault KV secrets. Supports listing, creating, viewing, editing, and deleting secrets.

- **Tech**: Next.js 14, React 18, TypeScript, Tailwind CSS, Radix UI, React Query
- **Port**: 3001 (internal)
- **Vault access**: Full CRUD via KV v2 API (`secret/data/` and `secret/metadata/`)
- **Auth**: Protected by oauth2-proxy + Keycloak via Caddy. Displays the logged-in user's email from auth headers.

**Features**:
- Secrets table with expandable preview (click eye icon to reveal values)
- Create/edit dialogs with dynamic key-value pair inputs
- Delete confirmation dialogs
- Toast notifications on success/error
- User nav with Keycloak sign-out

## Installation

### Prerequisites

- Docker and Docker Compose
- `sudo` access (for host CA trust and `/etc/hosts`)

### 1. Configure DNS

Add the following to `/etc/hosts`:

```
127.0.0.1  identity.dev.local vault.dev.local test.dev.local
```

### 2. Start the stack

```bash
docker compose up -d --build
```

### 3. Trust Caddy's local CA

After Caddy starts, install its root CA certificate so your browser trusts the local HTTPS certificates:

```bash
./install-caddy-ca.sh
```

### 4. Initialize Vault (first time only)

```bash
./init-vault.sh
```

This script will:
1. Initialize Vault and display the unseal keys and root token
2. Update `VAULT_TOKEN` in `.env`
3. Unseal Vault (using the first 3 keys)
4. Enable the KV v2 secrets engine at `secret/`

After running, restart the app services to pick up the new token:

```bash
docker compose up -d nextjs vault-manager
```

If Vault is already initialized, the script exits safely. Save the unseal keys printed by the script — you'll need them after every restart.

### 5. Unseal Vault (after every restart)

Provide any 3 of the 5 unseal keys:

```bash
docker exec vault vault operator unseal <key-1>
docker exec vault vault operator unseal <key-2>
docker exec vault vault operator unseal <key-3>
```

### 6. Access the apps

| URL | Description |
|-----|-------------|
| https://vault.dev.local | Vault Manager UI (secret management) |
| https://test.dev.local | Demo Next.js app (secret display) |
| https://identity.dev.local | Keycloak admin console |

**Keycloak admin login**: `admin` / `admin`

### Stopping and restarting

```bash
# Stop
docker compose down

# Start (data is preserved in Docker volumes)
docker compose up -d

# After restart, unseal Vault again (step 5)
```

### Full reset (destroys all data)

```bash
docker compose down -v
```