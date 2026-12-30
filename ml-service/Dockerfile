FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN sed 's/^xgboost.*/xgboost-cpu>=2.0.0/' requirements.txt > /tmp/req-cpu.txt \
    && pip install --no-cache-dir -r /tmp/req-cpu.txt \
    && rm -f /tmp/req-cpu.txt

COPY config.py models.py prediction_service.py db_service.py alert_service.py scheduler.py main.py train_mock_model.py ./
COPY demand_model.json demand_model.joblib ./

EXPOSE 8500

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8500"]
