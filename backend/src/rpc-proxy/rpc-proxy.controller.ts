import { Controller, Post, Body, HttpStatus, HttpException, Res, Req } from '@nestjs/common';
import type { Response, Request } from 'express';

/**
 * RPC Proxy Controller
 *
 * Proxies JSON-RPC requests from the Web3Auth iframe to the local Hardhat node.
 *
 * WHY: Web3Auth runs inside an iframe at https://wallet.web3auth.io.
 * Browsers block cross-origin requests from this iframe to http://localhost:8545.
 * This proxy receives RPC calls at http://localhost:3000/rpc-proxy (which has
 * CORS configured for all origins) and forwards them to the Hardhat node.
 */
@Controller('rpc-proxy')
export class RpcProxyController {
    private readonly rpcTarget: string;

    constructor() {
        this.rpcTarget =
            process.env.HARDHAT_RPC_URL ||
            process.env.RPC_URL ||
            'http://127.0.0.1:8545';
    }

    @Post()
    async proxyRpc(
        @Body() body: any,
        @Res() res: Response,
        @Req() req: Request,
    ) {
        try {
            // STEP 1: Log incoming request
            console.log('[RPC-PROXY] ========== INCOMING REQUEST ==========');
            console.log('[RPC-PROXY] >>> Incoming request body:', JSON.stringify(body));
            console.log('[RPC-PROXY] >>> req.body exists?', !!req.body);
            console.log('[RPC-PROXY] >>> req.body keys:', Object.keys(req.body || {}));
            console.log('[RPC-PROXY] >>> Request headers:', {
                'content-type': req.headers['content-type'],
                'origin': req.headers['origin'],
            });

            // Check if req.body is empty or undefined
            if (!body || typeof body !== 'object' || Object.keys(body).length === 0) {
                console.error('[RPC-PROXY] ERROR: req.body is empty or undefined');
                console.error('[RPC-PROXY] ERROR: Body value:', body);
                console.error('[RPC-PROXY] ERROR: Body type:', typeof body);
                console.error('[RPC-PROXY] ERROR: Body keys:', Object.keys(body || {}));
                return res.status(400).json({
                    jsonrpc: '2.0',
                    id: null,
                    error: {
                        code: -32700,
                        message: 'Parse error: invalid or empty JSON',
                    },
                });
            }

            const requestId = body?.id || null;
            const method = body?.method || 'unknown';

            console.log(`[RPC-PROXY] >>> Valid JSON-RPC request: method=${method}, id=${requestId}`);
            console.log(`[RPC-PROXY] >>> Forwarding to Hardhat at: ${this.rpcTarget}`);

            // STEP 2: Forward request to Hardhat RPC
            const response = await fetch(this.rpcTarget, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });

            console.log('[RPC-PROXY] >>> Hardhat raw response status:', response.status);
            console.log('[RPC-PROXY] >>> Hardhat response headers:', response.headers);

            // Parse Hardhat response
            const data = await response.json();
            console.log('[RPC-PROXY] >>> Hardhat raw response body:', JSON.stringify(data));

            // Validate response has required JSON-RPC fields
            if (!data || typeof data !== 'object') {
                console.error(`[RPC-PROXY] ERROR: Invalid response from Hardhat:`, data);
                return res.status(502).json({
                    jsonrpc: '2.0',
                    id: requestId,
                    error: {
                        code: -32603,
                        message: 'Internal error: Hardhat returned invalid response',
                    },
                });
            }

            console.log('[RPC-PROXY] >>> Response has result?', 'result' in data);
            console.log('[RPC-PROXY] >>> Response has error?', 'error' in data);
            console.log('[RPC-PROXY] >>> Response has id?', 'id' in data);

            // Ensure response has result or error
            if (!('result' in data) && !('error' in data)) {
                console.warn(`[RPC-PROXY] WARNING: Hardhat response missing result/error:`, data);
                // Add a result field to fix malformed responses
                data.result = data.result || null;
            }

            // Ensure response has matching id
            if (requestId !== null && !('id' in data)) {
                console.warn(`[RPC-PROXY] WARNING: Adding missing id: ${requestId}`);
                data.id = requestId;
            }

            // Ensure jsonrpc version
            if (!('jsonrpc' in data)) {
                console.warn(`[RPC-PROXY] WARNING: Adding missing jsonrpc version`);
                data.jsonrpc = '2.0';
            }

            console.log('[RPC-PROXY] >>> Final response to send:', JSON.stringify(data));

            // STEP 3: Set proper response headers and return
            res.setHeader('Content-Type', 'application/json');
            res.setHeader('Access-Control-Allow-Private-Network', 'true');
            console.log('[RPC-PROXY] ========== SENDING RESPONSE ==========');
            return res.status(200).json(data);
        } catch (error: any) {
            console.error('[RPC-PROXY] ========== ERROR ==========');
            console.error(`[RPC-PROXY] ERROR: Fetch failed:`, error.message);
            console.error(`[RPC-PROXY] ERROR: Stack:`, error.stack);
            
            // Return proper JSON-RPC error response
            const finalErrorResponse = {
                jsonrpc: '2.0',
                id: body?.id || null,
                error: {
                    code: -32603,
                    message: `RPC proxy error: ${error.message}`,
                },
            };
            console.log('[RPC-PROXY] >>> Sending error response:', JSON.stringify(finalErrorResponse));
            return res.status(502).json(finalErrorResponse);
        }
    }
}
