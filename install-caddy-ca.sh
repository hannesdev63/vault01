#!/usr/bin/env bash
set -euo pipefail

CONTAINER="caddy"
CA_PATH="/data/caddy/pki/authorities/local/root.crt"
CERT_NAME="caddy-local-ca.crt"

echo "Extracting Caddy root CA from container '$CONTAINER'..."
docker cp "$CONTAINER:$CA_PATH" "$CERT_NAME"

if command -v update-ca-certificates &>/dev/null; then
    echo "Installing certificate (Debian/Ubuntu)..."
    sudo cp "$CERT_NAME" "/usr/local/share/ca-certificates/$CERT_NAME"
    sudo update-ca-certificates
elif command -v update-ca-trust &>/dev/null; then
    echo "Installing certificate (RHEL/Fedora)..."
    sudo cp "$CERT_NAME" "/etc/pki/ca-trust/source/anchors/$CERT_NAME"
    sudo update-ca-trust
elif [[ "$(uname)" == "Darwin" ]]; then
    echo "Installing certificate (macOS)..."
    sudo security add-trusted-cert -d -r trustRoot \
        -k /Library/Keychains/System.keychain "$CERT_NAME"
else
    echo "Unknown OS — certificate saved as $CERT_NAME. Install it manually."
    exit 0
fi

rm -f "$CERT_NAME"
echo "Done. Caddy's local CA is now trusted on this host."
