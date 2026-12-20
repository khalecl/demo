# Flotation Digital Twin Demo — (c) 2026 Dr. Khaled Diab. All rights reserved. Proprietary; see LICENSE.
"""Encrypt the 3D model and the recorded run (AES-256-GCM). The key is derived from the licensed site address, so the
files only open on that site. Usage: python3 encrypt_assets.py model.glb run.json"""
import os, sys, hashlib
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
SITE = 'https://khalecl.github.io/demo/'          # the only licensed address
SALT = b'KD-flotation-twin-2026'
key = hashlib.pbkdf2_hmac('sha256', SITE.encode(), SALT, 150000, 32)
out = os.path.join(os.path.dirname(__file__), '..', 'assets')
for src, name in ((sys.argv[1], 'model.bin'), (sys.argv[2], 'run.bin')):
    iv = os.urandom(12); data = open(src, 'rb').read()
    open(os.path.join(out, name), 'wb').write(iv + AESGCM(key).encrypt(iv, data, b'Dr. Khaled Diab'))
    print(name, len(data), 'bytes encrypted')
