import { useWeb3 } from '../contexts/Web3Context';
import { truncateAddress, ROLE_NAMES } from '../utils/constants';

const Navbar = () => {
    const { account, userRole, userInfo, connectWallet, disconnectWallet } = useWeb3();

    return (
        <nav className="bg-white shadow-lg border-b border-gray-100 sticky top-0 z-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex justify-between items-center h-20">
                    {/* Logo */}
                    <div className="flex items-center space-x-3">
                        <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg">
                            <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                        </div>
                        <div>
                            <h1 className="text-2xl font-bold text-gradient">MediChain</h1>
                            <p className="text-xs text-gray-500">Blockchain Healthcare Platform</p>
                        </div>
                    </div>

                    {/* Account Info */}
                    <div className="flex items-center space-x-4">
                        {account ? (
                            <>
                                {userInfo && (
                                    <div className="hidden md:block text-right mr-4">
                                        <p className="text-sm font-medium text-gray-900">
                                            {ROLE_NAMES[userRole]}
                                        </p>
                                        <p className="text-xs text-gray-500">
                                            {userInfo.isActive ? (
                                                <span className="text-green-600">● Active</span>
                                            ) : (
                                                <span className="text-red-600">● Inactive</span>
                                            )}
                                        </p>
                                    </div>
                                )}

                                <div className="flex items-center space-x-3 bg-gray-50 rounded-xl px-4 py-2 border border-gray-200">
                                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                                    <span className="text-sm font-mono font-medium text-gray-700">
                                        {truncateAddress(account)}
                                    </span>
                                    <button
                                        onClick={disconnectWallet}
                                        className="ml-2 text-red-500 hover:text-red-600 transition-colors"
                                        title="Disconnect"
                                    >
                                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                                        </svg>
                                    </button>
                                </div>
                            </>
                        ) : (
                            <button onClick={connectWallet} className="btn-primary">
                                <svg className="w-5 h-5 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                </svg>
                                Connect Wallet
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </nav>
    );
};

export default Navbar;
