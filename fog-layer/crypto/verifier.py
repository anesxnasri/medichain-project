import json
import binascii
from cryptography.hazmat.primitives.asymmetric import ed25519
from cryptography.hazmat.primitives import serialization

def verify_signature(data, signature_hex, public_key_pem):
    try:
        # Reconstruct message (exclude signature if present)
        msg_data = {k: v for k, v in data.items() if k not in ["signature"]}
        message_bytes = json.dumps(msg_data, sort_keys=True, separators=(',', ':')).encode('utf-8')
        
        # Load public key from PEM
        public_key = serialization.load_pem_public_key(public_key_pem.encode())
        
        # Verify
        public_key.verify(
            binascii.unhexlify(signature_hex),
            message_bytes
        )
        return True
    except Exception as e:
        print(f"Signature Verification Error: {e}")
        return False
