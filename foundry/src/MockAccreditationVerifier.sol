// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

/// @notice Mock/stub Groth16 accreditation verifier for the Aevum Builder
///         Challenge demo.
///
///         Interface contract (must not change when going live):
///         - `pubSignals[0]` is the proof nullifier / proof id (single-use).
///         - `pubSignals[1]` is the user's address as a uint256 (binding).
///
///         The real verifier would be a snarkjs-generated `Groth16Verifier`
///         (Circom) or an Aztec/barretenberg-generated verifier (Noir). Both
///         compile to the same `verifyProof(a, b, c, pubSignals) returns (bool)`
///         shape, so swapping this stub for the real one is a one-line change
///         in the deployment script and zero changes in Aviv.sol.
///
///         STUB BEHAVIOUR (documented, intentional, for testnet demo only):
///         This stub does NOT check the pairing equation. It accepts a proof
///         if the public signals are well-formed:
///           - both pubSignals are non-zero,
///           - the "credential digest" encoded in `a` matches the "identity
///             commitment" encoded in `c` (a weak, gas-cheap stand-in for the
///             cryptographic binding the real circuit enforces).
///         This keeps the end-to-end flow demonstrable on-chain while making
///         it obvious in code that real ZK verification is out of scope here.
contract MockAccreditationVerifier {
    /// @notice Groth16-shaped entry point. See interface note above.
    function verifyProof(
        uint256[2] calldata a,
        uint256[2][2] calldata b,
        uint256[2] calldata c,
        uint256[2] calldata pubSignals
    ) external pure returns (bool) {
        // Public signals must be present and non-zero.
        if (pubSignals[0] == 0 || pubSignals[1] == 0) return false;

        // Stand-in for the circuit's internal consistency check: the
        // credential digest (first element of the proof's `a` point) must
        // match the identity commitment (first element of `c`). In the real
        // Groth16 verifier, this relation is enforced by the pairing
        // equation itself over the entire (a, b, c, pubSignals) tuple.
        if (a[0] == 0 || c[0] == 0) return false;
        if (a[0] != c[0]) return false;

        return true;
    }
}
