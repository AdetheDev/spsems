# The SPSEMS backend (Django). Runs on any container host: Cloudflare Containers, Render,
# Railway, Fly.io. Configure it with environment variables (see .env.example); no .env file is
# copied into the image.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DJANGO_ENV=production \
    PORT=4000

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY config ./config
COPY core ./core
COPY console ./console
COPY labs ./labs
COPY manage.py .

# Run as an unprivileged user.
RUN useradd --create-home --uid 10001 app
USER app

EXPOSE 4000
# Migrations are a separate, deliberate step (python manage.py migrate), not run on start.
CMD ["sh", "-c", "exec gunicorn config.wsgi --workers ${WEB_CONCURRENCY:-3} --bind 0.0.0.0:${PORT} --access-logfile -"]
