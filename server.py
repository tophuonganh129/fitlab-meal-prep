"""
FITLAB MEAL PREP - ZERO-DEPENDENCY PYTHON REST & STATIC SERVER
Chay truc tiep: python server.py (hoac mo file chay_server.bat)
Ho tro dong bo du lieu giua nhieu trinh duyet khac nhau (Chrome, Edge, An danh, dien thoai cung Wi-Fi)
ma khong can XAMPP hay Node.js.
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from datetime import datetime, timezone
import json
import os
import pathlib
import socket
import threading
import time

PORT = int(os.environ.get("PORT", "3000"))
ROOT_DIR = pathlib.Path(__file__).resolve().parent
DB_FILE = ROOT_DIR / "database" / "runtime_data.json"
STATE_LOCK = threading.Lock()


def load_state():
    with STATE_LOCK:
        if DB_FILE.exists():
            try:
                return json.loads(DB_FILE.read_text(encoding="utf-8"))
            except Exception:
                return {}
        return {}


def save_state(db_obj):
    with STATE_LOCK:
        DB_FILE.parent.mkdir(parents=True, exist_ok=True)
        tmp_file = DB_FILE.with_suffix(".json.tmp")
        tmp_file.write_text(json.dumps(db_obj, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp_file.replace(DB_FILE)


class FitLabHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def end_headers(self):
        # Tranh cache file HTML/JS khi phat trien va dong bo API
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        super().end_headers()

    def _send_json(self, code, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url_path = self.path.split("?", 1)[0]
        if url_path == "/api/health":
            self._send_json(200, {
                "ok": True,
                "service": "FitLab Meal Prep Python Server",
                "websocket": False,
                "serverTime": int(time.time() * 1000),
            })
            return

        if url_path == "/api/time":
            self._send_json(200, {
                "ok": True,
                "now": int(time.time() * 1000),
                "iso": datetime.now(timezone.utc).isoformat(),
            })
            return

        if url_path == "/api/state":
            self._send_json(200, load_state())
            return

        if url_path == "/":
            self.path = "/index.html"
        super().do_GET()

    def do_POST(self):
        url_path = self.path.split("?", 1)[0]
        if url_path != "/api/state":
            self._send_json(404, {"ok": False, "error": "Not Found"})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length).decode("utf-8")
            parsed = json.loads(raw) if raw else {}
            db = parsed.get("db") if isinstance(parsed, dict) else None
            is_valid = (
                isinstance(db, dict)
                and db.get("version") == 2
                and isinstance(db.get("users"), list)
                and isinstance(db.get("dishes"), list)
                and isinstance(db.get("orders"), list)
            )
            if not is_valid:
                self._send_json(400, {"ok": False, "error": "Dữ liệu đồng bộ không hợp lệ."})
                return
            save_state(db)
            self._send_json(200, {"ok": True})
        except Exception:
            self._send_json(400, {"ok": False, "error": "Không thể xử lý dữ liệu JSON."})

    def log_message(self, fmt, *args):
        # Chi in log cac loi hoac API ghi du lieu de terminal gon gang
        if args and any(str(a).startswith(("POST", "40", "50")) for a in args):
            super().log_message(fmt, *args)


def get_local_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


if __name__ == "__main__":
    server = ThreadingHTTPServer(("0.0.0.0", PORT), FitLabHandler)
    local_ip = get_local_ip()
    print("=" * 60)
    print("  FITLAB MEAL PREP SERVER DANG CHAY (PYTHON)")
    print(f"  - Mo tren may nay : http://localhost:{PORT}")
    print(f"  - Mo qua mang LAN : http://{local_ip}:{PORT}")
    print("  - Giu cua so nay mo trong suot luc su dung.")
    print("  - Nhan Ctrl + C de dung server.")
    print("=" * 60)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nDa dung FitLab Server.")
        server.server_close()
