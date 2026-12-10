// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

/*//////////////////////////////////////////////////////////////
                        EXTERNAL INTERFACES
////////////////////////////////////////////////////////////////*/

/// @notice Minimal ERC-20 interface (tUSD8 on Aevum is a standard ERC-20).
interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/// @notice Groth16-style verifier interface, matching snarkjs-generated
///         `Groth16Verifier` contracts (`verifyProof(a, b, c, publicSignals)`).
///         Aviv only depends on the boolean, so swapping the mock verifier for
///         a real Circom/Noir-generated one is a drop-in replacement.
interface IAccreditationVerifier {
    function verifyProof(
        uint256[2] calldata a,
        uint256[2][2] calldata b,
        uint256[2] calldata c,
        uint256[2] calldata pubSignals
    ) external view returns (bool);
}

/*//////////////////////////////////////////////////////////////
                              AVIV
////////////////////////////////////////////////////////////////*/

/// @title Aviv — let an AI agent invest your tUSD8 into a private-credit
///        fund, without giving it your keys and without the fund ever
///        seeing your identity documents.
/// @notice One end-to-end flow on QDay Aevum testnet:
///         1. `proveAccreditation()` — the user submits a zero-knowledge proof
///            that they are accredited. No documents are stored anywhere: the
///            contract keeps one boolean per user, bound to their address and
///            protected against proof replay by a nullifier.
///         2. `createSession()` — the user grants a time-bound, spend-capped
///            session to a designated agent. The agent is just an address:
///            it keeps its own (unprivileged) key and never the user's.
///         3. `pay()` — the agent calls pay(); funds move directly from the
///            user's token balance to the fund. This only succeeds if BOTH
///            gates hold on-chain: a valid accreditation for the user AND an
///            active session within its limits.
///         4. `revokeSession()` — the user can kill a session instantly.
///
/// @dev    Design decisions worth knowing:
///         - Pull-payment: Aviv never holds custody between steps; `pay()`
///           uses `token.transferFrom(user, fund, amount)` against the user's
///           prior ERC-20 allowance to Aviv. Tokens can only ever land on
///           the fixed `fund` address, never on the agent.
///         - Proof binding: `pubSignals[1]` must equal the caller's address.
///           The binding check lives HERE (not only in the verifier), so it
///           survives the swap from the mock verifier to a real circuit.
///         - Replay protection: `pubSignals[0]` (the proof nullifier/ID) can
///           only ever be used once, chain-wide.
///         - Checks-effects-interactions: `Session.spent` is incremented
///           before the external ERC-20 call, so a hostile token or fund
///           cannot re-enter and overspend.
///         - EVM target is Shanghai (Aevum): no PUSH0/MCOPY/TSTORE opcodes
///           are emitted by this contract (plain Solidity 0.8.26 codegen).
contract Aviv {
    /*//////////////////////////////////////////////////////////////
                              CUSTOM ERRORS
    //////////////////////////////////////////////////////////////*/

    error Aviv__ZeroAddress();
    error Aviv__ZeroAmount();
    error Aviv__ZeroDuration();
    error Aviv__InvalidProof(); // verifier rejected the proof
    error Aviv__ProofNotBoundToCaller(); // pubSignals[1] != msg.sender
    error Aviv__ProofIdAlreadyUsed(); // nullifier replay
    error Aviv__NotProvenAccredited();
    error Aviv__AgentCannotBeOwner();
    error Aviv__AgentCannotBeFund();
    error Aviv__SessionNotFound();
    error Aviv__NotSessionOwner();
    error Aviv__SessionAlreadyRevoked();
    error Aviv__NotDesignatedAgent();
    error Aviv__SessionRevoked();
    error Aviv__SessionExpired();
    error Aviv__InsufficientSessionAllowance();
    error Aviv__InsufficientTokenAllowance(); // transferFrom returned false
    error Aviv__NotFund();
    error Aviv__NothingToWithdraw();

    /*//////////////////////////////////////////////////////////////
                                 EVENTS
    //////////////////////////////////////////////////////////////*/

    /// @notice Emitted when a user's accreditation proof is accepted.
    event AccreditationProven(address indexed user, uint256 indexed proofId, uint64 provenAt);

    /// @notice Emitted when a user grants an agent a session.
    event SessionCreated(
        uint256 indexed sessionId,
        address indexed owner,
        address indexed agent,
        uint256 maxAmount,
        uint64 expiry
    );

    /// @notice Emitted when a user revokes a session (instant kill-switch).
    event SessionRevoked(uint256 indexed sessionId, address indexed owner, uint256 remaining);

    /// @notice Emitted when an agent successfully moves tUSD8 into the fund.
    event Paid(
        uint256 indexed sessionId,
        address indexed user,
        address indexed agent,
        uint256 amount,
        uint256 spent,
        uint256 maxAmount
    );

    /// @notice Emitted when the fund treasury moves tokens out of the fund.
    event FundWithdrawn(address indexed to, uint256 amount);

    /*//////////////////////////////////////////////////////////////
                                 TYPES
    //////////////////////////////////////////////////////////////*/

    /// @notice Per-user accreditation state. Just a boolean + metadata:
    ///         the fund and the contract never learn WHY the user qualifies.
    struct Accreditation {
        bool valid;
        uint256 proofId; // nullifier of the accepted proof (for audits/UI)
        uint64 provenAt;
    }

    /// @notice A delegated spending window for one agent.
    struct Session {
        bool exists;
        bool revoked;
        address owner; // the user whose money may move
        address agent; // the only address allowed to call pay() on it
        uint256 maxAmount; // hard cap, in token base units
        uint256 spent; // how much has already moved under this session
        uint64 expiry; // block.timestamp after which the session is dead
    }

    /*//////////////////////////////////////////////////////////////
                                 STORAGE
    //////////////////////////////////////////////////////////////*/

    /// @notice The tUSD8 token this contract may pull (immutable).
    IERC20 public immutable token;

    /// @notice The private-credit fund treasury. The ONLY address tokens
    ///         can ever be pushed to via pay(). Immutable by design.
    address public immutable fund;

    /// @notice ZK verifier for accreditation proofs (swappable stub).
    IAccreditationVerifier public immutable verifier;

    /// @notice user => accreditation state.
    mapping(address => Accreditation) private _accreditations;

    /// @notice sessionId => session state.
    mapping(uint256 => Session) private _sessions;

    /// @notice nullifier => used. Prevents replaying one proof forever.
    mapping(uint256 => bool) public proofIdUsed;

    /// @notice Counter for session ids (starts at 1; 0 means "no session").
    uint256 public nextSessionId = 1;

    /*//////////////////////////////////////////////////////////////
                               CONSTRUCTOR
    //////////////////////////////////////////////////////////////*/

    /// @param token_      the tUSD8 contract (base units, 6 decimals)
    /// @param fund_       the fund treasury address
    /// @param verifier_   the accreditation ZK verifier (mock in the demo)
    constructor(IERC20 token_, address fund_, IAccreditationVerifier verifier_) {
        if (address(token_) == address(0) || fund_ == address(0) || address(verifier_) == address(0)) {
            revert Aviv__ZeroAddress();
        }
        token = token_;
        fund = fund_;
        verifier = verifier_;
    }

    /*//////////////////////////////////////////////////////////////
                       STEP 1 — PROVE ACCREDITATION
    //////////////////////////////////////////////////////////////*/

    /// @notice Submit a ZK proof of accreditation. On success the caller is
    ///         marked accredited until further notice. The proof's second
    ///         public signal MUST be the caller's own address, and its first
    ///         public signal (a nullifier) is consumed so it cannot be reused.
    /// @dev    With the shipped `MockAccreditationVerifier`, this is a stub:
    ///         the verifier accepts any well-formed input. Everything else —
    ///         binding, replay protection, session gating — is real. See
    ///         README "Swapping in a real circuit" for the Circom/Noir path.
    function proveAccreditation(
        uint256[2] calldata a,
        uint256[2][2] calldata b,
        uint256[2] calldata c,
        uint256[2] calldata pubSignals
    ) external {
        // Gate 1a: the verifier accepts the proof.
        if (!verifier.verifyProof(a, b, c, pubSignals)) revert Aviv__InvalidProof();

        // Gate 1b: the proof is about THIS user. The binding is enforced
        // here in the core contract so it stays true even when a real
        // verifier replaces the stub.
        if (pubSignals[1] != uint256(uint160(msg.sender))) revert Aviv__ProofNotBoundToCaller();

        // Gate 1c: nullifier must be fresh — proofs are single-use.
        uint256 proofId = pubSignals[0];
        if (proofId == 0 || proofIdUsed[proofId]) revert Aviv__ProofIdAlreadyUsed();
        proofIdUsed[proofId] = true;

        _accreditations[msg.sender] = Accreditation({valid: true, proofId: proofId, provenAt: uint64(block.timestamp)});

        emit AccreditationProven(msg.sender, proofId, uint64(block.timestamp));
    }

    /*//////////////////////////////////////////////////////////////
                     STEP 2 — GRANT AN AGENT SESSION
    //////////////////////////////////////////////////////////////*/

    /// @notice Grant `agent` permission to move up to `maxAmount` of the
    ///         caller's tUSD8 into the fund, until `expiry`. Requires the
    ///         caller to be accredited first.
    /// @param  agent           the AI agent's own address (agent keys stay
    ///                         with the agent; Aviv never touches them)
    /// @param  maxAmount       hard spend cap in token base units
    /// @param  durationSeconds how long the session lives from now
    /// @return sessionId       id of the created session
    function createSession(address agent, uint256 maxAmount, uint64 durationSeconds) external returns (uint256 sessionId) {
        Accreditation memory acc = _accreditations[msg.sender];
        if (!acc.valid) revert Aviv__NotProvenAccredited();

        if (agent == address(0)) revert Aviv__ZeroAddress();
        if (agent == msg.sender) revert Aviv__AgentCannotBeOwner();
        if (agent == fund) revert Aviv__AgentCannotBeFund();
        if (maxAmount == 0) revert Aviv__ZeroAmount();
        if (durationSeconds == 0) revert Aviv__ZeroDuration();

        sessionId = nextSessionId++;
        uint64 expiry = uint64(block.timestamp) + durationSeconds;

        _sessions[sessionId] = Session({
            exists: true,
            revoked: false,
            owner: msg.sender,
            agent: agent,
            maxAmount: maxAmount,
            spent: 0,
            expiry: expiry
        });

        emit SessionCreated(sessionId, msg.sender, agent, maxAmount, expiry);
    }

    /*//////////////////////////////////////////////////////////////
                      STEP 4 — INSTANT REVOCATION
    //////////////////////////////////////////////////////////////*/

    /// @notice Revoke a session immediately. Only the owner can do this, and
    ///         it takes effect the moment the transaction is mined — any
    ///         in-flight pay() from the agent after that simply reverts.
    function revokeSession(uint256 sessionId) external {
        Session storage s = _sessions[sessionId];
        if (!s.exists) revert Aviv__SessionNotFound();
        if (msg.sender != s.owner) revert Aviv__NotSessionOwner();
        if (s.revoked) revert Aviv__SessionAlreadyRevoked();

        s.revoked = true;

        emit SessionRevoked(sessionId, msg.sender, s.maxAmount - s.spent);
    }

    /*//////////////////////////////////////////////////////////////
                     STEP 3 — THE AGENT PAYS THE FUND
    //////////////////////////////////////////////////////////////*/

    /// @notice The single money-movement path. Callable ONLY by the
    ///         session's designated agent. All gates are checked on-chain,
    ///         in this order: designated agent → session alive → not expired
    ///         → user still accredited → amount within the remaining cap.
    ///         Funds are pulled from the user's pre-approved tUSD8 balance
    ///         and pushed straight to the fund. The agent can never redirect
    ///         money anywhere else — `fund` is immutable.
    /// @param  sessionId  the session the agent is acting under
    /// @param  amount     how much tUSD8 to move (base units)
    function pay(uint256 sessionId, uint256 amount) external {
        Session storage s = _sessions[sessionId];

        // --- Session gates -------------------------------------------------
        if (!s.exists) revert Aviv__SessionNotFound();
        if (msg.sender != s.agent) revert Aviv__NotDesignatedAgent();
        if (s.revoked) revert Aviv__SessionRevoked();
        if (block.timestamp >= s.expiry) revert Aviv__SessionExpired();

        // --- Accreditation gate -------------------------------------------
        if (!_accreditations[s.owner].valid) revert Aviv__NotProvenAccredited();

        // --- Spend-cap gate ------------------------------------------------
        if (amount == 0) revert Aviv__ZeroAmount();
        if (s.spent + amount > s.maxAmount) revert Aviv__InsufficientSessionAllowance();

        // Effects before interactions: a hostile token or a re-entrant fund
        // cannot exploit this path to overspend the session.
        s.spent += amount;

        // Interaction: user -> fund, via the user's allowance to Aviv.
        // The agent has no allowance and receives nothing.
        if (!token.transferFrom(s.owner, fund, amount)) revert Aviv__InsufficientTokenAllowance();

        emit Paid(sessionId, s.owner, msg.sender, amount, s.spent, s.maxAmount);
    }

    /*//////////////////////////////////////////////////////////////
                          FUND TREASURY EXIT
    //////////////////////////////////////////////////////////////*/

    /// @notice Lets the fund treasury sweep its tUSD8 out to `to`.
    ///         Only the fund address itself can call this.
    function withdrawTo(address to, uint256 amount) external {
        if (msg.sender != fund) revert Aviv__NotFund();
        if (to == address(0)) revert Aviv__ZeroAddress();
        uint256 bal = token.balanceOf(address(this));
        if (amount == 0 || bal < amount) revert Aviv__NothingToWithdraw();

        if (!token.transfer(to, amount)) revert Aviv__InsufficientTokenAllowance();
        emit FundWithdrawn(to, amount);
    }

    /*//////////////////////////////////////////////////////////////
                                 VIEWS
    //////////////////////////////////////////////////////////////*/

    /// @notice Accreditation state of a user (public: boolean + metadata).
    function accreditationOf(address user) external view returns (bool valid, uint256 proofId, uint64 provenAt) {
        Accreditation memory a = _accreditations[user];
        return (a.valid, a.proofId, a.provenAt);
    }

    /// @notice Full session record (for UI + receipts).
    function sessionOf(uint256 sessionId)
        external
        view
        returns (
            bool exists,
            bool revoked,
            bool active,
            address owner,
            address agent,
            uint256 maxAmount,
            uint256 spent,
            uint256 remaining,
            uint64 expiry
        )
    {
        Session storage s = _sessions[sessionId];
        bool isActive = s.exists && !s.revoked && block.timestamp < s.expiry;
        return (s.exists, s.revoked, isActive, s.owner, s.agent, s.maxAmount, s.spent, s.maxAmount - s.spent, s.expiry);
    }

    /// @notice Convenience view: can the agent still spend, and how much?
    function sessionRemaining(uint256 sessionId) external view returns (uint256) {
        Session storage s = _sessions[sessionId];
        if (!s.exists || s.revoked || block.timestamp >= s.expiry) return 0;
        return s.maxAmount - s.spent;
    }

    /// @notice Convenience view: is a session currently usable for pay()?
    function isSessionActive(uint256 sessionId) external view returns (bool) {
        Session storage s = _sessions[sessionId];
        return s.exists && !s.revoked && block.timestamp < s.expiry;
    }
}
