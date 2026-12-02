from __future__ import annotations

import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
COMPUTER = ROOT / "assets" / "computer_access.js"
SAFETY = ROOT / "assets" / "computer_safety.js"
ACCOUNT = ROOT / "assets" / "product_account.js"
STUDIO = ROOT / "assets" / "studio.js"
HOST = ROOT / "src" / "host_contract.js"
BROWSER = ROOT / "assets" / "browser_access.js"


class RemoteComputerGrantBoundaryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.computer = COMPUTER.read_text(encoding="utf-8")
        cls.safety = SAFETY.read_text(encoding="utf-8")
        cls.account = ACCOUNT.read_text(encoding="utf-8")
        cls.studio = STUDIO.read_text(encoding="utf-8")
        cls.host = HOST.read_text(encoding="utf-8")
        cls.browser = BROWSER.read_text(encoding="utf-8")

    def test_computer_access_uses_online_connected_device_not_owner_dev_grants(self) -> None:
        self.assertIn("conexão ativa da Conta OrdaX", self.computer)
        self.assertIn("Quando o computador está online", self.computer)
        self.assertNotIn("Owner Dev", self.computer)
        self.assertNotIn("REMOTE_COMPUTER_PROFILES", self.computer)
        self.assertNotIn("authorize_remote_computer_grant", self.computer)
        self.assertNotIn("revoke_remote_computer_grant", self.computer)
        self.assertNotIn("full_access", self.computer)

    def test_studio_host_has_no_computer_grant_or_local_policy_admin_api(self) -> None:
        for method in (
            "remoteComputerGrants", "authorizeRemoteComputerGrant",
            "revokeRemoteComputerGrant", "computerAccessSettings",
            "saveComputerAccessSettings",
        ):
            self.assertNotIn(method, self.host)
        self.assertNotIn("remoteComputerGrants", self.safety)
        self.assertNotIn("takeBackComputerControl", self.safety)

    def test_studio_does_not_invent_computer_activity_or_authorization_status(self) -> None:
        self.assertNotIn("computerActivityStatus", self.safety)
        self.assertNotIn("Computer Control em uso", self.safety)
        self.assertNotIn("grant_groups", self.safety)
        self.assertNotIn("Retomar controle", self.safety)
        self.assertNotIn("Owner Dev", self.safety)

    def test_app_intelligence_read_remains_distinct(self) -> None:
        self.assertIn("app-intelligence-read", self.computer)
        self.assertIn("remote_app_intelligence_grants", self.computer)
        self.assertIn("authorize_remote_app_intelligence_grant", self.computer)
        self.assertIn("intelligence.app_catalog", self.computer)
        self.assertIn("intelligence.app_detail", self.computer)

    def test_project_browser_grants_remain_exactly_scoped(self) -> None:
        self.assertIn("selectedBrowserClientId", self.browser)
        self.assertIn("client_id + space_id + project_id", self.browser)
        self.assertIn("String(group.space_id||'')===scope.space_id", self.browser)
        self.assertIn("String(group.project_id||'')===scope.project_id", self.browser)
        self.assertIn("authorize_remote_project_browser_grant", self.browser)

    def test_product_login_stays_oauth_pkce_and_does_not_leak_credentials(self) -> None:
        self.assertIn("ordax:product-account-connected", self.account)
        self.assertIn("OAuth + PKCE", self.account)
        event = next(line for line in self.account.splitlines() if "ordax:product-account-connected" in line)
        self.assertNotIn("password", event.lower())
        self.assertNotIn("token", event.lower())
        self.assertNotIn("localStorage", self.account)
        self.assertNotIn("sessionStorage", self.account)

    def test_no_computer_control_authority_is_implemented_in_the_studio_renderer(self) -> None:
        combined = self.computer + "\n" + self.safety + "\n" + self.studio
        for forbidden in (
            "Authorization: Bearer", "access_token", "CloudflareControlPlane",
            "ProductRemoteClient", "/v3/product/device-computer-grants",
            "/v3/product/device-links",
        ):
            self.assertNotIn(forbidden, combined)


if __name__ == "__main__":
    unittest.main()
