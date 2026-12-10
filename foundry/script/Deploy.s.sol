// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {Aviv} from "../src/Aviv.sol";
import {IERC20, IAccreditationVerifier} from "../src/Aviv.sol";
import {MockAccreditationVerifier} from "../src/MockAccreditationVerifier.sol";

interface IERC20Min {
    function balanceOf(address) external view returns (uint256);
}

/// @notice Deploys Aviv + MockAccreditationVerifier to a chosen network.
/// @dev    Usage:
///           forge script script/Deploy.s.sol --broadcast \
///             --rpc-url aevum --private-key $DEPLOYER_PK
///         Fund: https://faucet.qday.info
///         Swap in a real verifier: set VERIFIER_ADDRESS in .env to point at
///         an already-deployed snarkjs/Noir verifier and re-run; the script
///         will skip the mock deployment and use the real one.
contract DeployScript is Script {
    /// tUSD8 token on Aevum testnet (6 decimals).
    address constant TUSD8 = 0x456569838f1d43009A91ebA4263147Afd7233483;

    /// Where paid funds land. Override with FUND_ADDRESS in .env.
    address fund;

    function run() external returns (Aviv aviv) {
        fund = vm.envOr("FUND_ADDRESS", msg.sender);

        vm.startBroadcast();

        IAccreditationVerifierMin verifier;
        if (vm.envExists("VERIFIER_ADDRESS") && vm.envAddress("VERIFIER_ADDRESS") != address(0)) {
            // Use a real (Circom/Noir-generated) verifier deployed separately.
            verifier = IAccreditationVerifierMin(vm.envAddress("VERIFIER_ADDRESS"));
        } else {
            verifier = IAccreditationVerifierMin(address(new MockAccreditationVerifier()));
        }

        aviv = new Aviv(IERC20(TUSD8), fund, IAccreditationVerifier(address(verifier)));

        vm.stopBroadcast();

        console2.log("Verifier:", address(verifier));
        console2.log("Fund:    ", fund);
        console2.log("Aviv:    ", address(aviv));
    }
}

interface IAccreditationVerifierMin {
    function verifyProof(
        uint256[2] calldata,
        uint256[2][2] calldata,
        uint256[2] calldata,
        uint256[2] calldata
    ) external view returns (bool);
}
