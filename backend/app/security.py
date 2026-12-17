import hashlib
import hmac
import secrets
import string
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

from .config import get_settings


def hmac_hex(value: str) -> str:
    return hmac.new(get_settings().device_salt.encode(), value.encode(), hashlib.sha256).hexdigest()


def client_ip(request: Request) -> str:
    # Behind nginx/Cloudflare set X-Real-IP; never trust it on a directly exposed server.
    return request.headers.get("x-real-ip") or (request.client.host if request.client else "0.0.0.0")


def short_code(n: int = 8) -> str:
    alphabet = string.ascii_uppercase + string.digits
    alphabet = alphabet.translate({ord(c): None for c in "O0I1"})
    return "".join(secrets.choice(alphabet) for _ in range(n))


class RateLimiter:
    """Small in-process sliding-window limiter. Use Redis/nginx limits if you run >1 worker host."""

    def __init__(self, limit: int, window_s: int):
        self.limit, self.window = limit, window_s
        self.hits: dict[str, deque] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        q = self.hits[key]
        while q and now - q[0] > self.window:
            q.popleft()
        if len(q) >= self.limit:
            raise HTTPException(429, "Too many requests, slow down a little")
        q.append(now)
