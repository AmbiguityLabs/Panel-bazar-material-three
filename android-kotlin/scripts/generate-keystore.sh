#!/usr/bin/env bash
set -euo pipefail

KEYSTORE_FILE="${1:-panelbazaar-release.jks}"
KEY_ALIAS="${2:-panelbazaar}"
STORE_PASS="$(openssl rand -base64 18 | tr -dc 'A-Za-z0-9' | head -c 20)"
KEY_PASS="$STORE_PASS"

if ! command -v keytool >/dev/null 2>&1; then
  echo "Error: Java keytool not found. Install JDK 17+ first." >&2
  exit 1
fi

if [ -f "$KEYSTORE_FILE" ]; then
  echo "Error: $KEYSTORE_FILE already exists. Move or rename it first so you do not overwrite your existing signing key!" >&2
  exit 1
fi

keytool -genkeypair -v \
  -keystore "$KEYSTORE_FILE" \
  -alias "$KEY_ALIAS" \
  -keyalg RSA \
  -keysize 2048 \
  -validity 9125 \
  -storepass "$STORE_PASS" \
  -keypass "$KEY_PASS" \
  -dname "CN=Panel Bazaar BD, OU=Mobile, O=Panel Bazaar BD, L=Dhaka, S=Dhaka, C=BD"

if base64 --help 2>&1 | grep -q -- "-w"; then
  KEYSTORE_B64="$(base64 -w 0 "$KEYSTORE_FILE")"
else
  KEYSTORE_B64="$(base64 < "$KEYSTORE_FILE" | tr -d '\n')"
fi

echo ""
echo "=========================================================="
echo "Persistent Android Keystore created: $KEYSTORE_FILE"
echo "KEEP THIS FILE & PASSWORDS SAFE. Never commit $KEYSTORE_FILE to Git!"
echo "=========================================================="
echo ""
echo "Add these 4 Repository Secrets in GitHub:"
echo "Settings -> Secrets and variables -> Actions -> New repository secret"
echo ""
echo "ANDROID_KEY_ALIAS=$KEY_ALIAS"
echo "ANDROID_KEYSTORE_PASSWORD=$STORE_PASS"
echo "ANDROID_KEY_PASSWORD=$KEY_PASS"
echo "ANDROID_KEYSTORE_BASE64=$KEYSTORE_B64"
echo ""
