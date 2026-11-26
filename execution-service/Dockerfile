FROM python:3.13-slim
RUN useradd --uid 10001 --no-create-home learner
COPY sandbox.py /opt/codequest/sandbox.py
USER 10001:10001
WORKDIR /tmp
ENTRYPOINT ["python", "-I", "-u", "/opt/codequest/sandbox.py"]
