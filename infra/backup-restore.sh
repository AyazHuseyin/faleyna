#!/usr/bin/env bash
# 08.04: Şifreli PostgreSQL gece yedeği, 30 günlük saklama ve izole geri yükleme tatbikatı.
# Geçici medya satırlarını (app.transient_photo) mantıksal yedek dışında tutar.
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:?set local staging dir}"
KEY_FILE="${BACKUP_KEY_FILE:?set openssl passphrase file}"
DB_CONTAINER="${DB_CONTAINER:-faleyna-postgres}"
DB_USER="${PGUSER:-postgres}"
DB_NAME="${PGDATABASE:-faleyna}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
REMOTE_TARGET="${REMOTE_TARGET:-}" # örn. s3://faleyna-backups veya rclone remote:bucket
FAIL_WEBHOOK="${FAIL_WEBHOOK:-}"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
ARCHIVE="$BACKUP_DIR/faleyna-${STAMP}.dump.enc"

notify_failure() {
  local code=$?
  if [[ -n "$FAIL_WEBHOOK" ]]; then
    curl -fsS -X POST -H 'Content-Type: application/json' \
      -d "{\"service\":\"faleyna-backup\",\"status\":\"failed\",\"exitCode\":$code,\"at\":\"$STAMP\"}" \
      "$FAIL_WEBHOOK" || true
  fi
  exit "$code"
}
trap notify_failure ERR

install -d -m 0700 "$BACKUP_DIR"

# 1. Geçici medya tablosu hariç custom-format dump + AES-256-CBC PBKDF2 şifreleme
docker exec "$DB_CONTAINER" pg_dump -U "$DB_USER" -Fc --exclude-table-data='app.transient_photo' "$DB_NAME" \
  | openssl enc -aes-256-cbc -pbkdf2 -salt -pass "file:$KEY_FILE" -out "$ARCHIVE"
chmod 0600 "$ARCHIVE"
sha256sum "$ARCHIVE" > "${ARCHIVE}.sha256"

# 2. Sunucudan ayrı harici hedefe aktarım (yapılandırılmışsa zorunlu)
if [[ -n "$REMOTE_TARGET" ]]; then
  if command -v aws >/dev/null 2>&1 && [[ "$REMOTE_TARGET" == s3://* ]]; then
    aws s3 cp "$ARCHIVE" "${REMOTE_TARGET%/}/$(basename "$ARCHIVE")"
    aws s3 cp "${ARCHIVE}.sha256" "${REMOTE_TARGET%/}/$(basename "$ARCHIVE").sha256"
  elif command -v rclone >/dev/null 2>&1; then
    rclone copyto "$ARCHIVE" "${REMOTE_TARGET%/}/$(basename "$ARCHIVE")"
    rclone copyto "${ARCHIVE}.sha256" "${REMOTE_TARGET%/}/$(basename "$ARCHIVE").sha256"
  else
    echo "Harici yedek hedefi için aws veya rclone bulunamadı." >&2
    exit 3
  fi
fi

# 3. 30 günlük saklama penceresi dışındaki yerel eski yedekleri temizle
find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'faleyna-*.dump.enc' -o -name 'faleyna-*.dump.enc.sha256' \) -mtime +"$RETENTION_DAYS" -delete

# 4. İzole geçici veritabanına geri yükleme tatbikatı
DRILL_DB="faleyna_restore_drill_${STAMP}"
docker exec "$DB_CONTAINER" psql -U "$DB_USER" -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$DRILL_DB\";"
cleanup_drill() {
  docker exec "$DB_CONTAINER" psql -U "$DB_USER" -d postgres -c "DROP DATABASE IF EXISTS \"$DRILL_DB\";" >/dev/null 2>&1 || true
}
trap cleanup_drill EXIT

sha256sum -c "${ARCHIVE}.sha256"
openssl enc -d -aes-256-cbc -pbkdf2 -pass "file:$KEY_FILE" -in "$ARCHIVE" \
  | docker exec -i "$DB_CONTAINER" pg_restore -U "$DB_USER" -d "$DRILL_DB" --no-owner --exit-on-error
RESTORED_VERSION=$(docker exec "$DB_CONTAINER" psql -U "$DB_USER" -d "$DRILL_DB" -tAc "SELECT COALESCE(max(version),0) FROM app.migration;")
echo "Yedek ve izole geri yükleme tatbikatı başarılı. Arşiv: $ARCHIVE · Şema sürümü: $RESTORED_VERSION"
