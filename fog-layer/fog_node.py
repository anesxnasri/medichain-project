import json, os, paho.mqtt.client as mqtt
from paho.mqtt.enums import CallbackAPIVersion
from web3 import Web3

class BlockchainClient:
    def __init__(self, rpc_url, contract_address, private_key):
        self.w3 = Web3(Web3.HTTPProvider(rpc_url))
        self.account = self.w3.eth.account.from_key(private_key)
        abi_path = os.path.join(os.path.dirname(__file__), "..", "artifacts", "contracts", "AnomalyLogger.sol", "AnomalyLogger.json")
        with open(abi_path, "r") as f: self.abi = json.load(f)["abi"]
        self.contract = self.w3.eth.contract(address=contract_address, abi=self.abi)

    def log_anomaly(self, dev, pat, typ, sev):
        tx = self.contract.functions.logAnomaly(dev, pat, typ, sev).build_transaction({
            'from': self.account.address,
            'nonce': self.w3.eth.get_transaction_count(self.account.address),
            'gas': 2000000, 'gasPrice': self.w3.eth.gas_price
        })
        signed_tx = self.w3.eth.account.sign_transaction(tx, self.account.key)
        self.w3.eth.send_raw_transaction(signed_tx.rawTransaction)

from crypto.verifier import verify_signature
from ml.detector import AnomalyDetector

class FogNode:
    def __init__(self):
        self.client = mqtt.Client(CallbackAPIVersion.VERSION2)
        self.client.on_message = self.on_message
        self.detector = AnomalyDetector()
        self.bc = BlockchainClient(
            "http://127.0.0.1:8545",
            "0xc6e7DF5E7b4f2A278906862b61205850344D4e7d",
            "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
        )

    def on_message(self, client, userdata, msg):
        data = json.loads(msg.payload)
        
        # 1. Verify Signature
        sig, pk = data.get("signature"), data.get("device_public_key")
        if not sig or not pk or not verify_signature(data, sig, pk):
            print("❌ Fog: Invalid signature! Dropping packet.")
            return

        # 2. Hybrid Anomaly Detection (Device Logic + ML)
        device_anomaly = data.get("is_anomaly", False)
        ml_anomaly = self.detector.predict(data.get("value", 80))
        
        if device_anomaly or ml_anomaly:
            source = "Device+ML" if (device_anomaly and ml_anomaly) else ("Device" if device_anomaly else "ML")
            typ = data.get("anomaly_type", "ml_detected_reading")
            sev = data.get("severity", "warning")
            
            self.bc.log_anomaly("0x"+"0"*39+"1", "0x"+"0"*39+"2", typ, sev)
            print(f"🚨 Fog: Anomaly Detected! Source: [{source}] - Logged to blockchain")
        else:
            print(f"✓ Fog: Normal reading received ({data.get('value')} bpm)")

    def start(self):
        self.client.connect("localhost", 1883)
        self.client.subscribe("iot/patient/+/+")
        print("🌫️ Fog Node started. Subscribed to iot/patient/+/+")
        self.client.loop_forever()

if __name__ == "__main__":
    try: FogNode().start()
    except KeyboardInterrupt: print("\n🛑 Fog Node stopped.")
