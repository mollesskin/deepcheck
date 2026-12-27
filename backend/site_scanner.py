"""Check a website for AI-generated images.

Security: the server downloads whatever address a visitor types in, so every
request is validated to stop server-side request forgery (SSRF):
  * only http/https on ports 80/443;
  * the host name is resolved here and the connection goes to that exact IP
    (no second DNS lookup, so DNS rebinding cannot swap the address);
  * every resolved address must be public (no localhost, private, link-local,
    cloud-metadata or other reserved ranges);
  * redirects are followed manually and each hop is validated again;
  * strict limits on time, size and the number of images.
Set DEEPCHECK_ALLOW_PRIVATE=1 only on a developer machine to test against localhost.
"""

import base64
import http.client
import ipaddress
import os
import re
import socket
import ssl
import time
from html.parser import HTMLParser
from io import BytesIO
from urllib.parse import urljoin, urlparse

from PIL import Image

from detectors import analyze_many

ALLOW_PRIVATE = os.environ.get("DEEPCHECK_ALLOW_PRIVATE") == "1"

TOTAL_TIMEOUT = 60        # seconds for the whole scan
CONNECT_TIMEOUT = 8
MAX_HTML_BYTES = 2 * 1024 * 1024
MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_REDIRECTS = 4
MAX_IMAGES = 8            # images that are actually analysed
MAX_CANDIDATES = 24       # image URLs we are willing to try
MIN_IMAGE_SIDE = 150
THUMB_SIDE = 160

AI_T, REAL_T = 0.65, 0.35

USER_AGENT = "DeepCheckBot/1.0 (university project; user-requested page check)"
IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
SKIP_IMAGE = re.compile(r"(sprite|icon|logo|avatar|pixel|tracking|badge|emoji|spacer|blank|1x1|banner-ad)", re.I)

Image.MAX_IMAGE_PIXELS = 50_000_000


class ScanError(Exception):
    """Carries a short code the frontend can translate."""

    def __init__(self, code, detail=""):
        super().__init__(code)
        self.code = code
        self.detail = detail


# ---------------------------------------------------------------- safe fetching

def _resolve_public(host, port):
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except socket.gaierror:
        raise ScanError("dns_failed")

    addresses = []

    for family, _, _, _, sockaddr in infos:
        ip = ipaddress.ip_address(sockaddr[0])

        if not ALLOW_PRIVATE and not ip.is_global:
            raise ScanError("blocked_address")

        addresses.append((family, sockaddr[0]))

    if not addresses:
        raise ScanError("dns_failed")

    return addresses[0]


def _validate_url(url):
    parsed = urlparse(url)

    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ScanError("invalid_url")

    if parsed.username or parsed.password:
        raise ScanError("invalid_url")

    port = parsed.port or (443 if parsed.scheme == "https" else 80)

    if not ALLOW_PRIVATE and port not in (80, 443):
        raise ScanError("blocked_port")

    return parsed, port


def fetch(url, max_bytes, deadline, truncate=False, accept="*/*"):
    """Download `url` safely. Returns (final_url, content_type, body, charset)."""
    for _ in range(MAX_REDIRECTS + 1):
        parsed, port = _validate_url(url)
        family, ip = _resolve_public(parsed.hostname, port)

        remaining = deadline - time.monotonic()
        if remaining <= 1:
            raise ScanError("timeout")

        try:
            sock = socket.create_connection((ip, port), timeout=min(CONNECT_TIMEOUT, remaining))

            if parsed.scheme == "https":
                context = ssl.create_default_context()
                sock = context.wrap_socket(sock, server_hostname=parsed.hostname)

            connection_class = (http.client.HTTPSConnection if parsed.scheme == "https"
                                else http.client.HTTPConnection)
            conn = connection_class(parsed.hostname, port, timeout=CONNECT_TIMEOUT)
            conn.sock = sock  # connect to the vetted IP, keep the real Host header

            path = parsed.path or "/"
            if parsed.query:
                path += "?" + parsed.query

            conn.request("GET", path, headers={
                "User-Agent": USER_AGENT,
                "Accept": accept,
                "Accept-Encoding": "identity",  # no compression: no decompression bombs
                "Connection": "close",
            })
            response = conn.getresponse()
        except ScanError:
            raise
        except (OSError, ssl.SSLError, http.client.HTTPException):
            raise ScanError("fetch_failed")

        try:
            if response.status in (301, 302, 303, 307, 308):
                location = response.getheader("Location")
                if not location:
                    raise ScanError("fetch_failed")
                url = urljoin(url, location)
                continue

            if response.status >= 400:
                raise ScanError("http_error", str(response.status))

            content_type = (response.getheader("Content-Type") or "").split(";")[0].strip().lower()
            charset = response.msg.get_content_charset() or "utf-8"
            body = bytearray()

            while True:
                if time.monotonic() > deadline:
                    raise ScanError("timeout")

                chunk = response.read(65536)
                if not chunk:
                    break

                body.extend(chunk)

                if len(body) > max_bytes:
                    if truncate:
                        del body[max_bytes:]
                        break
                    raise ScanError("too_large")

            return url, content_type, bytes(body), charset
        except (OSError, ssl.SSLError, http.client.HTTPException):
            raise ScanError("fetch_failed")
        finally:
            conn.close()

    raise ScanError("too_many_redirects")


# ---------------------------------------------------------------- HTML parsing

class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title = ""
        self.images = []   # (url, width_attr, height_attr, priority)
        self._in_title = False

    def handle_starttag(self, tag, attrs):
        a = {k: (v or "") for k, v in attrs}

        if tag == "title":
            self._in_title = True

        if tag == "meta":
            key = (a.get("property") or a.get("name") or "").lower()
            if key in ("og:image", "twitter:image") and a.get("content"):
                self.images.append((a["content"], 0, 0, 0))

        if tag in ("img", "source"):
            src = a.get("src") or a.get("data-src") or a.get("data-lazy-src") or a.get("data-original")
            srcset = a.get("srcset") or a.get("data-srcset")

            if srcset:
                best = self._best_from_srcset(srcset)
                src = best or src

            if src and not src.startswith("data:"):
                self.images.append((src, _to_int(a.get("width")), _to_int(a.get("height")), 1))

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False

    def handle_data(self, data):
        if self._in_title:
            self.title += data

    @staticmethod
    def _best_from_srcset(srcset):
        best_url, best_w = None, -1

        for part in srcset.split(","):
            bits = part.strip().split()

            if not bits:
                continue

            width = _to_int(bits[1][:-1]) if len(bits) > 1 and bits[1].endswith("w") else 0

            if width >= best_w:
                best_url, best_w = bits[0], width

        return best_url


def _to_int(value):
    try:
        return int(str(value).strip().rstrip("px"))
    except (TypeError, ValueError):
        return 0


def _image_candidates(page, base_url):
    seen, result = set(), []

    for src, width, height, _ in page.images:
        if (width and width < 100) or (height and height < 100):
            continue

        url = urljoin(base_url, src.strip())
        parsed = urlparse(url)

        if parsed.scheme not in ("http", "https"):
            continue

        path = parsed.path.lower()

        if path.endswith((".svg", ".gif", ".ico", ".avif")) or SKIP_IMAGE.search(path):
            continue

        if url in seen:
            continue

        seen.add(url)
        result.append(url)

        if len(result) >= MAX_CANDIDATES:
            break

    return result


# ---------------------------------------------------------------- verdict rules

def verdict_of(probability):
    if probability >= AI_T:
        return "ai"
    if probability <= REAL_T:
        return "real"
    return "uncertain"


def images_verdict(verdicts):
    if not verdicts:
        return None

    total = len(verdicts)
    ai_share = verdicts.count("ai") / total
    unsure_share = verdicts.count("uncertain") / total

    if ai_share >= 0.5:
        return "ai"
    if ai_share <= 0.2 and unsure_share <= 0.5:
        return "real"
    return "uncertain"


# ---------------------------------------------------------------- the scan

def _thumbnail(image):
    thumb = image.copy()
    thumb.thumbnail((THUMB_SIDE, THUMB_SIDE))
    buffer = BytesIO()
    thumb.save(buffer, "JPEG", quality=70)
    return "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode()


def normalize_url(raw):
    raw = (raw or "").strip()

    if not raw or len(raw) > 2048 or any(c.isspace() for c in raw):
        raise ScanError("invalid_url")

    if "://" not in raw:
        raw = "https://" + raw

    _validate_url(raw)
    return raw


def scan_site(raw_url):
    deadline = time.monotonic() + TOTAL_TIMEOUT
    url = normalize_url(raw_url)

    final_url, content_type, body, charset = fetch(
        url, MAX_HTML_BYTES, deadline, truncate=True,
        accept="text/html,application/xhtml+xml",
    )

    if content_type not in ("text/html", "application/xhtml+xml", ""):
        raise ScanError("not_html")

    parser = PageParser()
    parser.feed(body.decode(charset, errors="replace"))

    images, skipped = [], 0
    candidates = _image_candidates(parser, final_url)

    for image_url in candidates:
        if len(images) >= MAX_IMAGES or time.monotonic() > deadline - 5:
            break

        try:
            _, kind, data, _ = fetch(image_url, MAX_IMAGE_BYTES, deadline, accept="image/*")

            if kind not in IMAGE_TYPES:
                skipped += 1
                continue

            with Image.open(BytesIO(data)) as source:
                image = source.convert("RGB")

            if min(image.size) < MIN_IMAGE_SIDE:
                skipped += 1
                continue
        except (ScanError, OSError, Image.DecompressionBombError, ValueError):
            skipped += 1
            continue

        images.append((image_url, image))

    checked = analyze_many([image for _, image in images]) if images else []
    results = [{
        "url": image_url,
        "width": image.width,
        "height": image.height,
        "ai_probability": round(probability, 4),
        "prediction": verdict_of(probability),
        "models": per_model,
        "thumbnail": _thumbnail(image),
    } for (image_url, image), (probability, per_model) in zip(images, checked)]

    verdicts = [r["prediction"] for r in results]
    image_part = images_verdict(verdicts)

    return {
        "url": final_url,
        "title": " ".join(parser.title.split())[:160],
        "site_verdict": image_part or "no_content",
        "images": {
            "found": len(candidates),
            "analyzed": len(results),
            "skipped": skipped,
            "ai": verdicts.count("ai"),
            "real": verdicts.count("real"),
            "uncertain": verdicts.count("uncertain"),
            "verdict": image_part,
            "items": results,
        },
    }
