# The backup job (S4-01.1): pg_dump/pg_restore 18 to match the database,
# openssl to encrypt, rclone to upload to Cloudflare R2.
FROM postgres:18-alpine

RUN apk add --no-cache python3 openssl rclone

WORKDIR /app
COPY openow_backup.py .

ENTRYPOINT ["python3", "/app/openow_backup.py"]
CMD ["loop"]
