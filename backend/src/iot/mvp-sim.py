import json
import time
import paho.mqtt.client as mqtt
from cryptography.hazmat.primitives import serialization
from datetime import datetime
import binascii

# Config
DEVICE_ID = "dev01"
MQTT_HOST = "localhost"
MQTT_PORT = 1883
TOPIC = f"iot/telemetry/{DEVICE_ID}"

# Load private key
with open("/home/anesx/medichain-project/iot_simulation/keys/dev01_private.pem", "rb") as key_file:
    key_data = key_file.read()
    try:
        private_key = serialization.load_ssh_private_key(key_data, password=None)
    except:
        private_key = serialization.load_pem_private_key(key_data, password=None)

def sign_payload(payload):
    def clean_val(v): return int(v) if isinstance(v, float) and v.is_integer() else v
    clean_payload = {k: clean_val(v) for k, v in payload.items()}
    payload_bytes = json.dumps(clean_payload, sort_keys=True, separators=(',', ':')).encode('utf-8')
    signature_bytes = private_key.sign(payload_bytes)
    return binascii.hexlify(signature_bytes).decode()

def main():
    client = mqtt.Client()
    client.connect(MQTT_HOST, MQTT_PORT, 60)
    print(f"🚀 Sending COMPLETE MVP telemetry for {DEVICE_ID}...")

    # Send 10 readings: 5 normal, 5 anomalous
    for i in range(10):
        val = 75 + i if i < 5 else 160 + i
        payload = {
            "deviceId": DEVICE_ID,
            "deviceType": "heart_rate",
            "value": float(val),
            "unit": "bpm",
            "timestamp": datetime.utcnow().isoformat() + "Z"
        }
        payload["signature"] = sign_payload(payload)
        
        client.publish(TOPIC, json.dumps(payload))
        status = "NORMAL" if i < 5 else "CRITICAL (ANOMALY!)"
        print(f"[{status}] Sent: {payload['value']} {payload['unit']}")
        time.sleep(2)

    client.disconnect()

if __name__ == "__main__":
    main()
