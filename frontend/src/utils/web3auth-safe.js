// web3auth-safe.js
// Safe dynamic runtime interception layer for Web3Auth/Torus controllers.
// Wraps prototypes of third-party classes to apply execution limits and rate protections.

import { BaseEmbedController } from '@toruslabs/base-controllers';
import WsEmbed from '@web3auth/ws-embed';
import { PollingBlockTracker, PreferencesController, AccountTrackerController } from '@toruslabs/ethereum-controllers';
import { runOnce, throttle } from './execution-governor';

console.log('🚀 [WEB3AUTH SAFE WRAPPER] Initializing Safe Interception Layer...');

try {
    // ─────────────────────────────────────────────────────────────────────────
    // 1. BaseEmbedController (Prevent duplicate provider initialization)
    // ─────────────────────────────────────────────────────────────────────────
    if (BaseEmbedController && BaseEmbedController.prototype) {
        const originalInitializeProvider = BaseEmbedController.prototype.initializeProvider;
        BaseEmbedController.prototype.initializeProvider = function (handlers) {
            if (this._initialized) {
                console.log('  ℹ️ [BaseEmbedController] Skip: Provider already initialized.');
                return;
            }
            this._initialized = true;
            console.log('  ✅ [BaseEmbedController] Initializing provider safely...');
            return originalInitializeProvider.call(this, handlers);
        };
        console.log('  👉 [BaseEmbedController] initializeProvider wrapped.');
    }
} catch (e) {
    console.error('  ❌ [BaseEmbedController] Failed to wrap:', e.message);
}

try {
    // ─────────────────────────────────────────────────────────────────────────
    // 2. WsEmbed / TorusEmbed (Prevent loginWithSessionId recursion)
    // ─────────────────────────────────────────────────────────────────────────
    if (WsEmbed && WsEmbed.prototype) {
        const originalLoginWithSessionId = WsEmbed.prototype.loginWithSessionId;
        WsEmbed.prototype.loginWithSessionId = async function (params) {
            const sessionId = params?.sessionId || 'default';
            const key = `ws-embed-login-session-${sessionId}`;
            console.log(`  🔐 [WsEmbed] loginWithSessionId invoked for session: ${sessionId}`);

            return runOnce(key, async () => {
                if (this._loginInProgress) {
                    console.warn('  ⚠️ [WsEmbed] Session login already in progress, deduplicating...');
                    return;
                }
                this._loginInProgress = true;
                try {
                    const res = await originalLoginWithSessionId.call(this, params);
                    return res;
                } finally {
                    this._loginInProgress = false;
                }
            });
        };
        console.log('  👉 [WsEmbed] loginWithSessionId wrapped.');
    }
} catch (e) {
    console.error('  ❌ [WsEmbed] Failed to wrap:', e.message);
}

try {
    // ─────────────────────────────────────────────────────────────────────────
    // 3. PollingBlockTracker (Enforce minimum interval, avoid duplicate polling, and throttle block fetching)
    // ─────────────────────────────────────────────────────────────────────────
    if (PollingBlockTracker && PollingBlockTracker.prototype) {
        // A. Enforce minimum interval >= 15 seconds in config during initialization
        const originalInitialize = PollingBlockTracker.prototype.initialize || function () {};
        PollingBlockTracker.prototype.initialize = function () {
            if (this.config) {
                const prevInterval = this.config.pollingInterval;
                if (!prevInterval || prevInterval < 15000) {
                    this.config.pollingInterval = 15000;
                    console.log(`  🕒 [PollingBlockTracker] Adjusting config.pollingInterval: ${prevInterval}ms ➡️ 15000ms`);
                }
            }
            if (this.defaultConfig) {
                const prevDefInterval = this.defaultConfig.pollingInterval;
                if (!prevDefInterval || prevDefInterval < 15000) {
                    this.defaultConfig.pollingInterval = 15000;
                    console.log(`  🕒 [PollingBlockTracker] Adjusting defaultConfig.pollingInterval: ${prevDefInterval}ms ➡️ 15000ms`);
                }
            }
            return originalInitialize.apply(this, arguments);
        };

        // B. Throttle _fetchLatestBlock (Minimum 12 seconds block cache to lower RPC pressure)
        const originalFetchLatestBlock = PollingBlockTracker.prototype._fetchLatestBlock;
        PollingBlockTracker.prototype._fetchLatestBlock = function () {
            const chainId = this.config?.provider?.chainId || 'global';
            const key = `polling-block-tracker-fetch-${chainId}`;

            // Cache and throttle actual block fetches to at least 12 seconds
            return throttle(key, 12000, () => {
                return originalFetchLatestBlock.call(this);
            });
        };

        // C. Ensure stop/start safety and prevent duplicate intervals
        const originalStart = PollingBlockTracker.prototype._start;
        const originalEnd = PollingBlockTracker.prototype._end;

        PollingBlockTracker.prototype._start = function () {
            if (this._pollingActive) {
                console.log('  ℹ️ [PollingBlockTracker] Skip start: Polling interval already active.');
                return;
            }
            this._pollingActive = true;
            console.log('  ▶️ [PollingBlockTracker] Starting block tracking safely...');
            return originalStart.apply(this, arguments);
        };

        PollingBlockTracker.prototype._end = function () {
            if (!this._pollingActive) {
                console.log('  ℹ️ [PollingBlockTracker] Skip stop: Polling interval not active.');
                return;
            }
            this._pollingActive = false;
            console.log('  ⏸️ [PollingBlockTracker] Stopping block tracking safely...');
            return originalEnd.apply(this, arguments);
        };

        console.log('  👉 [PollingBlockTracker] initialize, _fetchLatestBlock, _start, and _end wrapped.');
    }
} catch (e) {
    console.error('  ❌ [PollingBlockTracker] Failed to wrap:', e.message);
}

try {
    // ─────────────────────────────────────────────────────────────────────────
    // 4. AccountTrackerController (Enforce lock safety, await sync, and throttle balance updates)
    // ─────────────────────────────────────────────────────────────────────────
    if (AccountTrackerController && AccountTrackerController.prototype) {
        // A. Prevent recursive/looping refresh, implement lock check, and await internal updates
        AccountTrackerController.prototype.refresh = async function () {
            const chainId = this.getCurrentChainId?.() || 'global';
            const key = `account-tracker-refresh-${chainId}`;

            return runOnce(key, async () => {
                if (this._refreshLocked) {
                    console.log('  ℹ️ [AccountTrackerController] Sync skipped: Refresh currently locked.');
                    return;
                }
                this._refreshLocked = true;
                const releaseLock = await this.mutex.acquire();
                try {
                    console.log('  🔄 [AccountTrackerController] Refreshing account balances...');
                    // Safely await the update account balance promise
                    await this._updateAccounts();
                } catch (err) {
                    console.error('  ❌ [AccountTrackerController] Balance update error:', err);
                } finally {
                    releaseLock();
                    this._refreshLocked = false;
                }
            });
        };

        // B. Throttle single account balance check (5000ms limit)
        const originalUpdateAccount = AccountTrackerController.prototype._updateAccount;
        AccountTrackerController.prototype._updateAccount = function (address) {
            const key = `account-tracker-update-${address.toLowerCase()}`;
            return throttle(key, 5000, () => {
                return originalUpdateAccount.call(this, address);
            });
        };

        // C. Throttle batch balance checker query (5000ms limit)
        const originalUpdateAccountsViaBalanceChecker = AccountTrackerController.prototype._updateAccountsViaBalanceChecker;
        AccountTrackerController.prototype._updateAccountsViaBalanceChecker = function (addresses, deployedContractAddress) {
            const key = `account-tracker-balance-checker-${deployedContractAddress}`;
            return throttle(key, 5000, () => {
                return originalUpdateAccountsViaBalanceChecker.call(this, addresses, deployedContractAddress);
            });
        };

        console.log('  👉 [AccountTrackerController] refresh, _updateAccount, and _updateAccountsViaBalanceChecker wrapped.');
    }
} catch (e) {
    console.error('  ❌ [AccountTrackerController] Failed to wrap:', e.message);
}

try {
    // ─────────────────────────────────────────────────────────────────────────
    // 5. PreferencesController (Prevent duplicate preferences initialization)
    // ─────────────────────────────────────────────────────────────────────────
    if (PreferencesController && PreferencesController.prototype) {
        const originalInitPreferences = PreferencesController.prototype.initPreferences;
        PreferencesController.prototype.initPreferences = function (params) {
            if (this._initialized) {
                console.log('  ℹ️ [PreferencesController] Skip: Preferences already initialized.');
                return;
            }
            this._initialized = true;
            console.log('  ✅ [PreferencesController] Initializing preferences safely...');
            return originalInitPreferences.call(this, params);
        };
        console.log('  👉 [PreferencesController] initPreferences wrapped.');
    }
} catch (e) {
    console.error('  ❌ [PreferencesController] Failed to wrap:', e.message);
}

console.log('🎉 [WEB3AUTH SAFE WRAPPER] Safe Interception Layer Installed Successfully!');
