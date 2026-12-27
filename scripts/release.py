"""把內容包改成帶版本的檔名並寫出 dist/manifest.json，讓瀏覽器能長期快取。用法：python3 -I release.py 內容包.zip"""
import glob
import hashlib
import json
import os
import sys

src = sys.argv[1]
dist = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "dist")
with open(src, "rb") as f:
    data = f.read()
name = f"tw-shop.{hashlib.sha256(data).hexdigest()[:10]}.zip"
with open(os.path.join(dist, name), "wb") as f:
    f.write(data)
with open(os.path.join(dist, "manifest.json"), "w") as f:
    json.dump({"zip": name, "bytes": len(data)}, f)
for old in glob.glob(os.path.join(dist, "tw-shop.*.zip")):
    if os.path.basename(old) != name:
        os.remove(old)
print(name)
