"""Zero-dependency Python 3.11 tests for FastAPI AuthManager, password rules, and 11-role RBAC/ABAC."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.auth_service import FastApiAuthError, FastApiAuthManager, validate_password_strength
from app.rbac import AbacContext, USER_ROLES, evaluate_abac, has_permission


class TestPythonAuthAndRbac(unittest.TestCase):
    def test_password_validation_and_scrypt_lifecycle(self) -> None:
        self.assertTrue(len(validate_password_strength("weak")) > 0)
        self.assertEqual(validate_password_strength("Str0ng!Infra#2026", "lead@org.in"), [])

        mgr = FastApiAuthManager(access_ttl=60, refresh_ttl=3600)
        with self.assertRaises(FastApiAuthError) as esc:
            mgr.register("esc@syn.local", "Esc User", "Str0ng!Infra#2026", "platform_super_admin", "org-sub-01", ["PROJ-MUM-01"])
        self.assertEqual(esc.exception.status_code, 403)

        admin_res = mgr.bootstrap_admin("root@syn.local", "Root Admin", "GovLead!2026#Secure")
        self.assertEqual(admin_res["user"].role, "platform_super_admin")

        sub_res = mgr.register("sub@syn.local", "Sub Admin", "SubAdm!2026#Secure", "subcontractor_admin", "org-sub-01", ["PROJ-MUM-01"])
        refreshed = mgr.refresh(sub_res["refresh_token"])
        self.assertNotEqual(refreshed["refresh_token"], sub_res["refresh_token"])

        # Replay of old refresh token revokes session
        with self.assertRaises(FastApiAuthError) as replay:
            mgr.refresh(sub_res["refresh_token"])
        self.assertEqual(replay.exception.code, "REFRESH_REUSE_DETECTED")

        with self.assertRaises(FastApiAuthError):
            mgr.authenticate_access(refreshed["access_token"])

        # Suspended account cannot login
        mgr.set_account_status(admin_res["user"], sub_res["user"].id, "suspended")
        with self.assertRaises(FastApiAuthError) as susp:
            mgr.login("sub@syn.local", "SubAdm!2026#Secure")
        self.assertEqual(susp.exception.status_code, 403)

    def test_11_roles_and_abac_boundaries(self) -> None:
        self.assertEqual(len(USER_ROLES), 11)
        self.assertTrue(has_permission("auditor", "evidence:read"))
        self.assertFalse(has_permission("auditor", "organizations:verify"))

        # Project manager bulk export blocked
        ok, _ = evaluate_abac(
            AbacContext("u1", "project_manager", "org-pc-01", ("PROJ-MUM-01",), "active", target_org_id="org-pc-01", target_project_id="PROJ-MUM-01", operation="export")
        )
        self.assertFalse(ok)

        # Cross-tenant blocked
        ok2, _ = evaluate_abac(
            AbacContext("u2", "subcontractor_admin", "org-sub-04", ("PROJ-HYD-03",), "active", target_org_id="org-pc-01", target_project_id="PROJ-MUM-01", operation="write")
        )
        self.assertFalse(ok2)

        # Worker self-isolation
        ok3, _ = evaluate_abac(
            AbacContext("u3", "worker", "org-sub-01", ("PROJ-MUM-01",), "active", actor_worker_id="WRK-1", target_worker_id="WRK-2", operation="read")
        )
        self.assertFalse(ok3)


if __name__ == "__main__":
    unittest.main(verbosity=2)
