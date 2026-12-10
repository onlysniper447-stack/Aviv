# Makefile — Aviv demo utilities
# Tooling note: in this sandbox Foundry lives at /tmp/foundry-bin; on a normal
# machine it's on PATH after `foundryup`. Respect both.
FOUNDRY_DIR ?= $(HOME)/.foundry/bin
PATH := $(if $(wildcard /tmp/foundry-bin),/tmp/foundry-bin,$(FOUNDRY_DIR)):$(PATH)
export PATH
export FOUNDRY_DISABLE_NIGHTLY_WARNING = 1

RPC   ?= https://rpc-test.qday.info
# Fill these in (see docs/DEPLOYMENT.md) or pass on the command line:
DEPLOYER_PK ?=
FUND_ADDRESS ?=
AVIV_ADDRESS ?=
AGENT_PK ?=
SESSION_ID ?=
AMOUNT ?= 50

.DEFAULT_GOAL := help

.PHONY: help test build install frontend agent deploy verify

help: ## show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "}; {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

test: ## run forge tests (31 unit + 4 fuzz)
	cd foundry && forge test

build: ## compile contracts for Aevum (Shanghai)
	cd foundry && forge build

install: ## install frontend deps
	cd frontend && pnpm install

frontend: install ## run frontend dev server
	cd frontend && pnpm dev

deploy: ## deploy to Aevum testnet (needs DEPLOYER_PK, FUND_ADDRESS)
	cd foundry && forge script script/Deploy.s.sol --broadcast --rpc-url $(RPC) --private-key $(DEPLOYER_PK)

agent: ## run the agent demo (needs AGENT_PK, AVIV_ADDRESS, SESSION_ID)
	cd frontend && pnpm install >/dev/null 2>&1 || true
	cd agent && AVIV_ADDRESS=$(AVIV_ADDRESS) AGENT_PRIVATE_KEY=$(AGENT_PK) SESSION_ID=$(SESSION_ID) AMOUNT=$(AMOUNT) npx tsx pay.ts

verify: ## verify Aviv on the explorer (needs AVIV_ADDRESS)
	cd foundry && forge verify-contract --chain-id 44005 --verifier blockscout \
	  --verifier-url "https://explorer-test.qday.info/api" $(AVIV_ADDRESS) src/Aviv.sol:Aviv --watch
