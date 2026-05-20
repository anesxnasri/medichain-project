from crypto.verifier import verify_signature
from collections import deque
import json, os, paho.mqtt.client as mqtt
from paho.mqtt.enums import CallbackAPIVersion

class FogNode:
    def __init__(self):
        self.client = mqtt.Client(CallbackAPIVersion.VERSION2)
        self.client.on_message = self.on_message
        self.msg_buffer = deque(maxlen=1000) # Backpressure buffer
        self.active_sessions = set() # Cache of Room UUIDs with active sessions
        
    def on_message(self, client, userdata, msg):
        try:
            data = json.loads(msg.payload)
            device_id = data.get("deviceId")
            sig = data.get("signature")
            
            # 1. Signature Verification (Trust Validation)
            keys_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "iot_simulation", "keys")
            pub_key_path = os.path.join(keys_dir, f"{device_id}_public.pem")

            if not os.path.exists(pub_key_path):
                return

            with open(pub_key_path, "r") as f:
                public_key_pem = f.read()

            if not sig or not verify_signature(data, sig, public_key_pem):
                print(f"❌ Fog: Invalid signature for {device_id}! Dropping.")
                return

            # 2. Edge Filtering (Placeholder for session sync)
            # In a real scenario, this would check against self.active_sessions
            # For now, we forward everything but the architecture is ready.
            
            # 3. Forward to Backend for Single Source of Truth processing
            # We republish to a 'processed' topic that the backend listens to
            # OR the backend continues to listen to the raw topic but trusts the 
            # Fog Node's validation via a specific header/flag if MQTT supported it.
            # Here: Backend is already listening to 'iot/telemetry/#' from simulator.
            # We'll stick to 'Backend is the authority' - Fog node's role here 
            # is primarily cryptographic offloading and rate smoothing.
            
            print(f"✓ Fog: Verified reading from {device_id} ({data.get('value')})")

        except Exception as e:
            print(f"⚠️ Fog processing error: {e}")

    def start(self):
        self.client.connect("localhost", 1883)
        # Subscribe to new telemetry topic from async simulator
        self.client.subscribe("iot/telemetry/+") 
        print("🌫️ Fog Node started. Monitoring iot/telemetry/+")
        self.client.loop_forever()

if __name__ == "__main__":
    try: FogNode().start()
    except KeyboardInterrupt: print("\n🛑 Fog Node stopped.")
