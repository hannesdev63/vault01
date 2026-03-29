#!/usr/bin/env bash
set -euo pipefail

CONTAINER="vault"
INIT_FILE=".vault-init.json"

vault_status() {
  docker exec "$CONTAINER" vault status -format=json 2>&1 || true
}

# Ensure vault container is running
if ! docker ps --format '{{.Names}}' | grep -q "^${CONTAINER}$"; then
  echo "ERROR: Vault container '$CONTAINER' is not running."
  echo "Start it with: docker compose up -d vault"
  exit 1
fi

echo "==> Checking Vault status..."

SEALED=$(vault_status | grep '"sealed"' | awk '{print $2}' | tr -d ',')

if [ "$SEALED" = "false" ]; then
  echo "Vault is already unsealed."
  exit 0
fi

if [ ! -f "$INIT_FILE" ]; then
  echo "ERROR: Init file '$INIT_FILE' not found."
  echo "Cannot unseal without keys. Run init-vault.sh first or unseal manually."
  exit 1
fi

# Extract unseal keys
mapfile -t UNSEAL_KEYS < <(grep -A 100 '"unseal_keys_b64"' "$INIT_FILE" | grep -oP '"\K[A-Za-z0-9+/=]{20,}(?=")')

if [ ${#UNSEAL_KEYS[@]} -lt 3 ]; then
  echo "ERROR: Could not extract enough unseal keys from $INIT_FILE"
  exit 1
fi

echo "==> Unsealing Vault..."
for i in 0 1 2; do
  docker exec "$CONTAINER" vault operator unseal "${UNSEAL_KEYS[$i]}" > /dev/null
  echo "  Key $((i + 1))/3 applied"
done

echo "Vault unsealed and ready."
