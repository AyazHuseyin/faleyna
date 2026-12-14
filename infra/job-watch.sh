#!/usr/bin/env bash
set -eu
source /opt/faleyna/uat/credentials.env
export EMAIL_SMTP_HOST EMAIL_SMTP_PORT EMAIL_SMTP_USER EMAIL_SMTP_PASSWORD EMAIL_FROM_ADDRESS
exec /usr/bin/python3 /opt/faleyna/job-watch/job-watch.py "$@"
