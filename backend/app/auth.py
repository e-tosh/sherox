"""Admin sign-in: email one-time code -> signed JWT in an httpOnly cookie. No passwords stored."""

import hashlib
import logging
import secrets
import smtplib
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from email.utils import formatdate, make_msgid, parseaddr

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from .config import get_settings
from .db import get_db
from .emails import login_code
from .models import AdminLoginCode, AdminUser
from .security import RateLimiter, client_ip

log = logging.getLogger("sherox.auth")
router = APIRouter(prefix="/admin/api/auth", tags=["admin-auth"])
COOKIE = "sx_admin"
code_limit = RateLimiter(limit=5, window_s=900)
verify_limit = RateLimiter(limit=15, window_s=900)


class CodeRequest(BaseModel):
    email: EmailStr


class CodeVerify(BaseModel):
    email: EmailStr
    code: str


def _hash(code: str) -> str:
    return hashlib.sha256((get_settings().jwt_secret + code).encode()).hexdigest()


def _send(email: str, code: str, ip: str | None = None, user_agent: str | None = None) -> None:
    s = get_settings()
    if not s.smtp_host:
        if s.is_prod:
            raise HTTPException(500, "Email is not configured")
        log.warning("DEV login code for %s: %s", email, code)
        print(f"\n  >>> DEV login code for {email}: {code}\n", flush=True)
        return
    mail = login_code(code=code, email=email, minutes=s.otp_ttl_minutes, dashboard_url=f"{s.public_base_url.rstrip('/')}/admin/",
                      ip=ip, user_agent=user_agent)
    sender = parseaddr(s.smtp_from)[1]
    msg = EmailMessage()
    msg["Subject"] = mail.subject
    msg["From"], msg["To"] = s.smtp_from, email
    msg["Date"] = formatdate(localtime=True)
    msg["Message-ID"] = make_msgid(domain=sender.rpartition("@")[2] or None)
    msg["Auto-Submitted"] = "auto-generated"       # RFC 3834: no auto-replies / out-of-office loops
    msg["X-Auto-Response-Suppress"] = "All"        # same, for Outlook/Exchange
    msg.set_content(mail.text)                     # plain-text part first: fallback + spam-filter friendly
    msg.add_alternative(mail.html, subtype="html")
    try:
        # 465 = implicit TLS (SMTPS); anything else (587/25) upgrades with STARTTLS.
        if s.smtp_port == 465:
            smtp = smtplib.SMTP_SSL(s.smtp_host, s.smtp_port, timeout=15)
        else:
            smtp = smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=15)
            smtp.starttls()
        with smtp:
            if s.smtp_user:
                smtp.login(s.smtp_user, s.smtp_password)
            smtp.send_message(msg)
        log.info("Sign-in code emailed to %s", email)
    except (smtplib.SMTPException, OSError) as e:
        log.error("Sending login code to %s failed: %s", email, e)
        raise HTTPException(502, "Could not send the code email. Try again in a minute.")


@router.post("/request-code", status_code=204)
def request_code(body: CodeRequest, request: Request, db: Session = Depends(get_db)):
    code_limit.check(client_ip(request) + body.email.lower())
    email = body.email.lower()
    user = db.get(AdminUser, email)
    if not get_settings().admin_email_allowed(email) or not user or not user.active:
        # Same reply either way so outsiders can't discover who is on the team; the log says why.
        log.warning("Sign-in code NOT sent to %s: not in ADMIN_EMAILS / not an active admin", email)
        return
    db.execute(update(AdminLoginCode).where(AdminLoginCode.email == email, AdminLoginCode.used.is_(False)).values(used=True))
    code = f"{secrets.randbelow(1_000_000):06d}"
    db.add(AdminLoginCode(email=email, code_hash=_hash(code), expires_at=datetime.now(timezone.utc) + timedelta(minutes=get_settings().otp_ttl_minutes)))
    db.commit()
    _send(email, code, client_ip(request), request.headers.get("user-agent"))


@router.post("/verify")
def verify(body: CodeVerify, request: Request, response: Response, db: Session = Depends(get_db)):
    verify_limit.check(client_ip(request))
    email = body.email.lower()
    if not get_settings().admin_email_allowed(email):
        raise HTTPException(401, "That code didn’t work. Check it or request a new one.")
    if not (len(body.code.strip()) == 6 and body.code.strip().isdigit()):
        raise HTTPException(422, "The code is 6 digits.")
    row = db.scalar(
        select(AdminLoginCode).where(AdminLoginCode.email == email, AdminLoginCode.used.is_(False)).order_by(AdminLoginCode.id.desc())
    )
    bad = HTTPException(401, "That code didn’t work. Check it or request a new one.")
    if not row or row.expires_at < datetime.now(timezone.utc) or row.attempts >= 5:
        raise bad
    row.attempts += 1
    if not secrets.compare_digest(row.code_hash, _hash(body.code.strip())):
        db.commit()
        raise bad
    row.used = True
    db.commit()
    user = db.get(AdminUser, email)
    s = get_settings()
    token = jwt.encode(
        {"sub": email, "role": user.role, "exp": datetime.now(timezone.utc) + timedelta(hours=s.admin_session_hours)}, s.jwt_secret, "HS256"
    )
    response.set_cookie(COOKIE, token, httponly=True, secure=s.is_prod, samesite="strict", max_age=s.admin_session_hours * 3600, path=f"{s.base}/admin")
    return {"email": email, "role": user.role}


@router.post("/logout", status_code=204)
def logout(response: Response):
    response.delete_cookie(COOKIE, path=f"{get_settings().base}/admin")


def current_admin(request: Request, db: Session = Depends(get_db)) -> AdminUser:
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(401, "Sign in required")
    try:
        claims = jwt.decode(token, get_settings().jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Session expired, sign in again")
    user = db.get(AdminUser, claims["sub"])
    if not user or not user.active or not get_settings().admin_email_allowed(user.email):
        raise HTTPException(401, "Access removed")
    return user


def require_admin_role(user: AdminUser = Depends(current_admin)) -> AdminUser:
    if user.role != "admin":
        raise HTTPException(403, "Only admins can see contact details")
    return user


@router.get("/me")
def me(user: AdminUser = Depends(current_admin)):
    return {"email": user.email, "role": user.role}
