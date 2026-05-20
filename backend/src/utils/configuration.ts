export default () => ({
  port: parseInt(process.env.PORT || '3000', 10),
  database: {
    url: process.env.DATABASE_URL,
  },
  blockchain: {
    rpcUrl: process.env.NODE_ENV === 'test' ? 'http://localhost:8545' : process.env.RPC_URL || 'http://localhost:8545',
    adminPrivateKey:
      process.env.NODE_ENV === 'test'
        ? '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80'
        : process.env.ADMIN_PRIVATE_KEY || '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
    relayerPrivateKey: process.env.RELAYER_PRIVATE_KEY,
    forwarderAddress: process.env.FORWARDER_ADDRESS,
    userRegistryAddress: process.env.USER_REGISTRY_ADDRESS,
    medicalRecordsAddress: process.env.MEDICAL_RECORDS_ADDRESS,
    appointmentSystemAddress: process.env.APPOINTMENT_SYSTEM_ADDRESS,
    startBlock: parseInt(process.env.START_BLOCK || '0', 10),
  },
});
