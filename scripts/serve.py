"""本機測試伺服器：python3 scripts/serve.py [目錄]，再開 http://localhost:8787/ 。商店包的標頭比照 worker.js。"""
import http.server
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
DEMO = os.path.abspath(os.path.join(ROOT, "tests/fixtures/demo.json"))  # 只在本機有的測試店：?shop=demo
os.chdir(os.path.join(ROOT, *sys.argv[1:2]))
ALLOWED = re.compile(r"/(index\.html)?|/dist/(manifest\.json|tw-(shop|base)\.[0-9a-f]+\.zip)|/shops/[a-z-]+\.json|/assets/products/[A-Z0-9-]+\.webp")


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        return DEMO if path.split("?")[0] == "/shops/demo.json" else super().translate_path(path)

    def send_head(self):
        if not ALLOWED.fullmatch(self.path.split("?")[0]):
            self.send_error(404)
            return None
        return super().send_head()

    def send_response(self, code, message=None):
        self.code = code
        super().send_response(code, message)

    def end_headers(self):
        long = self.code == 200 and self.path.split("?")[0].endswith(".zip")
        self.send_header("Cache-Control", "public, max-age=31536000, immutable" if long else "no-cache")
        if long:
            self.send_header("Content-Encoding", "br")  # 內容包已預先壓好，與 worker.js 相同
        super().end_headers()


print("開啟 http://localhost:8787/ ，按 Ctrl+C 結束", flush=True)
http.server.ThreadingHTTPServer(("127.0.0.1", 8787), Handler).serve_forever()
