# Optional: self-host the RedShrew API as a container.
# Production runs it as a Vercel Python Function (ui/api/index.py) instead.
# Build from the ui/ folder:  docker build -f api/_lib/Dockerfile -t redshrew-api .
FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt gunicorn

COPY api/_lib/ .

ENV PORT=5001
ENV WEB_CONCURRENCY=1
EXPOSE 5001

CMD sh -c "gunicorn -b 0.0.0.0:${PORT:-5001} --workers ${WEB_CONCURRENCY:-1} --threads 2 --timeout 60 app:app"
