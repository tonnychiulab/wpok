"""本機測試伺服器：python3 scripts/serve.py，再開 http://localhost:8787/ 。快取規則與正式環境的 _headers 相同。"""
import http.server
import os
import re

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
ALLOWED = re.compile(r"/(index\.html)?|/dist/(manifest\.json|tw-shop\.[0-9a-f]+\.zip)|/assets/products/[A-Z0-9-]+\.webp")


class Handler(http.server.SimpleHTTPRequestHandler):
    def send_head(self):
        if not ALLOWED.fullmatch(self.path.split("?")[0]):
            self.send_error(404)
            return None
        return super().send_head()

    def end_headers(self):
        long = self.path.split("?")[0].endswith(".zip")
        self.send_header("Cache-Control", "public, max-age=31536000, immutable" if long else "no-cache")
        if long:
            self.send_header("Content-Encoding", "br")  # 內容包已預先壓好，與 worker.js 相同
        super().end_headers()


print("開啟 http://localhost:8787/ ，按 Ctrl+C 結束", flush=True)
http.server.ThreadingHTTPServer(("127.0.0.1", 8787), Handler).serve_forever()
