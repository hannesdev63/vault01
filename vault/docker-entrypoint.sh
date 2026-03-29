#!/bin/sh
set -e

INIT_FILE="/vault/data/.vault-init.json"

# Start Vault server in the background
echo "==> Starting Vault server..."
su-exec vault vault server -config=/vault/config/ &
VAULT_PID=$!

# Wait for Vault to be reachable
echo "==> Waiting for Vault to be ready..."
until vault status -format=json 2>/dev/null | grep -q '"initialized"'; do
  sleep 1
done

INITIALIZED=$(vault status -format=json 2>/dev/null | sed -n 's/.*"initialized": *\(true\|false\).*/\1/p')

if [ "$INITIALIZED" = "false" ]; then
  echo "==> Initializing Vault..."
  vault operator init -format=json > "$INIT_FILE"

  ROOT_TOKEN=$(sed -n 's/.*"root_token": *"\([^"]*\)".*/\1/p' "$INIT_FILE")
  echo "==> Root token: $ROOT_TOKEN"
  echo ""
  echo "==> IMPORTANT: Init data saved to $INIT_FILE inside the vault_data volume."
  echo "    Update VAULT_TOKEN in your .env file to: $ROOT_TOKEN"
fi

# Unseal if sealed
SEALED=$(vault status -format=json 2>/dev/null | sed -n 's/.*"sealed": *\(true\|false\).*/\1/p')

if [ "$SEALED" = "true" ]; then
  if [ ! -f "$INIT_FILE" ]; then
    echo "ERROR: Vault is sealed but no init file found at $INIT_FILE"
    echo "Cannot auto-unseal. Unseal manually."
    wait $VAULT_PID
    exit 1
  fi

  echo "==> Unsealing Vault..."
  # Extract unseal keys using a portable POSIX approach
  KEYS=""
  IN_KEYS=false
  while IFS= read -r line; do
    case "$line" in
      *unseal_keys_b64*) IN_KEYS=true; continue ;;
      *"]"*) [ "$IN_KEYS" = true ] && break ;;
    esac
    if [ "$IN_KEYS" = true ]; then
      KEY=$(echo "$line" | tr -d ' ",')
      [ -n "$KEY" ] && KEYS="$KEYS $KEY"
    fi
  done < "$INIT_FILE"

  COUNT=0
  for KEY in $KEYS; do
    vault operator unseal "$KEY" > /dev/null
    COUNT=$((COUNT + 1))
    echo "  Key $COUNT applied"
    # Default threshold is 3
    if [ $COUNT -ge 3 ]; then
      break
    fi
  done
  echo "==> Vault unsealed."
fi

# Enable KV v2 if this was a fresh init
if [ "$INITIALIZED" = "false" ]; then
  ROOT_TOKEN=$(sed -n 's/.*"root_token": *"\([^"]*\)".*/\1/p' "$INIT_FILE")
  echo "==> Enabling KV v2 secrets engine at secret/..."
  VAULT_TOKEN="$ROOT_TOKEN" vault secrets enable -path=secret kv-v2 2>/dev/null || echo "  (already enabled)"
fi

echo "==> Vault is ready."

# Foreground the server process so the container stays alive
wait $VAULT_PID
