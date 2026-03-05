import json
from ecdsa import VerifyingKey, SECP256k1
import binascii

def verify_signature(data, signature_hex, public_key_hex):
    try:
        # Reconstruct message (exclude signature/key if present)
        msg_data = {k: v for k, v in data.items() if k not in ["signature", "device_public_key"]}
        message_bytes = json.dumps(msg_data, sort_keys=True).encode('utf-8')
        
        vk = VerifyingKey.from_string(binascii.unhexlify(public_key_hex), curve=SECP256k1)
        return vk.verify(binascii.unhexlify(signature_hex), message_bytes)
    except Exception:
        return False
