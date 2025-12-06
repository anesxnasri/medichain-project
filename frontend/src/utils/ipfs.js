import axios from 'axios';

const PINATA_JWT = import.meta.env.VITE_PINATA_JWT;

export const uploadToIPFS = async (data, filename = 'data.json', name = 'Data') => {
    if (!PINATA_JWT) {
        console.error("Pinata JWT is missing in .env");
        throw new Error("Pinata JWT not configured. Please check your .env file.");
    }
    try {
        const formData = new FormData();
        const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
        formData.append('file', blob, filename);

        const metadata = JSON.stringify({
            name: name,
            keyvalues: {
                ...data.metadata, // Allow passing custom metadata
                timestamp: Date.now()
            }
        });
        formData.append('pinataMetadata', metadata);

        const options = JSON.stringify({
            cidVersion: 0,
        });
        formData.append('pinataOptions', options);

        const res = await axios.post("https://api.pinata.cloud/pinning/pinFileToIPFS", formData, {
            headers: {
                'Authorization': `Bearer ${PINATA_JWT}`
            }
        });

        return res.data.IpfsHash;
    } catch (error) {
        console.error("Error uploading to IPFS:", error);
        throw new Error("Failed to upload record to IPFS");
    }
};

export const fetchFromIPFS = async (ipfsHash) => {
    try {
        const res = await axios.get(`https://gateway.pinata.cloud/ipfs/${ipfsHash}`);
        return res.data;
    } catch (error) {
        console.error("Error fetching from IPFS:", error);
        throw new Error("Failed to fetch record from IPFS");
    }
};
