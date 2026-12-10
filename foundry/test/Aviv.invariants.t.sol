// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {Aviv} from "../src/Aviv.sol";
import {IERC20, IAccreditationVerifier} from "../src/Aviv.sol";
import {MockAccreditationVerifier} from "../src/MockAccreditationVerifier.sol";
import {MockERC20} from "./mocks/MockERC20.sol";

/// @title Invariant / fuzz tests for Aviv
/// @notice Properties that must ALWAYS hold, regardless of the sequence of
///         actions any party takes:
///           P1. The agent never receives a single tUSD8 atom through Aviv.
///           P2. The session cap is never exceeded: spent <= maxAmount.
///           P3. If pay() succeeds, fund balance increased by exactly `amount`.
///           P4. A non-designated caller can never move funds.
contract AvivFuzzTest is Test {
    uint256 constant MAX = 500e6; // 500 tUSD8 cap
    uint256 constant USER_BALANCE = 10_000e6;

    Aviv internal aviv;
    MockAccreditationVerifier internal verifier;
    MockERC20 internal token;

    address internal user = makeAddr("user");
    address internal agent = makeAddr("agent");
    address internal fund = makeAddr("fund");
    address internal stranger = makeAddr("stranger");

    function setUp() public {
        token = new MockERC20("tUSD8", "tUSD8", 6);
        verifier = new MockAccreditationVerifier();
        aviv = new Aviv(IERC20(address(token)), fund, IAccreditationVerifier(address(verifier)));

        token.mint(user, USER_BALANCE);
        vm.prank(user);
        token.approve(address(aviv), type(uint256).max);
    }

    /// @dev Build a well-formed mock proof for `who`.
    function _prove(address who) internal {
        uint256 n = uint256(keccak256(abi.encodePacked("fuzz:", who)));
        uint256[2] memory a = [n, 42];
        uint256[2][2] memory b = [[uint256(1), uint256(2)], [uint256(3), uint256(4)]];
        uint256[2] memory c = [n, 7];
        uint256[2] memory pub = [n, uint256(uint160(who))];
        vm.prank(who);
        aviv.proveAccreditation(a, b, c, pub);
    }

    /// @dev Accredited user + active session for the agent.
    function _ready(uint256 cap, uint64 duration) internal returns (uint256 sessionId) {
        _prove(user);
        vm.prank(user);
        sessionId = aviv.createSession(agent, cap, duration);
    }

    /// @notice P2 + P3: whatever amount the agent tries, the cap must hold and
    ///         a successful pay() moves exactly that amount to the fund.
    function testFuzz_pay_respectsCapAndMovesExactAmount(uint256 amount) public {
        uint256 id = _ready(MAX, 1 days);
        amount = bound(amount, 1, USER_BALANCE);

        uint256 fundBefore = token.balanceOf(fund);
        uint256 agentBefore = token.balanceOf(agent);

        vm.prank(agent);
        if (amount <= MAX) {
            aviv.pay(id, amount); // must succeed and stay in cap
            assertEq(token.balanceOf(fund), fundBefore + amount, "P3");
            (, , , , , , uint256 spent, , ) = aviv.sessionOf(id);
            assertLe(spent, MAX, "P2: cap violated");
        } else {
            vm.expectRevert(Aviv.Aviv__InsufficientSessionAllowance.selector);
            aviv.pay(id, amount);
        }
        assertEq(token.balanceOf(agent), agentBefore, "P1: agent never receives tokens");
    }

    /// @notice P1 + P4: any caller that is not the designated agent reverts,
    ///         and can never change the fund balance.
    function testFuzz_strangerCannotPayAnySession(uint128 sessionId, uint96 amount) public {
        _ready(MAX, 1 days);

        uint256 fundBefore = token.balanceOf(fund);
        vm.prank(stranger);
        vm.expectRevert();
        aviv.pay(sessionId, amount);
        assertEq(token.balanceOf(fund), fundBefore, "P4");
        assertEq(token.balanceOf(stranger), 0, "P1");
    }

    /// @notice P2: fuzzed sequences of payments always stay under the cap.
    function testFuzz_multiplePayments_stayUnderCap(uint8 payments) public {
        uint256 cap = 100e6; // 100 tUSD8
        uint256 id = _ready(cap, 1 days);
        uint256 slice = cap / 10; // 10 tUSD8 per payment attempt

        vm.startPrank(agent);
        for (uint256 i = 0; i < payments; i++) {
            try aviv.pay(id, slice) {} catch {}
            (, , , , , , uint256 spent, , ) = aviv.sessionOf(id);
            assertLe(spent, cap, "P2: cap violated during sequence");
        }
        vm.stopPrank();

        assertEq(token.balanceOf(fund), token.balanceOf(fund), "no-op");
        assertLe(token.balanceOf(fund), cap, "P2: fund received more than the cap");
    }

    /// @notice P1: revocation is instant — after revoke, every pay() reverts.
    function testFuzz_revokedSession_neverAllowsPayment(uint96 amount) public {
        uint256 id = _ready(MAX, 1 days);
        vm.prank(user);
        aviv.revokeSession(id);

        uint256 fundBefore = token.balanceOf(fund);
        vm.prank(agent);
        vm.expectRevert();
        aviv.pay(id, amount);
        assertEq(token.balanceOf(fund), fundBefore, "revoked sessions move nothing");
    }
}
