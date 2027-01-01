SHELL := /usr/bin/env bash
.PHONY: dev test release

RELEASES_DIR := releases

define ENSURE_NODE
if ! command -v npx >/dev/null 2>&1; then \
	export NVM_DIR="$${NVM_DIR:-$$HOME/.nvm}"; \
	[ -s "$$NVM_DIR/nvm.sh" ] && . "$$NVM_DIR/nvm.sh" && nvm use >/dev/null; \
fi
endef

dev:
	@$(ENSURE_NODE); npx expo start

test:
	@$(ENSURE_NODE); npx tsc --noEmit && npm test

release:
	@set -euo pipefail; \
	$(ENSURE_NODE); \
	command -v jq >/dev/null 2>&1 || { echo "Error: jq is required"; exit 1; }; \
	command -v curl >/dev/null 2>&1 || { echo "Error: curl is required"; exit 1; }; \
	EAS_CMD="eas"; \
	if ! command -v eas >/dev/null 2>&1; then EAS_CMD="npx --yes eas-cli"; fi; \
	echo "Starting EAS cloud Android preview APK build..."; \
	BUILD_JSON=$$($$EAS_CMD build --platform android --profile preview --non-interactive --wait --json); \
	APK_URL=$$(printf '%s' "$$BUILD_JSON" | jq -r '(if type == "array" then .[0] else . end) | .artifacts.buildUrl // empty'); \
	if [ -z "$$APK_URL" ]; then \
		echo "Error: Could not extract artifacts.buildUrl from EAS build output."; \
		exit 1; \
	fi; \
	mkdir -p $(RELEASES_DIR); \
	TIMESTAMP=$$(date +%Y%m%d-%H%M); \
	OUT_FILE="$(RELEASES_DIR)/lexiflow-$$TIMESTAMP.apk"; \
	echo "Downloading APK to $$OUT_FILE..."; \
	curl -fSL "$$APK_URL" -o "$$OUT_FILE"; \
	echo "Release APK saved: $$OUT_FILE"
