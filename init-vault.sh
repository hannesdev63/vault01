#!/usr/bin/env bash
set -euo pipefail

CONTAINER="vault"
ENV_FILE=".env"

echo "==> Waiting for Vault container to be ready..."
until docker exec "$CONTAINER" vault status -format=json 2>/dev/null | grep -q '"initialized"'; do
  sleep 1
done

# Check if already initialized
INITIALIZED=$(docker exec "$CONTAINER" vault status -format=json 2>/dev/null | grep '"initialized"' | awk '{print $2}' | tr -d ',')

if [ "$INITIALIZED" = "true" ]; then
  echo "Vault is already initialized."

  SEALED=$(docker exec "$CONTAINER" vault status -format=json 2>/dev/null | grep '"sealed"' | awk '{print $2}' | tr -d ',')
  if [ "$SEALED" = "true" ]; then
    echo "Vault is sealed. Unseal it manually with:"
    echo "  docker exec $CONTAINER vault operator unseal <key>"
  else
    echo "Vault is unsealed and ready."
  fi
  exit 0
fi

# Initialize Vault
echo "==> Initializing Vault..."
INIT_OUTPUT=$(docker exec "$CONTAINER" vault operator init -format=json)

# Extract keys and token
ROOT_TOKEN=$(echo "$INIT_OUTPUT" | grep -o '"root_token": *"[^"]*"' | head -1 | cut -d'"' -f4)
mapfile -t UNSEAL_KEYS < <(echo "$INIT_OUTPUT" | grep -o '"unseal_keys_b64": *\[[^]]*\]' | grep -o '"[A-Za-z0-9+/=]\{40,\}"' | tr -d '"')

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
echo ""
echo "Restart nextjs and vault-manager to pick up the new token:"
echo "  docker compose up -d nextjs vault-manager"
