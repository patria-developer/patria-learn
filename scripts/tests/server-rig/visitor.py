"""A visitor with a browser's manners: signs in with the practice server, and uploads a picture and a file, which only a
mentor may. argv: who (rina, dimas, sari), the side of the picture in pixels (0: none), and the bytes of a PDF for
readers to download (0 or left out: none). Prints JSON."""
import http.cookiejar, json, os, re, ssl, struct, sys, urllib.error, urllib.parse, urllib.request, uuid, zlib
from html import unescape

SITE = "https://learn.patria.test"
who, side, size = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]) if len(sys.argv) > 3 else 0
context = ssl.create_default_context(cafile="/files/public-ca.pem")
browser = urllib.request.build_opener(urllib.request.HTTPSHandler(context=context), urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


def get(url, data=None, headers={}):
    with browser.open(urllib.request.Request(url, data, headers), timeout=60) as answer:
        return answer.url, answer.read().decode()


def inputs(html):
    found = []
    for tag in re.findall(r"<input\b[^>]*>", html):
        attribute = lambda name: unescape((re.search(f' {name}="([^"]*)"', tag) or [None, ""])[1])
        found.append((attribute("name"), attribute("value")))
    return found


_, page = get(f"{SITE}/sign-in")
form = next(each for each in re.findall(r"<form\b.*?</form>", page, re.S) if "Continue with Google" in each)
edge = uuid.uuid4().hex
body = "".join(f'--{edge}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n' for name, value in inputs(form)) + f"--{edge}--\r\n"
there, page = get(f"{SITE}/sign-in", body.encode(), {"Origin": SITE, "Content-Type": f"multipart/form-data; boundary={edge}"})
if not there.startswith("https://practice.patria.test/authorize?"):
    raise SystemExit(f"The sign-in button led to {there.split('?')[0]}")
fields = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(there).query)) | {"person": who}
back, page = get("https://practice.patria.test/authorize", urllib.parse.urlencode(fields).encode())
result = {"at": back.split("?")[0], "signedIn": "Account menu for" in get(f"{SITE}/")[1]}

if side:
    def chunk(kind, data):
        return struct.pack("!I", len(data)) + kind + data + struct.pack("!I", zlib.crc32(kind + data))

    rows = b"".join(b"\0" + os.urandom(side * 3) for _ in range(side))
    picture = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack("!IIBBBBB", side, side, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows, 1)) + chunk(b"IEND", b"")
    _, answer = get(f"{SITE}/api/images", picture, {"Origin": SITE, "Content-Type": "image/png"})
    result |= {"sent": len(picture), "image": json.loads(answer)["id"]}

if size:
    start = b"%PDF-1.4\n"
    try:
        _, answer = get(f"{SITE}/api/files?name=handbook.pdf", start + b" " * (size - len(start)), {"Origin": SITE, "Content-Type": "application/octet-stream"})
        result |= {"file": json.loads(answer)}
    except urllib.error.HTTPError as refused:
        result |= {"fileRefused": refused.code, "by": "nginx" if b"nginx" in refused.read() else "the app"}
print(json.dumps(result))
