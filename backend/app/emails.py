"""Transactional email templates (dashboard sign-in code).

Built for real inboxes, not browsers: table layout, inline styles only, no web fonts, no images
(Gmail/Outlook block them by default), a hidden preheader, and a plain-text part for clients and
spam filters that prefer it. Every dynamic value is HTML-escaped.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from html import escape
import re

IST = timezone(timedelta(hours=5, minutes=30))

INK = "#2a1b3d"
MUTED = "#6b5f7a"
ROSE = "#ff5c8a"
LINE = "#ece6f2"
TINT = "#faf6fd"
PAGE = "#f4f0f8"
FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
MONO = "'SFMono-Regular',Menlo,Consolas,'Liberation Mono','Courier New',monospace"


@dataclass
class Rendered:
    subject: str
    text: str
    html: str


def describe_device(user_agent: str | None) -> str:
    """'Chrome on Windows' style summary. Deliberately coarse: enough to spot 'that wasn't me'."""
    ua = user_agent or ""
    browser = next((name for pat, name in [
        (r"Edg/", "Edge"), (r"OPR/|Opera", "Opera"), (r"SamsungBrowser", "Samsung Internet"),
        (r"Firefox/|FxiOS", "Firefox"), (r"Chrome/|CriOS", "Chrome"), (r"Safari/", "Safari"),
    ] if re.search(pat, ua)), "a browser")
    os_ = next((name for pat, name in [
        (r"Android", "Android"), (r"iPhone|iPad|iPod", "iOS"), (r"Windows", "Windows"),
        (r"Mac OS X|Macintosh", "macOS"), (r"CrOS", "ChromeOS"), (r"Linux", "Linux"),
    ] if re.search(pat, ua)), "an unknown device")
    return f"{browser} on {os_}"


def login_code(*, code: str, email: str, minutes: int, dashboard_url: str,
               ip: str | None, user_agent: str | None, when: datetime | None = None) -> Rendered:
    when = (when or datetime.now(timezone.utc)).astimezone(IST)
    stamp = when.strftime("%d %b %Y, %I:%M %p IST").lstrip("0")
    device = describe_device(user_agent)
    spaced = f"{code[:3]} {code[3:]}"  # 482 913: easier to read and type
    e = {k: escape(v) for k, v in dict(code=code, spaced=spaced, email=email, stamp=stamp, device=device,
                                         ip=ip or "unknown", url=dashboard_url).items()}

    subject = f"{code} is your Movement Twin dashboard code"

    text = f"""Your Movement Twin dashboard sign-in code

{spaced}

Enter this code on the sign-in page. It expires in {minutes} minutes and works once.
Dashboard: {dashboard_url}

Request details
  When:    {stamp}
  Device:  {device}
  IP:      {ip or "unknown"}

Didn't ask for this? Ignore this email. Nobody can sign in without the code.
Never share this code. Nobody from the team will ever ask you for it.

Sent to {email} because you have access to the Movement Twin research dashboard.
This is an automated message; replies are not monitored.
"""

    row = lambda k, v: (  # noqa: E731
        f'<tr><td style="padding:6px 0;color:{MUTED};font-size:13px;width:84px;vertical-align:top">{k}</td>'
        f'<td style="padding:6px 0;color:{INK};font-size:13px;font-weight:600">{v}</td></tr>')

    html = f"""<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light">
<title>{escape(subject)}</title>
</head>
<body style="margin:0;padding:0;background:{PAGE};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">Expires in {minutes} minutes · requested from {e['device']} · {e['stamp']}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:{PAGE}">
<tr><td align="center" style="padding:32px 16px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px">

    <!-- brand -->
    <tr><td style="padding:0 4px 16px">
      <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
        <td width="36" height="36" align="center" valign="middle" style="width:36px;height:36px;background:{ROSE};border-radius:10px;color:#ffffff;font:800 15px {FONT};letter-spacing:-0.5px">MT</td>
        <td style="padding-left:10px;font-family:{FONT}">
          <div style="font-size:15px;font-weight:800;color:{INK};line-height:1.2">Movement Twin</div>
          <div style="font-size:12px;color:{MUTED};line-height:1.3">Research dashboard</div>
        </td>
      </tr></table>
    </td></tr>

    <!-- card -->
    <tr><td style="background:#ffffff;border:1px solid {LINE};border-radius:16px;padding:32px 32px 28px;font-family:{FONT}">
      <h1 style="margin:0 0 8px;font-size:22px;line-height:1.3;color:{INK};font-weight:800">Your sign-in code</h1>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.55;color:{MUTED}">Enter this code on the dashboard sign-in page. It expires in <b style="color:{INK}">{minutes} minutes</b> and can be used once.</p>

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tr><td align="center" style="background:{TINT};border:1px dashed #f3b5c9;border-radius:14px;padding:22px 12px">
          <div style="font-family:{MONO};font-size:36px;line-height:1;font-weight:700;letter-spacing:8px;color:{INK}">{e['spaced']}</div>
          <div style="margin-top:10px;font-size:12px;color:{MUTED}">Valid for {minutes} minutes · single use</div>
        </td></tr>
      </table>

      <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 0"><tr>
        <td style="border-radius:10px;background:{INK}">
          <a href="{e['url']}" target="_blank" style="display:inline-block;padding:12px 20px;font:700 14px {FONT};color:#ffffff;text-decoration:none;border-radius:10px">Open the dashboard &rarr;</a>
        </td>
      </tr></table>

      <div style="height:1px;background:{LINE};margin:28px 0 18px;line-height:1px;font-size:1px">&nbsp;</div>

      <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:{MUTED};margin:0 0 6px">Request details</div>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="font-family:{FONT}">
        {row('When', e['stamp'])}
        {row('Device', e['device'])}
        {row('IP address', e['ip'])}
      </table>

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:20px">
        <tr><td style="background:#fff7ec;border-radius:10px;padding:12px 14px;font-size:13px;line-height:1.5;color:#6a4a1c">
          <b>Didn&rsquo;t ask for this?</b> Ignore this email &mdash; nobody can sign in without the code.
          Never share it: nobody from the team will ever ask you for it.
        </td></tr>
      </table>
    </td></tr>

    <!-- footer -->
    <tr><td style="padding:18px 8px 0;font-family:{FONT};font-size:12px;line-height:1.55;color:{MUTED};text-align:center">
      Sent to <span style="color:{INK}">{e['email']}</span> because you have access to the Movement Twin research dashboard.<br>
      Automated message &middot; replies are not monitored.
    </td></tr>

  </table>
</td></tr>
</table>
</body>
</html>"""
    return Rendered(subject=subject, text=text, html=html)
