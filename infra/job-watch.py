"""Host-side Faleyna job monitor. Never include application data in email."""
import json
import os
import re
import smtplib
import ssl
import subprocess
import sys
import time
from datetime import datetime, timezone
from email.message import EmailMessage
from pathlib import Path

ROOT = Path(__file__).resolve().parent
STATE = Path("/var/lib/faleyna-job-watch/state.json")
RECIPIENT = "faleynapp@gmail.com"
# Maximum idle time (seconds) after a successful poll.
PULSES = {
    "generation": {"generation": 300, "daily-ai": 300, "calendar": 300, "horoscope": 1800},
    "api": {"reading-push": 300, "calendar-push": 600, "email": 300},
    "worker": {"maintenance": 240},
}


def run(args, source=None):
    return subprocess.run(args, input=source, text=True, capture_output=True, timeout=15,
                          env={"PATH": os.defpath + ":/usr/local/bin"}, check=True).stdout.strip()


def snapshot(previous):
    now = time.time()
    problems = set()
    for role, jobs in PULSES.items():
        container = f"faleyna_uat-{role}-1"
        try:
            # One call for all mtimes. Missing heartbeat files are handled below.
            output = run(["docker", "exec", container, "find", "/tmp", "-maxdepth", "1",
                          "-name", "faleyna-pulse-*", "-printf", "%f %T@\n"])
            times = {line.split()[0].removeprefix("faleyna-pulse-"): float(line.split()[1])
                     for line in output.splitlines()}
            for job, limit in jobs.items():
                if now - times.get(job, 0) > limit:
                    problems.add(f"{role}/{job}")
            if role == "api" and now - times.get("email-failure", 0) < 900:
                problems.add("api/e-posta teslim hatası")
        except (OSError, subprocess.SubprocessError, ValueError):
            problems.add(f"{role}/servise erişilemiyor")
            problems.update(key for key in previous if key.startswith(role + "/"))
    try:
        rows = run(["docker", "exec", "-i", "faleyna_uat-db-1", "psql", "-XqAt",
                    "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "faleyna"],
                   (ROOT / "job-watch.sql").read_text())
        problems.update("DB/" + label for label in rows.splitlines())
    except (OSError, subprocess.SubprocessError):
        problems.add("DB/iş kuyrukları okunamadı")
        problems.update(key for key in previous if key.startswith("DB/"))
    backups = Path("/opt/faleyna/backups")
    try:
        newest = max((p.stat().st_mtime for p in backups.glob("faleyna-*.sql.gz")
                      if re.fullmatch(r"faleyna-\d{8}T\d{6}Z\.sql\.gz", p.name)
                      and p.stat().st_size > 0), default=0)
        if now - newest > 25 * 3600:
            problems.add("Gece veritabanı yedeği gecikti")
    except OSError:
        problems.add("Gece veritabanı yedeği okunamadı")
    return sorted(problems)


def send(subject, body):
    msg = EmailMessage()
    msg["Subject"] = "[Faleyna] " + subject
    msg["From"] = os.environ["EMAIL_FROM_ADDRESS"]
    msg["To"] = RECIPIENT
    msg.set_content(body)
    host, port = os.environ["EMAIL_SMTP_HOST"], int(os.environ.get("EMAIL_SMTP_PORT", "587"))
    tls = ssl.create_default_context()
    client = (smtplib.SMTP_SSL(host, port, timeout=15, context=tls) if port == 465
              else smtplib.SMTP(host, port, timeout=15))
    with client:
        if port != 465:
            client.starttls(context=tls)
        client.login(os.environ["EMAIL_SMTP_USER"], os.environ["EMAIL_SMTP_PASSWORD"])
        client.send_message(msg)


def save(state):
    temp = STATE.with_suffix(".tmp")
    temp.write_text(json.dumps(state, ensure_ascii=False))
    temp.replace(STATE)


def main():
    if sys.argv[1:] == ["--test-mail"]:
        send("İş izleme testi", "Bu bir test iletisidir. Faleyna görev izleyicisinin e-posta kanalı kontrol edildi.")
        return
    state = json.loads(STATE.read_text()) if STATE.exists() else {"active": [], "events": []}
    previous = set(state["active"])
    current = snapshot(previous)
    stamp = datetime.now(timezone.utc).isoformat(timespec="minutes")
    for label, keys in [("Sorun", set(current)-previous), ("Kontrol normale döndü", previous-set(current))]:
        if keys:
            state["events"].append(f"{stamp} {label} — " + ", ".join(sorted(keys)))
    state["active"] = current
    save(state)
    if state["events"]:
        send("Görev durumu değişti", "\n".join(state["events"]))
        state["events"] = []
        save(state)
    print("Etkin uyarılar:", ", ".join(current) or "yok")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # Never log SMTP responses, credentials, database output or user content.
        sys.exit("İzleme veya alarm teslimi başarısız: " + type(error).__name__)
