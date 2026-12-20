FROM python:3.12-slim@sha256:d348349087e79cfc52b4a3eda389c62ff9cee8f71f01cafb9e0f4e3e7eb70c14
WORKDIR /app
COPY Deployment/admin_gateway/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir --require-hashes --only-binary=:all: -r requirements.txt && useradd --uid 10001 --create-home gateway && mkdir /state && chown gateway /state
COPY Deployment/admin_gateway /app/Deployment/admin_gateway
COPY web /app/web
COPY img /app/img
USER gateway
ENV DJANGO_SETTINGS_MODULE=Deployment.admin_gateway.settings ADMIN_SESSION_DB=/state/sessions.sqlite3
EXPOSE 8080
CMD ["sh","-ec","python -m django migrate --noinput >/dev/null && exec gunicorn Deployment.admin_gateway.wsgi:application --bind 0.0.0.0:8080 --workers 2 --threads 4 --timeout 30 --no-control-socket --access-logfile /dev/null --error-logfile -"]
