/* Real-time ML series: all lesson content. Edit text, code and connections here. */
const RT_PARTS = {
  data:    { e: '🗄️', n: 'Payment history', x: 1, y: 4, out: 'past payments', needs: 'new payments to store',
             what: 'A table of past payments, each marked fraud or genuine.', tools: 'BigQuery, Snowflake, PostgreSQL, Parquet files' },
  train:   { e: '🏋️', n: 'Training job', x: 2, y: 2, out: 'a trained model', needs: 'labelled examples or a signal to start',
             what: 'Reads labelled examples and fits a model.', tools: 'scikit-learn, XGBoost, PyTorch' },
  model:   { e: '📦', n: 'Model file', x: 2, y: 1, out: 'a trained model', needs: 'a trained model to save',
             what: 'The trained model saved to disk so another program can load it.', tools: 'joblib, ONNX, cloud storage' },
  batch:   { e: '🌙', n: 'Nightly scoring', x: 1, y: 1, out: 'a list of suspicious payments', needs: 'a trained model',
             what: 'Wakes up once a day, scores every payment and writes a report.', tools: 'cron, Airflow, Spark' },
  app:     { e: '🛒', n: 'Checkout app', x: 0, y: 1, out: 'new payments', needs: 'nothing here, because it is where payments begin',
             what: 'Where customers pay. It needs an answer before the money moves.', tools: 'Your own website or mobile backend' },
  api:     { e: '⚡', n: 'Prediction API', x: 1, y: 1, out: 'its decisions', needs: 'a payment to score, a model, and fresh features',
             what: 'A small web service. One payment goes in, approve or block comes out.', tools: 'FastAPI, BentoML, KServe, Docker' },
  stream:  { e: '🌊', n: 'Event stream', x: .5, y: 2, out: 'a live feed of everything that happens', needs: 'events such as payments, decisions or labels',
             what: 'An ordered log of events. Any number of programs can read it, live or from the past.', tools: 'Apache Kafka, Redpanda, Amazon Kinesis, Google Pub/Sub' },
  feat:    { e: '🧮', n: 'Stream processor', x: 1, y: 3, out: 'up-to-date features', needs: 'the live feed of events',
             what: 'Keeps running totals per card, such as payments in the last minute.', tools: 'Apache Flink, Quix Streams, Spark Structured Streaming' },
  store:   { e: '🧊', n: 'Feature store', x: 2, y: 3, out: 'the latest features for each card', needs: 'computed features to keep',
             what: 'Answers “what do we know about this card right now?” in about a millisecond, and keeps history for training.', tools: 'Feast, Redis, DynamoDB, Tecton' },
  labels:  { e: '🏷️', n: 'Fraud reports', x: 0, y: 3, out: 'the true outcome of past payments', needs: 'nothing here, because it comes from customers and banks',
             what: 'Chargebacks and customer complaints. They tell you what really happened, but late.', tools: 'Bank chargeback feeds, support tickets, Label Studio for manual review' },
  monitor: { e: '📟', n: 'Monitor', x: 0, y: 4, out: 'an alert when quality drops', needs: 'decisions and true outcomes from the stream',
             what: 'Compares decisions with true outcomes and raises an alert when quality drops.', tools: 'Evidently, Prometheus, Grafana' },
  sched:   { e: '🔁', n: 'Retrain pipeline', x: 2, y: 4, out: 'a signal to start training', needs: 'an alert or a schedule',
             what: 'Runs data checks, training and tests in order when an alert or a timer starts it.', tools: 'Airflow, Dagster, Prefect, Kubeflow Pipelines' },
  registry:{ e: '📚', n: 'Model registry', x: 2, y: 1, out: 'the approved model version', needs: 'a new model version',
             what: 'Stores every model version and records which one is live, so you can go back.', tools: 'MLflow, Weights & Biases, SageMaker Model Registry' },
  learner: { e: '🌱', n: 'Online learner', x: .5, y: 0, out: 'a slightly better model, again and again', needs: 'labelled events, one at a time',
             what: 'Updates the model a little after each labelled payment, with no full retraining.', tools: 'River, Vowpal Wabbit, scikit-learn partial_fit' },
  guard:   { e: '🛡️', n: 'Release gate', x: 2, y: 0, out: 'only models that passed the test', needs: 'a candidate model to test',
             what: 'Tests each candidate against the live model on payments checked by people. Worse models stop here.', tools: 'MLflow aliases, Argo Rollouts, your own test script' }
};
/* via: bend points, in board coordinates, that keep a wire clear of other parts */
const RT_WIRES = {
  'data>train':   { via: [[1.5, 3.4], [1.5, 2.6]], ask: 'Give the training job examples to learn from.', ok: 'The training job now has labelled payments to learn from.', cut: 'The training job has nothing to learn from.' },
  'train>model':  { ask: 'Save what the training job learned.', ok: 'The trained model is now a file that other programs can load.', cut: 'The model only exists in memory and is lost when training ends.' },
  'model>batch':  { ask: 'Let the nightly job use the saved model.', ok: 'Every night, the job scores the day’s payments. It finds fraud, but hours too late.', cut: 'The nightly job has no model, so its report is empty.' },
  'model>api':    { ask: 'Give the API a model to predict with.', ok: 'The API loads the model once and keeps it in memory, ready to answer.', cut: 'The API has no model, so it lets every payment through.' },
  'app>api':      { ask: 'Send each payment for a decision before the money moves.', ok: 'The checkout asks and waits a few milliseconds. Fraud can now be stopped in time.', cut: 'The checkout stops asking. Every payment goes through unchecked.' },
  'app>stream':   { ask: 'Record every payment as an event.', ok: 'Each payment is now an event that any program can read.', cut: 'The stream gets no payments. Everything that depends on fresh events goes stale.' },
  'api>stream':   { ask: 'Record every decision the API makes.', ok: 'Decisions are logged too. You need them later to check who was right.', cut: 'Nobody knows what the API decided, so its quality can’t be checked.' },
  'stream>data':  { via: [[.53, 3.4]], ask: 'Keep a permanent copy of the events for training.', ok: 'The history table now fills itself.', cut: 'The history stops growing. New models would learn from old payments.' },
  'stream>feat':  { ask: 'Count recent payments per card as they happen.', ok: 'The processor sees each payment as it happens and updates the counts.', cut: 'The counts freeze, so bursts of small payments look normal.' },
  'feat>store':   { ask: 'Keep the latest counts somewhere quick to read.', ok: 'The latest count for every card is one quick lookup away.', cut: 'The counts are computed and then thrown away.' },
  'store>api':    { via: [[1.25, 2]], ask: 'Let the API look up fresh features.', ok: 'The API now sees how busy a card has been in the last minute.', cut: 'The API guesses without the live count and misses bursts of small payments.' },
  'store>train':  { ask: 'Train on the same features the API will see.', ok: 'Training and live scoring now use the same numbers, so the model can trust the new feature.', cut: 'The model never learns what the live count means, so it ignores it.' },
  'labels>stream':{ ask: 'Bring in the true outcomes when they arrive.', ok: 'Fraud reports flow in and can be matched to earlier decisions.', cut: 'No true outcomes arrive. The system can’t tell a good decision from a bad one.' },
  'stream>monitor':{ via: [[.47, 3.4]], ask: 'Compare decisions with true outcomes.', ok: 'Your team can now see the real catch rate.', cut: 'The monitor goes blind. If quality drops, nobody hears about it.' },
  'monitor>sched':{ via: [[.35, 4.62], [1.65, 4.62]], ask: 'Let an alert start the repair.', ok: 'An alert now starts the pipeline without waiting for a person.', cut: 'Alerts still ring, but nothing reacts to them.' },
  'sched>train':  { via: [[1.55, 3.4], [1.55, 2.6]], ask: 'Have the pipeline run the training job.', ok: 'The pipeline can now train on recent payments.', cut: 'The pipeline starts, but no training happens.' },
  'train>registry':{ ask: 'Store each new model as a numbered version.', ok: 'Each training run now creates a version you can compare or go back to.', cut: 'New models have nowhere to go, so the old one stays live.' },
  'registry>api': { ask: 'Have the API load the approved version.', ok: 'When a new version is approved, the API picks it up without a restart.', cut: 'The API keeps the version it already has. New ones never reach customers.' },
  'stream>learner':{ via: [[.5, 1]], ask: 'Feed labelled payments to the learner one at a time.', ok: 'Every labelled payment now teaches the model something.', cut: 'The learner gets no examples, so it stops improving.' },
  'learner>registry':{ ask: 'Publish the updated model regularly.', ok: 'A fresh version goes live every couple of seconds.', cut: 'The learner keeps learning, but customers never benefit.' },
  'learner>guard':{ ask: 'Test the learner’s updates before they go live.', ok: 'Each update now has to pass a test first.', cut: 'The learner’s updates have nowhere to go.' },
  'train>guard':  { via: [[1.5, 1.45], [1.5, .55]], ask: 'Test retrained models in the same way.', ok: 'Retrained models take the same test. There is no back door.', cut: 'Retrained models can’t be released.' },
  'guard>registry':{ ask: 'Release only the models that pass.', ok: 'Only models about as good as the live one, or better, get through.', cut: 'Nothing is released. The last good version stays live.' }
};
const RT_STEPS = [
{ slug: 'offline-model', title: 'Start with an offline model', short: 'Offline model',
  goal: 'A shop wants to stop card fraud. The simplest system learns from past payments, then checks each day’s payments overnight.',
  add: ['data', 'train', 'model', 'batch'], drop: [], wires: ['data>train', 'train>model', 'model>batch'],
  gap: 'It works, and many good systems stop here. But the report arrives the next morning, when the money has already gone.',
  code: [['train.py', `import joblib
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

FEATURES = ["amount", "abroad", "new_device"]

payments = pd.read_parquet("payments.parquet")

# Fraud is rare, so tell the model to pay extra attention to it
model = make_pipeline(
    StandardScaler(),
    LogisticRegression(class_weight="balanced"),
)
model.fit(payments[FEATURES], payments["is_fraud"])

joblib.dump(model, "model.joblib")`], ['score_nightly.py', `# Started by cron at 02:00:  0 2 * * * python score_nightly.py
import joblib
import pandas as pd

FEATURES = ["amount", "abroad", "new_device"]

model = joblib.load("model.joblib")
today = pd.read_parquet("payments_today.parquet")

today["risk"] = model.predict_proba(today[FEATURES])[:, 1]
today[today["risk"] > 0.5].to_csv("suspicious.csv", index=False)`]],
  tries: ['Cut the wire between the model file and nightly scoring. The report goes empty.', 'Look at “Fraud stopped in time”. It stays at 0%, however good the model is.'],
  learn: 'Offline means the model learns from stored data and predicts in batches. Choose it when an answer tomorrow is good enough.' },
{ slug: 'prediction-api', title: 'Answer while the customer waits', short: 'Prediction API',
  goal: 'The nightly job is gone. The same model now sits behind an API, so the checkout can ask about each payment before the money moves.',
  add: ['app', 'api'], drop: ['batch'], wires: ['model>api', 'app>api'],
  gap: 'Predictions are now live, but the payments themselves aren’t saved anywhere. The history table is getting old.',
  code: [['api.py', `# Run with:  uvicorn api:app
import joblib
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()
model = joblib.load("model.joblib")  # load once, not on every request

class Payment(BaseModel):
    amount: float
    abroad: bool
    new_device: bool

@app.post("/score")
def score(payment: Payment):
    row = pd.DataFrame([payment.model_dump()])
    risk = float(model.predict_proba(row)[0, 1])
    return {"risk": risk, "decision": "block" if risk > 0.5 else "approve"}`]],
  tries: ['Cut the wire from the checkout to the API. All fraud gets through.', 'Cut the model wire instead. The API still answers, but it has to let everything pass. Deciding what happens then is called choosing a fallback.'],
  learn: 'Only the prediction is real time here. The model itself is still trained offline, and for many products that’s enough.' },
{ slug: 'event-stream', title: 'Write everything down as events', short: 'Event stream',
  goal: 'An event stream records each payment and each decision the moment it happens. Any new part can read from it without changing the checkout.',
  add: ['stream'], drop: [], wires: ['app>stream', 'api>stream', 'stream>data'],
  gap: 'The catch rate hasn’t moved, and that’s expected. This step is plumbing, and the next five depend on it.',
  code: [['checkout_events.py', `import json
import time
from confluent_kafka import Producer

producer = Producer({"bootstrap.servers": "localhost:9092"})

def record_payment(payment: dict):
    event = {**payment, "ts": time.time()}
    producer.produce(
        "payments",
        key=payment["card_id"],  # same card, same partition, so order is kept
        value=json.dumps(event),
    )
    producer.poll(0)  # send in the background; the customer doesn't wait

# Call producer.flush() once, when the app shuts down`]],
  tries: ['Cut the wire from the stream to the history. The saved-payments counter stops.', 'Cut the wire from the checkout to the stream. Payments are still scored, because the API doesn’t depend on the stream.'],
  learn: 'The checkout writes each event once and doesn’t need to know who reads it. That’s how you add parts later without breaking what already works.' },
{ slug: 'live-features', title: 'Give the model fresh facts', short: 'Live features',
  goal: 'Some thieves make many small payments very quickly. No single payment looks odd, so the model needs a live count of recent payments for each card.',
  add: ['feat', 'store'], drop: [], wires: ['stream>feat', 'feat>store', 'store>train', 'store>api'],
  gap: 'The model catches far more fraud now. But only this simulation knows that. Your team has no way to measure it yet.',
  code: [['features.py', `import json
import redis
from confluent_kafka import Consumer

db = redis.Redis()

def update_count(card_id: str, payment_id: str, ts: float) -> int:
    """Payments made with this card in the last 60 seconds."""
    key = f"recent:{card_id}"
    db.zadd(key, {payment_id: ts})              # add this payment
    db.zremrangebyscore(key, 0, ts - 60)        # forget the old ones
    db.expire(key, 120)
    return db.zcard(key)

def run():
    consumer = Consumer({
        "bootstrap.servers": "localhost:9092",
        "group.id": "features",
        "auto.offset.reset": "earliest",
    })
    consumer.subscribe(["payments"])
    while True:
        msg = consumer.poll(1.0)
        if msg is None or msg.error():
            continue
        p = json.loads(msg.value())
        count = update_count(p["card_id"], p["payment_id"], p["ts"])
        db.hset(f"card:{p['card_id']}", "payments_last_minute", count)

if __name__ == "__main__":
    run()`], ['api.py, new lines', `# The API adds the live feature before it scores a payment
def live_features(card_id: str) -> dict:
    count = db.hget(f"card:{card_id}", "payments_last_minute")
    return {"payments_last_minute": int(count or 0)}

# Train on the count as it was at the moment of each payment,
# never on today's value. Otherwise the model learns from the future.`]],
  tries: ['Cut only the wire from the store to the API. The model expects a number it no longer gets, and bursts slip through.', 'Repair it, then cut the store’s wire to training. The API has the count, but the model never learned to use it.'],
  learn: 'If training and live scoring compute a feature differently, quality drops without any error message. This is called training-serving skew, and a feature store exists to prevent it.' },
{ slug: 'monitoring', title: 'Find out when the model is wrong', short: 'Monitoring',
  goal: 'True outcomes arrive late, often weeks after the payment. Match them to past decisions and you can see how the model is really doing.',
  add: ['labels', 'monitor'], drop: [], wires: ['labels>stream', 'stream>monitor'],
  gap: 'The alarm rings, but a person still has to fix the problem. Next, the system repairs itself.',
  events: ['drift'],
  code: [['monitor.py', `from collections import deque
from prometheus_client import Gauge

decisions = {}               # payment_id -> did we block it?
caught = deque(maxlen=500)   # outcomes of the last 500 real frauds
catch_rate = Gauge("fraud_catch_rate", "Share of real fraud we blocked")

def on_decision(event: dict):
    decisions[event["payment_id"]] = event["decision"] == "block"

def on_label(event: dict):
    """Labels arrive days or weeks after the decision."""
    blocked = decisions.pop(event["payment_id"], None)
    if blocked is None or not event["is_fraud"]:
        return
    caught.append(blocked)
    catch_rate.set(sum(caught) / len(caught))

# In production, keep decisions in a database, not in memory.
# Grafana draws the gauge. An alert rule fires when it falls below 0.7.`]],
  tries: ['Press “Fraudsters change tactics”. The catch rate falls and, a few seconds later, the monitor notices.', 'Cut the wire from the fraud reports and change tactics again. The model still fails, but now in silence.'],
  learn: 'The world changes and the model doesn’t. That’s drift. One trap: a blocked payment never gets a fraud report, so have people review a small random sample of the blocked ones too.' },
{ slug: 'auto-retraining', title: 'Let the system retrain itself', short: 'Auto retraining',
  goal: 'An alert now starts a pipeline that trains on recent payments. A model registry replaces the single file, so every version is kept.',
  add: ['sched', 'registry'], drop: ['model'], wires: ['monitor>sched', 'sched>train', 'train>registry', 'registry>api'],
  gap: 'The system recovers, but only after quality has dropped, the alarm has rung and a full training run has finished.',
  events: ['drift'], ghost: 'Caught by a model that never changes',
  code: [['retrain.py', `import mlflow
from mlflow import MlflowClient

def retrain(X, y, model):
    """Run by the pipeline when an alert fires, and once a week anyway."""
    with mlflow.start_run():
        model.fit(X, y)
        mlflow.log_param("rows", len(X))
        info = mlflow.sklearn.log_model(
            model,
            name="model",
            registered_model_name="fraud",
        )
    # Move the "live" label to the new version
    MlflowClient().set_registered_model_alias(
        "fraud", "live", info.registered_model_version
    )

# The API always asks for whichever version is live:
#   model = mlflow.sklearn.load_model("models:/fraud@live")
# To go back, point "live" at the previous version.`]],
  tries: ['Press “Fraudsters change tactics” and wait. Watch the alert, the training run and the recovery.', 'Cut the wire from the stream to the history and try again. Retraining fails because it has no fresh data.'],
  learn: 'This is continuous training. For most teams it’s the right place to stop, because it adapts by itself and is still easy to test and undo.' },
{ slug: 'online-learning', title: 'Learn from every payment', short: 'Online learning',
  goal: 'The online learner doesn’t wait for a full training run. It adjusts the model a little each time a true outcome arrives.',
  add: ['learner'], drop: [], wires: ['stream>learner', 'learner>registry'],
  gap: 'The model now adapts within seconds. But it believes everything it’s told, including lies.',
  events: ['drift', 'attack'], ghost: 'Caught by a model that never changes',
  code: [['learner.py', `from river import linear_model, optim, preprocessing

model = (
    preprocessing.StandardScaler()
    | linear_model.LogisticRegression(optimizer=optim.SGD(0.05))
)

waiting = {}  # payment_id -> the features we used at decision time

def on_payment(event: dict) -> float:
    x = event["features"]
    waiting[event["payment_id"]] = x
    return model.predict_proba_one(x).get(True, 0.0)

def on_label(event: dict):
    x = waiting.pop(event["payment_id"], None)
    if x is not None:
        model.learn_one(x, event["is_fraud"])  # one small step

# Learn from the features saved at decision time, not today's values.`]],
  tries: ['Change tactics and compare with step 6. The model starts to recover as soon as the first new reports arrive.', 'Now press “Send bad labels”. Watch how many good customers get blocked.'],
  learn: 'The model itself is now online. That helps when patterns change faster than you can retrain. If they don’t, step 6 is simpler and safer.' },
{ slug: 'release-gate', title: 'Protect the model from bad lessons', short: 'Release gate',
  goal: 'A learner that updates itself can also ruin itself. From now on, no model goes live until it does about as well as the current one, or better, on a trusted test.',
  add: ['guard'], drop: [], dropWires: ['learner>registry', 'train>registry'], wires: ['learner>guard', 'train>guard', 'guard>registry'],
  gap: 'You’ve built the whole system: it decides in milliseconds, notices when it’s wrong, learns from each outcome, and turns away clearly worse models.',
  events: ['drift', 'attack'], ghost: 'Good payments blocked with no gate',
  code: [['gate.py', `from sklearn.metrics import confusion_matrix

def quality(model, trusted) -> float:
    """Trusted = recent payments whose labels were checked by people."""
    truth = [is_fraud for _, is_fraud in trusted]
    guess = [
        model.predict_proba_one(x).get(True, 0.0) > 0.5 for x, _ in trusted
    ]
    tn, fp, fn, tp = confusion_matrix(truth, guess, labels=[False, True]).ravel()
    caught = tp / max(tp + fn, 1)
    wrongly_blocked = fp / max(fp + tn, 1)
    return caught - 2 * wrongly_blocked  # blocking good customers costs more

def release(candidate, live, trusted, margin=0.04):
    """Return the model that should serve customers."""
    if quality(candidate, trusted) >= quality(live, trusted) - margin:
        return candidate
    return live  # throw the candidate away and learn on from the live model`]],
  tries: ['Press “Send bad labels”. The gate holds back the damaged updates, and the dashed line shows what would have happened without it. The monitor panics too, because it trusts the same bad labels.', 'Press “Fraudsters change tactics”. Good updates still get through, so the system adapts.'],
  learn: 'Speed and safety need separate parts: the learner proposes and the gate decides. In a live system, first run a candidate beside the current model on real traffic without using its answers. That’s a shadow deployment.' }
];
if (typeof module !== 'undefined') module.exports = { RT_PARTS, RT_WIRES, RT_STEPS };
