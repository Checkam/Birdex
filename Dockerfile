FROM python:3.12-slim

WORKDIR /app

# Dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Application
COPY app.py .
COPY static ./static
COPY templates ./templates

EXPOSE 10004

CMD ["python", "app.py"]