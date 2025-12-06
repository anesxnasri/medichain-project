# MediChain - Blockchain Healthcare Platform

A complete blockchain-based healthcare platform built with Hardhat, Solidity, React, and Tailwind CSS. MediChain enables secure, transparent, and immutable medical record management with role-based access control.

## ✨ Features

### Smart Contracts
- **UserRegistry**: Manages user roles and hospital registration
- **MedicalRecords**: Handles medical record creation and access control
- **Role-Based Access**: Super Admin, Hospital Admin, Doctor, Patient, and IoT Device roles
- **Access Permissions**: Patients can grant/revoke access to doctors
- **Immutable Records**: All records stored permanently on blockchain

### Frontend
- 🎨 **Beautiful UI**: Modern design with Tailwind CSS
- 🔐 **MetaMask Integration**: Seamless wallet connection
- 👥 **Role-Based Dashboards**: Different interfaces for each role
- ⚡ **Real-Time Updates**: Instant blockchain transaction feedback
- 📱 **Responsive Design**: Works on all devices

## 🏗️ Tech Stack

**Backend:**
- Solidity ^0.8.19
- Hardhat
- Ethers.js v6
- Chai (testing)

**Frontend:**
- React 19
- Vite
- Tailwind CSS 3
- React Router
- Ethers.js v6

## 📋 Prerequisites

- Node.js 16+ and npm
- MetaMask browser extension
- Git

## 🚀 Quick Start

### 1. Clone and Install

```bash
cd hardhat-fresh-project
npm install
cd frontend
npm install
cd ..
```

### 2. Start Local Blockchain

Open a new terminal:
```bash
npx hardhat node
```

This will start a local Ethereum network and display test accounts with private keys.

### 3. Deploy Contracts

In another terminal:
```bash
npx hardhat run scripts/deploy.js --network localhost
```

This will:
- Deploy UserRegistry and MedicalRecords contracts
- Set up demo accounts (Super Admin, Hospital Admin, Doctor, Patient)
- Update frontend configuration automatically

### 4. Configure MetaMask

1. Open MetaMask
2. Add network manually:
   - Network Name: Hardhat Local
   - RPC URL: http://localhost:8545
   - Chain ID: 31337
   - Currency Symbol: ETH

3. Import test accounts using private keys from the `hardhat node` output

### 5. Start Frontend

```bash
cd frontend
npm run dev
```

Open http://localhost:5173 in your browser.

## 👥 User Roles & Features

### Super Admin
- Register new hospitals
- Assign hospital administrators
- System-wide management

### Hospital Admin
- Register doctors, patients, and IoT devices
- Manage user status (activate/deactivate)
- View all hospital users
- Update user roles

### Doctor
- Create medical records for patients
- View patient records (with permission)
- Update existing records
- Access granted records

### Patient
- View all personal medical records
- Grant access to specific doctors
- Revoke access from doctors
- Full control over data privacy

## 📁 Project Structure

```
hardhat-fresh-project/
├── contracts/
│   ├── core/
│   │   ├── UserRegistry.sol      # User and hospital management
│   │   └── AccessControl.sol     # Role-based access control
│   ├── services/
│   │   └── MedicalRecords.sol    # Medical records management
│   └── utils/
│       └── DataTypes.sol          # Shared data structures
├── scripts/
│   └── deploy.js                  # Deployment script
├── test/
│   ├── unit/
│   │   ├── UserRegistry.test.js
│   │   └── MedicalRecords.test.js
│   └── integration/
│       └── MedicalPlatform.test.js
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── contexts/
│   │   ├── pages/
│   │   ├── utils/
│   │   └── contracts/             # Contract ABIs
│   └── .env                       # Auto-generated config
└── deployed-addresses.json        # Contract addresses
```

## 📚 Documentation

Detailed guides and documentation can be found in the `docs/` directory:

- [Setup Guide](docs/SETUP_AFTER_RESTART.md)
- [IPFS Integration](docs/IPFS_INTEGRATION_SUMMARY.md)
- [Sepolia Migration](docs/SEPOLIA_MIGRATION_GUIDE.md)
- [MetaMask Troubleshooting](docs/FIX_METAMASK_CONNECTION.md)
- [RPC Alternatives](docs/RPC_ALTERNATIVES.md)

## 🧪 Testing

Run all tests:
```bash
npx hardhat test
```

Run specific test file:
```bash
npx hardhat test test/unit/UserRegistry.test.js
```

With gas reporting:
```bash
REPORT_GAS=true npx hardhat test
```

## 🎯 Usage Examples

### Register a Hospital (Super Admin)
```javascript
await userRegistry.registerHospital(
  adminAddress,
  "City Hospital",
  "123 Main St"
);
```

### Register a Doctor (Hospital Admin)
```javascript
await userRegistry.registerUser(
  doctorAddress,
  ROLES.DOCTOR,
  ethers.encodeBytes32String("Dr. Smith")
);
```

### Create Medical Record (Doctor)
```javascript
const recordHash = ethers.encodeBytes32String("unique-id");
await medicalRecords.createMedicalRecord(
  recordHash,
  patientAddress,
  "Diagnosis text",
  "Medications list"
);
```

### Grant Access (Patient)
```javascript
await medicalRecords.grantAccess(doctorAddress);
```

## 🔒 Security Features

- ✅ Role-based access control
- ✅ Patient-controlled permissions
- ✅ Immutable audit trail
- ✅ Address validation
- ✅ Active user checks
- ✅ Ownership verification

## 📝 Smart Contract Functions

### UserRegistry
- `registerHospital(address, string, string)` - Register new hospital
- `registerUser(address, role, bytes32)` - Register new user
- `updateUserRole(address, role)` - Update user role
- `updateUserStatus(address, bool)` - Activate/deactivate user
- `getHospitalUsers(address)` - Get all users under hospital

### MedicalRecords
- `createMedicalRecord(bytes32, address, string, string)` - Create record
- `updateMedicalRecord(bytes32, string, string)` - Update record
- `grantAccess(address)` - Grant doctor access
- `revokeAccess(address)` - Revoke doctor access
- `getPatientRecords(address)` - Get patient's records
- `getMedicalRecord(bytes32)` - Get specific record

## 🌐 Network Configuration

### Localhost (Development)
- RPC: http://localhost:8545
- Chain ID: 31337
- Deploy: `npx hardhat run scripts/deploy.js --network localhost`

### Testnet (e.g., Sepolia)
1. Update `hardhat.config.js` with your Infura/Alchemy key
2. Deploy: `npx hardhat run scripts/deploy.js --network sepolia`
3. Update frontend `.env` with new addresses

## 🐛 Troubleshooting

### MetaMask Issues
- **Wrong Network**: Switch to Hardhat Local (Chain ID: 31337)
- **Nonce Error**: Reset account in MetaMask settings
- **Connection Failed**: Ensure `hardhat node` is running

### Contract Deployment
- **Address Not Set**: Check `.env` file has correct addresses
- **Transaction Failed**: Ensure deployer has ETH

### Frontend
- **Blank Page**: Check browser console for errors
- **Contract Not Found**: Verify contract addresses in `.env`
- **No Wallet**: Install MetaMask extension

## 📊 Gas Optimization

The contracts are optimized for gas efficiency:
- Minimal storage operations
- Efficient data structures
- Optimized loops and conditionals

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit changes (`git commit -m 'Add AmazingFeature'`)
4. Push to branch (`git push origin feature/AmazingFeature`)
5. Open Pull Request

## 📄 License

MIT License - see LICENSE file for details

## 🙏 Acknowledgments

- Hardhat for the development environment
- OpenZeppelin for security patterns
- Tailwind CSS for the beautiful UI
- Ethers.js for blockchain interaction

## 📞 Support

For issues and questions:
- GitHub Issues: Create an issue in the repository
- Documentation: See individual README files in `contracts/` and `frontend/`

---

**Built with ❤️ using Blockchain Technology**
