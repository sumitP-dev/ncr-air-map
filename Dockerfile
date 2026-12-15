# Delhi NCR live air map: Python stdlib only, no packages to install.
FROM python:3.12-slim
WORKDIR /app
COPY server.py cpcb.py history.py ./
COPY public ./public
# History database lives here; mount a persistent volume at /data to keep it across deploys.
ENV HOST=0.0.0.0 PORT=8000 DATA_DIR=/data TRUST_PROXY=1 PYTHONUNBUFFERED=1
RUN mkdir -p /data && useradd --uid 10001 --no-create-home app && chown app /data
USER app
EXPOSE 8000
HEALTHCHECK --interval=60s --timeout=5s CMD python -c "import urllib.request,os;urllib.request.urlopen('http://127.0.0.1:%s/healthz' % os.environ.get('PORT','8000'),timeout=4)"
CMD ["python", "server.py"]
