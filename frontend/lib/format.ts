import { TUSD8_DECIMALS } from "./chain";

/** Format a tUSD8 base-unit amount as a human string, e.g. 12_500_000 -> "12.5". */
export function fmtUsd(base: bigint): string {
  const whole = base / 10n ** BigInt(TUSD8_DECIMALS);
  const frac = base % 10n ** BigInt(TUSD8_DECIMALS);
  if (frac === 0n) return whole.toString();
  const fracStr = frac.toString().padStart(TUSD8_DECIMALS, "0").replace(/0+$/, "");
  return `${whole}.${fracStr}`;
}

/** Parse a human amount ("12.5") into 6-decimal base units. Returns 0n if invalid. */
export function parseUsd(input: string): bigint {
  const trimmed = input.trim();
  if (trimmed === "" || trimmed === ".") return 0n;
  const [wholeStr, fracStrRaw] = trimmed.split(".");
  if (wholeStr === undefined || /[^\d]/.test(wholeStr)) return 0n;
  if (fracStrRaw !== undefined && /[^\d]/.test(fracStrRaw)) return 0n;
  const frac = (fracStrRaw ?? "").slice(0, TUSD8_DECIMALS).padEnd(TUSD8_DECIMALS, "0");
  return BigInt(wholeStr || "0") * 10n ** BigInt(TUSD8_DECIMALS) + BigInt(frac || "0");
}

/** Shorten an address: 0x1234…abcd */
export function short(addr?: `0x${string}` | null): string {
  if (!addr) return "—";
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

/** Human-friendly relative time ("in 42 min", "3 h ago", "expired 2 d ago"). */
export function relTime(unixSeconds: bigint | number, now = Date.now()): string {
  const t = Number(unixSeconds) * 1000;
  const diff = t - now;
  const absSec = Math.abs(diff) / 1000;
  const fmt = (n: number, unit: string) =>
    `${Math.round(n)} ${unit}${Math.round(n) === 1 ? "" : "s"}`;
  let span: string;
  if (absSec < 60) span = fmt(absSec, "sec");
  else if (absSec < 3600) span = fmt(absSec / 60, "min");
  else if (absSec < 86400) span = fmt(absSec / 3600, "hr");
  else span = fmt(absSec / 86400, "day");
  return diff >= 0 ? `in ${span}` : `${span} ago`;
}

/**
 * Turn raw contract-revert data into a plain-language message. Everything the
 * UI surfaces to the user goes through here — no hex soup, ever.
 */
export function explainRevert(err: unknown): string {
  const raw = (err as { message?: string })?.message ?? String(err);

  // Custom error selectors from Aviv.sol
  const table: Array<[string, string]> = [
    ["Aviv__InvalidProof", "That proof was rejected. Please generate it again and resubmit."],
    ["Aviv__ProofNotBoundToCaller", "This proof belongs to a different wallet. Reconnect the wallet it was made for."],
    ["Aviv__ProofIdAlreadyUsed", "This proof was already used once. Proof proofs are single-use — generate a fresh one."],
    ["Aviv__NotProvenAccredited", "You need to prove accreditation before granting a session."],
    ["Aviv__AgentCannotBeOwner", "The agent address can't be your own wallet."],
    ["Aviv__AgentCannotBeFund", "The agent address can't be the fund itself."],
    ["Aviv__SessionNotFound", "That session doesn't exist."],
    ["Aviv__NotSessionOwner", "Only the session owner can do that."],
    ["Aviv__SessionAlreadyRevoked", "This session was already revoked."],
    ["Aviv__NotDesignatedAgent", "Only the session's designated agent can call pay()."],
    ["Aviv__SessionRevoked", "This session was revoked — payments are frozen."],
    ["Aviv__SessionExpired", "This session has expired. Grant a new one if you still want the agent to pay."],
    ["Aviv__InsufficientSessionAllowance", "That amount is over the session's spending cap."],
    ["Aviv__InsufficientTokenAllowance", "Aviv isn't allowed to move that many tUSD8 — approve a higher allowance first."],
    ["Aviv__ZeroAddress", "Please pick a valid address."],
    ["Aviv__ZeroAmount", "The amount must be greater than zero."],
    ["Aviv__ZeroDuration", "The session length must be greater than zero."],
  ];
  for (const [name, msg] of table) if (raw.includes(name)) return msg;

  if (/insufficient allowance/i.test(raw))
    return "Your tUSD8 allowance for Aviv is too low. Raise it first.";
  if (/insufficient funds/i.test(raw))
    return "Not enough tQDAY in your wallet for the transaction fee. Top up at the faucet.";
  if (/user rejected|denied/i.test(raw))
    return "You cancelled the request in your wallet.";
  if (/chain/i.test(raw) && /switch|add/i.test(raw))
    return "Wrong network. Switch your wallet to QDay Aevum Testnet.";

  return "Something went wrong sending the transaction. Check the explorer link and try again.";
}
