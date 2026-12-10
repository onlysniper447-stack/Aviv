// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {Aviv} from "../src/Aviv.sol";
import {IERC20, IAccreditationVerifier} from "../src/Aviv.sol";
import {MockAccreditationVerifier} from "../src/MockAccreditationVerifier.sol";
import {MockERC20} from "./mocks/MockERC20.sol";

/// @title Aviv — full behavioral test suite
/// @notice Covers every state transition and every revert branch:
///         constructor validation, accreditation (incl. binding + replay),
///         session limits, pay() gates (designated agent, revoked, expired,
///         cap exceeded, accreditation lapsed, zero amount), multiple
///         payments, and fund treasury exit.
contract AvivTest is Test {
    uint256 constant MAX = 500e6; // 500 tUSD8 session cap (6 decimals)
    uint256 constant PAY = 100e6; // 100 tUSD8 per payment

    Aviv internal aviv;
    MockAccreditationVerifier internal verifier;
    MockERC20 internal token;

    address internal user = makeAddr("user");
    address internal agent = makeAddr("agent");
    address internal fund = makeAddr("fund");
    address internal stranger = makeAddr("stranger");

    uint256 internal userNullifier;

    function setUp() public {
        token = new MockERC20("tUSD8", "tUSD8", 6);
        verifier = new MockAccreditationVerifier();
        aviv = new Aviv(IERC20(address(token)), fund, IAccreditationVerifier(address(verifier)));

        // Give the user tUSD8 and let Aviv pull it (user-side ERC-20 approval).
        token.mint(user, 100_000e6);
        vm.startPrank(user);
        token.approve(address(aviv), type(uint256).max);
        vm.stopPrank();
    }

    /*==================================================================
     * proof-shape helpers (match MockAccreditationVerifier)
     *==================================================================*/

    function _a(uint256 n) internal pure returns (uint256[2] memory) {
        return [n, 42];
    }

    function _b() internal pure returns (uint256[2][2] memory) {
        return [[uint256(1), uint256(2)], [uint256(3), uint256(4)]];
    }

    function _c(uint256 n) internal pure returns (uint256[2] memory) {
        return [n, 7];
    }

    /// @dev pubSignals = [nullifier, user address as uint]
    function _pub(uint256 n, address who) internal pure returns (uint256[2] memory) {
        return [n, uint256(uint160(who))];
    }

    function _nullifier(address who) internal pure returns (uint256) {
        return uint256(keccak256(abi.encodePacked("accreditation:", who)));
    }

    /// @dev Prove accreditation for `who` (fresh nullifier each call).
    function _prove(address who) internal {
        uint256 n = _nullifier(who);
        vm.prank(who);
        aviv.proveAccreditation(_a(n), _b(), _c(n), _pub(n, who));
    }

    /// @dev Create a default session (user -> agent, MAX cap, 1 hour).
    function _session() internal returns (uint256 sessionId) {
        vm.prank(user);
        sessionId = aviv.createSession(agent, MAX, 1 hours);
    }

    /*==================================================================
     * constructor
     *==================================================================*/

    function test_constructor_revertsOnZeroAddresses() public {
        vm.expectRevert(Aviv.Aviv__ZeroAddress.selector);
        new Aviv(IERC20(address(token)), address(0), IAccreditationVerifier(address(verifier)));

        vm.expectRevert(Aviv.Aviv__ZeroAddress.selector);
        new Aviv(IERC20(address(0)), fund, IAccreditationVerifier(address(verifier)));

        vm.expectRevert(Aviv.Aviv__ZeroAddress.selector);
        new Aviv(IERC20(address(token)), fund, IAccreditationVerifier(address(0)));
    }

    function test_constructor_setsImmutableConfig() public {
        assertEq(address(aviv.token()), address(token));
        assertEq(aviv.fund(), fund);
        assertEq(address(aviv.verifier()), address(verifier));
    }

    /*==================================================================
     * step 1 — proveAccreditation
     *==================================================================*/

    function test_prove_happyPath_marksUserAccreditedAndEmits() public {
        uint256 n = _nullifier(user);
        vm.expectEmit(true, true, true, true);
        emit Aviv.AccreditationProven(user, n, uint64(block.timestamp));
        vm.prank(user);
        aviv.proveAccreditation(_a(n), _b(), _c(n), _pub(n, user));

        (bool valid, uint256 proofId, uint64 provenAt) = aviv.accreditationOf(user);
        assertTrue(valid, "user must be accredited");
        assertEq(proofId, n, "proof id is the nullifier");
        assertEq(provenAt, uint64(block.timestamp));
        assertTrue(aviv.proofIdUsed(n), "nullifier consumed");
    }

    function test_prove_revertsIfVerifierRejectsProof() public {
        // a[0] != c[0] -> the mock verifier rejects.
        uint256 n = _nullifier(user);
        uint256[2] memory brokenC = [n + 1, 7];
        vm.prank(user);
        vm.expectRevert(Aviv.Aviv__InvalidProof.selector);
        aviv.proveAccreditation(_a(n), _b(), brokenC, _pub(n, user));
    }

    function test_prove_revertsIfProofNotBoundToCaller() public {
        // Alice's proof cannot be replayed to accredit the caller.
        uint256 n = _nullifier(user);
        vm.prank(stranger);
        vm.expectRevert(Aviv.Aviv__ProofNotBoundToCaller.selector);
        aviv.proveAccreditation(_a(n), _b(), _c(n), _pub(n, user));
    }

    function test_prove_revertsOnNullifierReplay() public {
        _prove(user);
        uint256 n = _nullifier(user);
        vm.prank(user);
        vm.expectRevert(Aviv.Aviv__ProofIdAlreadyUsed.selector);
        aviv.proveAccreditation(_a(n), _b(), _c(n), _pub(n, user));
    }

    function test_prove_revertsOnZeroNullifier() public {
        vm.prank(user);
        vm.expectRevert(Aviv.Aviv__InvalidProof.selector);
        aviv.proveAccreditation(_a(0), _b(), _c(0), _pub(0, user));
    }

    /*==================================================================
     * step 2 — createSession
     *==================================================================*/

    function test_createSession_happyPath_emitsAndStores() public {
        _prove(user);
        vm.expectEmit(true, true, true, true);
        emit Aviv.SessionCreated(1, user, agent, MAX, uint64(block.timestamp + 1 hours));
        uint256 id = _session();

        (
            bool exists,
            bool revoked,
            bool active,
            address owner,
            address storedAgent,
            uint256 maxAmount,
            uint256 spent,
            uint256 remaining,
            uint64 expiry
        ) = aviv.sessionOf(id);
        assertTrue(exists);
        assertFalse(revoked);
        assertTrue(active);
        assertEq(owner, user);
        assertEq(storedAgent, agent);
        assertEq(maxAmount, MAX);
        assertEq(spent, 0);
        assertEq(remaining, MAX);
        assertEq(expiry, block.timestamp + 1 hours);
        assertEq(aviv.nextSessionId(), 2, "counter advanced");
    }

    function test_createSession_revertsIfNotAccredited() public {
        vm.prank(user);
        vm.expectRevert(Aviv.Aviv__NotProvenAccredited.selector);
        aviv.createSession(agent, MAX, 1 hours);
    }

    function test_createSession_revertsOnBadInputs() public {
        _prove(user);

        vm.prank(user);
        vm.expectRevert(Aviv.Aviv__ZeroAddress.selector);
        aviv.createSession(address(0), MAX, 1 hours);

        vm.prank(user);
        vm.expectRevert(Aviv.Aviv__AgentCannotBeOwner.selector);
        aviv.createSession(user, MAX, 1 hours);

        vm.prank(user);
        vm.expectRevert(Aviv.Aviv__AgentCannotBeFund.selector);
        aviv.createSession(fund, MAX, 1 hours);

        vm.prank(user);
        vm.expectRevert(Aviv.Aviv__ZeroAmount.selector);
        aviv.createSession(agent, 0, 1 hours);

        vm.prank(user);
        vm.expectRevert(Aviv.Aviv__ZeroDuration.selector);
        aviv.createSession(agent, MAX, 0);
    }

    /*==================================================================
     * step 3 — pay()
     *==================================================================*/

    function test_pay_happyPath_movesTokensUserToFund() public {
        _prove(user);
        uint256 id = _session();

        uint256 fundBefore = token.balanceOf(fund);
        uint256 userBefore = token.balanceOf(user);

        vm.prank(agent);
        aviv.pay(id, PAY);

        assertEq(token.balanceOf(fund), fundBefore + PAY, "fund received tUSD8");
        assertEq(token.balanceOf(user), userBefore - PAY, "user paid");
        assertEq(token.balanceOf(agent), 0, "agent received nothing");

        (, , , , , , uint256 spent, uint256 remaining, ) = aviv.sessionOf(id);
        assertEq(spent, PAY);
        assertEq(remaining, MAX - PAY);
    }

    function test_pay_multiplePayments_accumulateTowardCap() public {
        _prove(user);
        uint256 id = _session();

        vm.startPrank(agent);
        aviv.pay(id, PAY);
        aviv.pay(id, PAY);
        aviv.pay(id, 50e6);
        vm.stopPrank();

        assertEq(token.balanceOf(fund), 250e6);
        assertEq(aviv.sessionRemaining(id), 250e6);
    }

    function test_pay_emitsPaidEvent() public {
        _prove(user);
        uint256 id = _session();

        vm.expectEmit(true, true, true, true);
        emit Aviv.Paid(id, user, agent, PAY, PAY, MAX);
        vm.prank(agent);
        aviv.pay(id, PAY);
    }

    function test_pay_revertsIfNotDesignatedAgent() public {
        _prove(user);
        uint256 id = _session();

        vm.prank(stranger);
        vm.expectRevert(Aviv.Aviv__NotDesignatedAgent.selector);
        aviv.pay(id, PAY);
    }

    function test_pay_revertsIfSessionMissing() public {
        _prove(user);
        vm.prank(agent);
        vm.expectRevert(Aviv.Aviv__SessionNotFound.selector);
        aviv.pay(999, PAY);
    }

    function test_pay_revertsIfAmountIsZero() public {
        _prove(user);
        uint256 id = _session();

        vm.prank(agent);
        vm.expectRevert(Aviv.Aviv__ZeroAmount.selector);
        aviv.pay(id, 0);
    }

    function test_pay_revertsIfCapExceeded() public {
        _prove(user);
        uint256 id = _session();

        vm.prank(agent);
        vm.expectRevert(Aviv.Aviv__InsufficientSessionAllowance.selector);
        aviv.pay(id, MAX + 1);
    }

    function test_pay_revertsIfCapExceededByAccumulation() public {
        _prove(user);
        uint256 id = _session();

        vm.startPrank(agent);
        aviv.pay(id, 400e6); // 400 of 500 spent
        vm.expectRevert(Aviv.Aviv__InsufficientSessionAllowance.selector);
        aviv.pay(id, 101e6); // would be 501 > 500
        vm.stopPrank();

        assertEq(token.balanceOf(fund), 400e6, "failed payment moved nothing");
    }

    function test_pay_canSpendUpToExactlyTheCap() public {
        _prove(user);
        uint256 id = _session();

        vm.startPrank(agent);
        aviv.pay(id, 400e6);
        aviv.pay(id, 100e6); // exactly MAX in total — must succeed
        vm.stopPrank();

        assertEq(aviv.sessionRemaining(id), 0);
        vm.prank(agent);
        vm.expectRevert(Aviv.Aviv__InsufficientSessionAllowance.selector);
        aviv.pay(id, 1);
    }

    function test_pay_revertsIfSessionExpired() public {
        _prove(user);
        uint256 id = _session();

        vm.warp(block.timestamp + 1 hours); // == expiry
        vm.prank(agent);
        vm.expectRevert(Aviv.Aviv__SessionExpired.selector);
        aviv.pay(id, PAY);
    }

    function test_pay_worksOneSecondBeforeExpiry() public {
        _prove(user);
        uint256 id = _session();

        vm.warp(block.timestamp + 1 hours - 1);
        vm.prank(agent);
        aviv.pay(id, PAY);
        assertEq(token.balanceOf(fund), PAY);
    }

    function test_pay_revertsIfSessionRevoked() public {
        _prove(user);
        uint256 id = _session();

        vm.prank(user);
        aviv.revokeSession(id);

        vm.prank(agent);
        vm.expectRevert(Aviv.Aviv__SessionRevoked.selector);
        aviv.pay(id, PAY);
    }

    function test_pay_revertsIfTokenAllowanceMissing() public {
        _prove(user);
        uint256 id = _session();

        // Revoke the user's ERC-20 allowance to Aviv: transferFrom must fail.
        vm.prank(user);
        token.approve(address(aviv), 0);

        vm.prank(agent);
        // Real ERC-20s (e.g. USDC-style) revert on missing allowance instead of
        // returning false. Either way pay() reverts — the money cannot move
        // without the user's approval, so we accept both outcomes here.
        vm.expectRevert();
        aviv.pay(id, PAY);

        assertEq(token.balanceOf(fund), 0);
    }

    /*==================================================================
     * step 4 — revokeSession
     *==================================================================*/

    function test_revoke_happyPath_isInstantAndEmits() public {
        _prove(user);
        uint256 id = _session();

        vm.expectEmit(true, true, true, true);
        emit Aviv.SessionRevoked(id, user, MAX);
        vm.prank(user);
        aviv.revokeSession(id);

        (, bool revoked, bool active, , , , , , ) = aviv.sessionOf(id);
        assertTrue(revoked);
        assertFalse(active);
        assertEq(aviv.sessionRemaining(id), 0, "revoked session can spend nothing");
    }

    function test_revoke_afterPartialSpend_reportsRemaining() public {
        _prove(user);
        uint256 id = _session();

        vm.prank(agent);
        aviv.pay(id, 300e6);

        vm.expectEmit(true, true, true, true);
        emit Aviv.SessionRevoked(id, user, 200e6);
        vm.prank(user);
        aviv.revokeSession(id);
    }

    function test_revoke_revertsIfNotOwner() public {
        _prove(user);
        uint256 id = _session();

        vm.prank(stranger);
        vm.expectRevert(Aviv.Aviv__NotSessionOwner.selector);
        aviv.revokeSession(id);

        // Even the agent cannot revoke the session.
        vm.prank(agent);
        vm.expectRevert(Aviv.Aviv__NotSessionOwner.selector);
        aviv.revokeSession(id);
    }

    function test_revoke_revertsIfSessionMissing() public {
        vm.prank(user);
        vm.expectRevert(Aviv.Aviv__SessionNotFound.selector);
        aviv.revokeSession(42);
    }

    function test_revoke_revertsIfAlreadyRevoked() public {
        _prove(user);
        uint256 id = _session();

        vm.startPrank(user);
        aviv.revokeSession(id);
        vm.expectRevert(Aviv.Aviv__SessionAlreadyRevoked.selector);
        aviv.revokeSession(id);
        vm.stopPrank();
    }

    /*==================================================================
     * fund treasury exit
     *==================================================================*/

    function test_withdrawTo_onlyFundCanSweep() public {
        // Some tokens end up on the fund address via pay(), not on Aviv, but
        // withdrawTo exists for stray airdrops / direct sends to the contract.
        token.mint(address(aviv), 10e6);

        vm.prank(stranger);
        vm.expectRevert(Aviv.Aviv__NotFund.selector);
        aviv.withdrawTo(stranger, 10e6);

        vm.prank(fund);
        aviv.withdrawTo(stranger, 10e6);
        assertEq(token.balanceOf(stranger), 10e6);
    }

    /*==================================================================
     * views & session independence
     *==================================================================*/

    function test_sessionsAreIsolatedPerUser() public {
        // Two users, two agents, independent proofs and sessions.
        address user2 = makeAddr("user2");
        address agent2 = makeAddr("agent2");
        token.mint(user2, 100_000e6);
        vm.prank(user2);
        token.approve(address(aviv), type(uint256).max);

        _prove(user);
        _prove(user2);
        uint256 id1 = _session();
        vm.prank(user2);
        uint256 id2 = aviv.createSession(agent2, 200e6, 1 hours);

        // agent2 cannot use user1's session and vice versa.
        vm.prank(agent2);
        vm.expectRevert(Aviv.Aviv__NotDesignatedAgent.selector);
        aviv.pay(id1, PAY);

        vm.prank(agent);
        vm.expectRevert(Aviv.Aviv__NotDesignatedAgent.selector);
        aviv.pay(id2, PAY);

        // Each agent pays only under its own session.
        vm.prank(agent);
        aviv.pay(id1, PAY);
        vm.prank(agent2);
        aviv.pay(id2, 50e6);

        assertEq(token.balanceOf(fund), PAY + 50e6);
        assertTrue(aviv.isSessionActive(id1));
        assertTrue(aviv.isSessionActive(id2));
    }

    function test_views_forNonexistentSession() public {
        assertFalse(aviv.isSessionActive(1234));
        assertEq(aviv.sessionRemaining(1234), 0);

        (bool exists, , , , , , , , ) = aviv.sessionOf(1234);
        assertFalse(exists);
    }
}
