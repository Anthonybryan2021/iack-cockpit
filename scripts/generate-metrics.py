import argparse
import json
from pathlib import Path
from datetime import datetime, timezone

def clamp(value, low=0, high=100):
    return max(low, min(high, value))

parser = argparse.ArgumentParser()
parser.add_argument("--input", required=True)
parser.add_argument("--current", required=True)
parser.add_argument("--summary", required=True)
args = parser.parse_args()

input_path = Path(args.input)
current_path = Path(args.current)
summary_path = Path(args.summary)

if not input_path.exists():
    sample = {
        "dataKind": "sample",
        "assessmentId": "iack-local-001",
        "integrity": 78,
        "authenticity": 84,
        "confidentiality": 81,
        "validationStatus": "Passed",
        "confidence": 0.91,
        "openFindings": 5,
        "changeSummary": [
            "Integrity score dropped 3 points after artifact drift detection.",
            "Validation coverage improved after metric test alignment.",
            "Report export template updated for research review."
        ]
    }
    input_path.parent.mkdir(parents=True, exist_ok=True)
    input_path.write_text(json.dumps(sample, indent=2), encoding="utf-8")

data = json.loads(input_path.read_text(encoding="utf-8"))

PILLAR_KEYS = ("integrity", "authenticity", "confidentiality")


def read_pillar(value):
    """A pillar that is missing or not a number is not measured (None), never 0."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return clamp(int(value))


pillars = {key: read_pillar(data.get(key)) for key in PILLAR_KEYS}
measured = [score for score in pillars.values() if score is not None]
overall = round(sum(measured) / len(measured)) if measured else None

current = {
    "meta": {
        "schemaVersion": 1,
        # "sample" must be set explicitly in the input for hand-written example data.
        "dataKind": data.get("dataKind"),
    },
    "assessmentId": data.get("assessmentId", "unknown"),
    "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
    "overallScore": overall,
    "validationStatus": data.get("validationStatus"),
    "confidence": data.get("confidence"),
    "openFindings": data.get("openFindings"),
    "pillars": pillars,
    "changeSummary": data.get("changeSummary", [])
}

summary = {
    "assessmentId": current["assessmentId"],
    "generatedAt": current["timestamp"],
    "status": current["validationStatus"],
    "overallScore": current["overallScore"],
    "confidence": current["confidence"],
    "openFindings": current["openFindings"],
    "source": "generate-metrics.py"
}

current_path.parent.mkdir(parents=True, exist_ok=True)
summary_path.parent.mkdir(parents=True, exist_ok=True)

current_path.write_text(json.dumps(current, indent=2), encoding="utf-8")
summary_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")

print(f"Wrote {current_path}")
print(f"Wrote {summary_path}")

