# Flotation Digital Twin Demo — (c) 2026 Dr. Khaled Diab. All rights reserved. Proprietary; see LICENSE.
"""Put a content hash on the asset addresses in index.html, so browsers fetch new files after every update."""
import hashlib, re, os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
h = hashlib.sha256(b''.join(open(os.path.join(R, 'assets', f), 'rb').read() for f in ('model.bin', 'run.bin'))).hexdigest()[:10]
p = os.path.join(R, 'index.html'); s = open(p).read()
s = re.sub(r"open\('assets/model\.bin(\?v=[0-9a-f]+)?'\)", "open('assets/model.bin?v=%s')" % h, s)
s = re.sub(r"open\('assets/run\.bin(\?v=[0-9a-f]+)?'\)", "open('assets/run.bin?v=%s')" % h, s)
open(p, 'w').write(s); print('assets version', h)
