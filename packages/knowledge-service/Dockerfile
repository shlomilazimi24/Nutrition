FROM python:3.11-slim

WORKDIR /app

COPY packages/knowledge-service/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY packages/knowledge-service/src ./src
COPY data ./data

EXPOSE 8000

CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000"]
