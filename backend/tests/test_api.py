from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health():
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_excessive_claim_minimization():
    res = client.post(
        "/api/data-requests/evaluate",
        json={
            "requester_org_id": "org-sub-01",
            "project_id": "proj-mum-01",
            "worker_id": "WRK-DEMO-0001",
            "requested_claims": ["qualificationValid", "aadhaarNumber", "bankAccountNumber"],
            "data_category": "safety_qualification",
            "purpose": "Gate safety verification",
            "lawful_basis": "employment_safety_statutory",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["decision"] == "APPROVED"
    assert "qualificationValid" in body["approved_claims"]
    assert "aadhaarNumber" in body["blocked_claims"]
