# MediChain Frontend

A modern, React-based frontend for the MediChain blockchain healthcare platform.

## Features

- 🔐 **Wallet Integration**: Connect with MetaMask
- 👥 **Role-Based Dashboards**: Different interfaces for Super Admin, Hospital Admin, Doctor, and Patient
- 🎨 **Beautiful UI**: Built with Tailwind CSS with custom medical theme
- ⚡ **Fast**: Powered by Vite
- 🔗 **Blockchain Integration**: Interact with Ethereum smart contracts via ethers.js

## Prerequisites

- Node.js 16+ and npm
- MetaMask browser extension
- Local Hardhat node running (for development)

## Setup

1. Install dependencies:
```bash
npm install
```

2. Configure environment variables:
```bash
cp .env.example .env
```

Edit `.env` and add your contract addresses:
```
VITE_USER_REGISTRY_ADDRESS=0x...
VITE_MEDICAL_RECORDS_ADDRESS=0x...
```

3. Start the development server:
```bash
npm run dev
```

4. Open http://localhost:5173 in your browser

## Usage

### Connecting Your Wallet

1. Click "Connect Wallet" in the navbar
2. Approve the connection in MetaMask
3. Select the account you want to use

### Role-Specific Features

#### Super Admin
- Register new hospitals
- Assign hospital administrators

#### Hospital Admin
- Register doctors, patients, and IoT devices
- Manage user status (activate/deactivate)
- View all hospital users

#### Doctor
- Create medical records for patients
- View patient records (with permission)
- Update existing records

#### Patient
- View all personal medical records
- Grant access to doctors
- Revoke access from doctors

## Project Structure

```
src/
├── components/       # Reusable UI components
│   └── Navbar.jsx
├── contexts/         # React contexts
│   └── Web3Context.jsx
├── pages/            # Page components
│   ├── Home.jsx
│   ├── SuperAdminDashboard.jsx
│   ├── HospitalAdminDashboard.jsx
│   ├── DoctorDashboard.jsx
│   └── PatientDashboard.jsx
├── utils/            # Utility functions
│   └── constants.js
├── contracts/        # Contract ABIs
│   ├── UserRegistry.json
│   └── MedicalRecords.json
├── App.jsx           # Main app component
├── main.jsx          # Entry point
└── index.css         # Global styles
```

## Development

### Running Tests
```bash
npm run test
```

### Building for Production
```bash
npm run build
```

### Preview Production Build
```bash
npm run preview
```

## Technologies

- **React 19**: UI framework
- **Vite**: Build tool
- **Tailwind CSS**: Styling
- **ethers.js v6**: Ethereum library
- **React Router**: Navigation

## Notes

- Make sure you're connected to the correct network in MetaMask
- For local development, use Hardhat's local network (Chain ID: 31337)
- Contract addresses must be configured in `.env` file
- Each role has a specific dashboard that appears automatically after wallet connection

## Troubleshooting

### MetaMask Not Detected
- Ensure MetaMask extension is installed and enabled
- Refresh the page after installing MetaMask

### Wrong Network
- Switch to the correct network in MetaMask
- For local development, add Hardhat network (localhost:8545, Chain ID: 31337)

### Transaction Failures
- Ensure you have enough ETH for gas fees
- Check that you have the correct role permissions
- Verify contract addresses in `.env`

## License

MIT
