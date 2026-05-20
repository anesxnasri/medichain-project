import { ethers } from 'ethers';
import axios from 'axios';
import ForwarderABI from '../abis/MediChainForwarder.json';

/**
 * GaslessHandler: Utility to handle EIP-712 signing and relaying
 * for Meta-Transactions (EIP-2771).
 */

const EIP712_DOMAIN_NAME = "MediChainForwarder";
const EIP712_DOMAIN_VERSION = "1";

/**
 * Sends a gasless transaction via the backend relayer.
 * 
 * Supports two calling conventions:
 *   1. (contractAddress, abi, functionName, args, signer)  — original
 *   2. (signer, contractInstance, functionName, args)       — shorthand
 *
 * @param {string|ethers.Signer} contractAddressOrSigner
 * @param {Array|ethers.Contract} abiOrContract
 * @param {string} functionName - The function to call
 * @param {Array} args - Arguments for the function
 * @param {ethers.Signer} [signerArg] - Only needed for calling convention 1
 */
export const sendGaslessTransaction = async (
    contractAddressOrSigner,
    abiOrContract,
    functionName,
    args,
    signerArg
) => {
    try {
        let contractAddress, contractInterface, signer;

        if (typeof contractAddressOrSigner === 'string') {
            // Convention 1: (contractAddress, abi, functionName, args, signer)
            contractAddress = contractAddressOrSigner;
            contractInterface = new ethers.Interface(abiOrContract);
            signer = signerArg;
        } else {
            // Convention 2: (signer, contractInstance, functionName, args)
            signer = contractAddressOrSigner;
            contractAddress = abiOrContract.target;
            contractInterface = abiOrContract.interface;
        }

        const from = await signer.getAddress();

        // Get chainId from our environment (always 31337 locally) so the signature matches Hardhat
        // regardless of what network Web3Auth's UI is connected to.
        const chainId = Number(import.meta.env.VITE_LOCAL_CHAIN_ID || "0x7a69");
        console.log("[GaslessHandler] Using chainId for signature:", chainId);


        // 1. Initialize Forwarder Contract
        const forwarderAddress = import.meta.env.VITE_FORWARDER_ADDRESS;
        const forwarder = new ethers.Contract(forwarderAddress, ForwarderABI.abi, signer);

        // 2. Encode function data
        const data = contractInterface.encodeFunctionData(functionName, args);

        // 3. Get Nonce from Forwarder (OZ v5 uses nonces(address))
        const nonce = await forwarder.nonces(from);

        // 4. Construct Request
        // gas limit: we provide a generous default or estimate
        const gas = 500000n;
        const deadline = Math.floor(Date.now() / 1000) + 3600; // 1 hour from now

        const request = {
            from,
            to: contractAddress,
            value: 0n,
            gas,
            nonce,
            deadline,
            data
        };

        // 5. Sign Typed Data (EIP-712)
        const domain = {
            name: EIP712_DOMAIN_NAME,
            version: EIP712_DOMAIN_VERSION,
            chainId: chainId,
            verifyingContract: forwarderAddress
        };

        const types = {
            ForwardRequest: [
                { name: 'from', type: 'address' },
                { name: 'to', type: 'address' },
                { name: 'value', type: 'uint256' },
                { name: 'gas', type: 'uint256' },
                { name: 'nonce', type: 'uint256' },
                { name: 'deadline', type: 'uint48' },
                { name: 'data', type: 'bytes' },
            ],
        };

        // signTypedData is the standard in ethers v6
        const signature = await signer.signTypedData(domain, types, request);

        // 6. Submit to Backend Relayer
        const relayerUrl = `${import.meta.env.VITE_API_URL}/relayer/forward`;

        console.log("[GaslessHandler] Submitting to relayer...", relayerUrl);

        // Ethers v6 BigInts need to be converted to strings for JSON
        const payload = {
            from: request.from,
            to: request.to,
            value: request.value.toString(),
            gas: request.gas.toString(),
            nonce: request.nonce.toString(),
            deadline: request.deadline,
            data: request.data,
            signature: signature
        };

        const response = await axios.post(relayerUrl, payload);

        if (response.data.success) {
            console.log("[GaslessHandler] Transaction successful:", response.data.txHash);
            return response.data.txHash;
        } else {
            throw new Error(response.data.error || "Relay failed");
        }
    } catch (error) {
        console.error("[GaslessHandler] Error:", error);
        throw error;
    }
};
