import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.neighbors import LocalOutlierFactor
from sklearn.preprocessing import StandardScaler


def detect_behavioral_anomalies(observations: list[dict]) -> list[dict]:
    """Run Isolation Forest and Local Outlier Factor on standardized access telemetry.

    Outputs investigation signals for Security Officer human review only.
    Never triggers automated employment decisions.
    """
    if len(observations) < 3:
        return []

    df = pd.DataFrame(observations)
    features = [
        "requests_per_hour",
        "records_accessed_per_req",
        "sensitive_pii_ratio",
        "off_hours_ratio",
        "denial_rate",
        "cross_project_probe_count",
    ]
    X = StandardScaler().fit_transform(df[features].to_numpy(dtype=float))

    iso = IsolationForest(contamination=0.2, random_state=42)
    iso.fit(X)
    # Invert decision_function so higher means more anomalous
    iso_raw = -iso.decision_function(X)
    iso_norm = np.clip((iso_raw - iso_raw.min()) / (iso_raw.max() - iso_raw.min() + 1e-9), 0.0, 1.0)

    n_neighbors = min(4, len(observations) - 1)
    lof = LocalOutlierFactor(n_neighbors=n_neighbors)
    lof.fit_predict(X)
    lof_scores = -lof.negative_outlier_factor_

    results = []
    for idx, row in df.iterrows():
        combined = float(round(min(0.99, 0.55 * float(iso_norm[idx]) + 0.45 * min(1.0, (float(lof_scores[idx]) - 1.0) / 2.0)), 3))
        if combined >= 0.58 or row["cross_project_probe_count"] >= 3:
            results.append(
                {
                    "org_id": row["org_id"],
                    "anomaly_score": combined,
                    "isolation_forest_score": float(round(iso_norm[idx], 3)),
                    "lof_score": float(round(lof_scores[idx], 3)),
                    "review_status": "OPEN",
                    "requires_human_review": True,
                }
            )
    return results
