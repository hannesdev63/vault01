#!/usr/bin/env bash
set -euo pipefail

CONTAINER="vault"
ENV_FILE=".env"
INIT_FILE=".vault-init.json"

# Helper: get vault status JSON (vault status exits non-zero when sealed/uninitialized)
vault_status() {
  docker exec "$CONTAINER" vault status -format=json 2>&1 || true
}

echo "==> Waiting for Vault container to be ready..."
until vault_status | grep -q '"initialized"'; do
  echo "  waiting..."
  sleep 2
done

# Check if already initialized
INITIALIZED=$(vault_status | grep '"initialized"' | awk '{print $2}' | tr -d ',')

if [ "$INITIALIZED" = "true" ]; then
  echo "Vault is already initialized."

  SEALED=$(vault_status | grep '"sealed"' | awk '{print $2}' | tr -d ',')
  if [ "$SEALED" = "true" ]; then
    echo "Vault is sealed. Unseal it manually with:"
    echo "  docker exec $CONTAINER vault operator unseal <key>"
  else
    echo "Vault is unsealed and ready."
  fi
  exit 0
fi

# Initialize Vault and save full output
echo "==> Initializing Vault..."
docker exec "$CONTAINER" vault operator init -format=json > "$INIT_FILE"

# Extract root token
ROOT_TOKEN=$(grep '"root_token"' "$INIT_FILE" | sed 's/.*: *"//;s/".*//')

# Extract unseal keys (each key is on its own line as "  \"<base64>\",")
mapfile -t UNSEAL_KEYS < <(grep -A 100 '"unseal_keys_b64"' "$INIT_FILE" | grep -oP '"\K[A-Za-z0-9+/=]{20,}(?=")')

if [ ${#UNSEAL_KEYS[@]} -eq 0 ]; then
  echo "ERROR: Failed to extract unseal keys. Raw output saved in $INIT_FILE"
  echo "Please unseal manually."
  exit 1
fi

echo ""
echo "Root Token: $ROOT_TOKEN"
echo ""
echo "Unseal Keys:"
for i in "${!UNSEAL_KEYS[@]}"; do
  echo "  $((i + 1)): ${UNSEAL_KEYS[$i]}"
done

# Update .env with the new root token
if [ -f "$ENV_FILE" ]; then
  if grep -q "^VAULT_TOKEN=" "$ENV_FILE"; then
    sed -i "s|^VAULT_TOKEN=.*|VAULT_TOKEN=${ROOT_TOKEN}|" "$ENV_FILE"
    echo ""
    echo "==> Updated VAULT_TOKEN in $ENV_FILE"
  else
    echo "VAULT_TOKEN=${ROOT_TOKEN}" >> "$ENV_FILE"
    echo ""
    echo "==> Appended VAULT_TOKEN to $ENV_FILE"
  fi
else
  echo "VAULT_TOKEN=${ROOT_TOKEN}" > "$ENV_FILE"
  echo ""
  echo "==> Created $ENV_FILE with VAULT_TOKEN"
fi

# Unseal (use first 3 keys)
echo ""
echo "==> Unsealing Vault..."
for i in 0 1 2; do
  docker exec "$CONTAINER" vault operator unseal "${UNSEAL_KEYS[$i]}" > /dev/null
  echo "  Key $((i + 1))/3 applied"
done
echo "Vault unsealed."

# Enable KV v2 secrets engine
echo ""
echo "==> Enabling KV v2 secrets engine at secret/..."
docker exec -e VAULT_TOKEN="$ROOT_TOKEN" "$CONTAINER" vault secrets enable -path=secret kv-v2 2>/dev/null || echo "  (already enabled)"

echo ""
echo "==> Vault is ready!"
echo "Init output saved to $INIT_FILE (contains unseal keys — keep secure)"
echo ""
echo "Restart nextjs and vault-manager to pick up the new token:"
echo "  docker compose up -d nextjs vault-manager"
