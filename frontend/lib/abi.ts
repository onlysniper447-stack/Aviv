/**
 * Generated from the Foundry artifact out/Aviv.sol/Aviv.json (human-readable ABI).
 * Only the surface the frontend uses is included; keep in sync with Aviv.sol.
 */
export const AVIV_ABI = [
  {
    inputs: [
      { internalType: "address", name: "token_", type: "address" },
      { internalType: "address", name: "fund_", type: "address" },
      {
        internalType: "contract IAccreditationVerifier",
        name: "verifier_",
        type: "address",
      },
    ],
    stateMutability: "nonpayable",
    type: "constructor",
  },
  {
    inputs: [],
    name: "Aviv__ZeroAddress",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__ZeroAmount",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__ZeroDuration",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__InvalidProof",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__ProofNotBoundToCaller",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__ProofIdAlreadyUsed",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__NotProvenAccredited",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__AgentCannotBeOwner",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__AgentCannotBeFund",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__SessionNotFound",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__NotSessionOwner",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__SessionAlreadyRevoked",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__NotDesignatedAgent",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__SessionRevoked",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__SessionExpired",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__InsufficientSessionAllowance",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__InsufficientTokenAllowance",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__NotFund",
    type: "error",
  },
  {
    inputs: [],
    name: "Aviv__NothingToWithdraw",
    type: "error",
  },
  {
    inputs: [
      { internalType: "address", name: "user", type: "address", indexed: true },
      { internalType: "uint256", name: "proofId", type: "uint256", indexed: true },
      { internalType: "uint64", name: "provenAt", type: "uint64" },
    ],
    name: "AccreditationProven",
    type: "event",
  },
  {
    inputs: [
      { internalType: "uint256", name: "sessionId", type: "uint256", indexed: true },
      { internalType: "address", name: "owner", type: "address", indexed: true },
      { internalType: "address", name: "agent", type: "address" },
      { internalType: "uint256", name: "maxAmount", type: "uint256" },
      { internalType: "uint64", name: "expiry", type: "uint64" },
    ],
    name: "SessionCreated",
    type: "event",
  },
  {
    inputs: [
      { internalType: "uint256", name: "sessionId", type: "uint256", indexed: true },
      { internalType: "address", name: "owner", type: "address", indexed: true },
      { internalType: "uint256", name: "remaining", type: "uint256" },
    ],
    name: "SessionRevoked",
    type: "event",
  },
  {
    inputs: [
      { internalType: "uint256", name: "sessionId", type: "uint256", indexed: true },
      { internalType: "address", name: "user", type: "address", indexed: true },
      { internalType: "address", name: "agent", type: "address", indexed: true },
      { internalType: "uint256", name: "amount", type: "uint256" },
      { internalType: "uint256", name: "spent", type: "uint256" },
      { internalType: "uint256", name: "maxAmount", type: "uint256" },
    ],
    name: "Paid",
    type: "event",
  },
  {
    inputs: [
      { internalType: "address", name: "to", type: "address", indexed: true },
      { internalType: "uint256", name: "amount", type: "uint256" },
    ],
    name: "FundWithdrawn",
    type: "event",
  },
  {
    inputs: [],
    name: "token",
    outputs: [{ internalType: "contract IERC20", name: "", type: "address" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "fund",
    outputs: [{ internalType: "address", name: "", type: "address" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "verifier",
    outputs: [
      { internalType: "contract IAccreditationVerifier", name: "", type: "address" },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [
      { internalType: "uint256[2]", name: "a", type: "uint256[2]" },
      { internalType: "uint256[2][2]", name: "b", type: "uint256[2][2]" },
      { internalType: "uint256[2]", name: "c", type: "uint256[2]" },
      { internalType: "uint256[2]", name: "pubSignals", type: "uint256[2]" },
    ],
    name: "proveAccreditation",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      { internalType: "address", name: "agent", type: "address" },
      { internalType: "uint256", name: "maxAmount", type: "uint256" },
      { internalType: "uint64", name: "durationSeconds", type: "uint64" },
    ],
    name: "createSession",
    outputs: [{ internalType: "uint256", name: "sessionId", type: "uint256" }],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint256", name: "sessionId", type: "uint256" }],
    name: "revokeSession",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      { internalType: "uint256", name: "sessionId", type: "uint256" },
      { internalType: "uint256", name: "amount", type: "uint256" },
    ],
    name: "pay",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [],
    name: "nextSessionId",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    name: "proofIdUsed",
    outputs: [{ internalType: "bool", name: "", type: "bool" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [
      { internalType: "address", name: "user", type: "address" },
    ],
    name: "accreditationOf",
    outputs: [
      { internalType: "bool", name: "valid", type: "bool" },
      { internalType: "uint256", name: "proofId", type: "uint256" },
      { internalType: "uint64", name: "provenAt", type: "uint64" },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint256", name: "sessionId", type: "uint256" }],
    name: "sessionOf",
    outputs: [
      { internalType: "bool", name: "exists", type: "bool" },
      { internalType: "bool", name: "revoked", type: "bool" },
      { internalType: "bool", name: "active", type: "bool" },
      { internalType: "address", name: "owner", type: "address" },
      { internalType: "address", name: "agent", type: "address" },
      { internalType: "uint256", name: "maxAmount", type: "uint256" },
      { internalType: "uint256", name: "spent", type: "uint256" },
      { internalType: "uint256", name: "remaining", type: "uint256" },
      { internalType: "uint64", name: "expiry", type: "uint64" },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint256", name: "sessionId", type: "uint256" }],
    name: "isSessionActive",
    outputs: [{ internalType: "bool", name: "", type: "bool" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint256", name: "sessionId", type: "uint256" }],
    name: "sessionRemaining",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
] as const;

/** ERC-20 surface the frontend needs. */
export const ERC20_ABI = [
  {
    inputs: [
      { internalType: "address", name: "owner", type: "address" },
      { internalType: "address", name: "spender", type: "address" },
    ],
    name: "allowance",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [
      { internalType: "address", name: "spender", type: "address" },
      { internalType: "uint256", name: "value", type: "uint256" },
    ],
    name: "approve",
    outputs: [{ internalType: "bool", name: "", type: "bool" }],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [{ internalType: "address", name: "account", type: "address" }],
    name: "balanceOf",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
] as const;
