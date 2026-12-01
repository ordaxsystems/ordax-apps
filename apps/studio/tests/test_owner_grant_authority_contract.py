from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
COMPUTER = (ROOT / "assets" / "computer_access.js").read_text(encoding="utf-8")
SAFETY = (ROOT / "assets" / "computer_safety.js").read_text(encoding="utf-8")
HOST = (ROOT / "src" / "host_contract.js").read_text(encoding="utf-8")
BROWSER = (ROOT / "assets" / "browser_access.js").read_text(encoding="utf-8")


class OwnerGrantAuthorityContractTests(unittest.TestCase):
    def test_computer_owner_is_not_exposed_as_a_permission_profile(self) -> None:
        for forbidden in (
            "Owner Dev", "full-computer-control", "computer-observe",
            "interactive-computer-control", "computer-filesystem",
            "computer-clipboard", "computer-process-control",
            "REMOTE_COMPUTER_PROFILES", "authorize_remote_computer_grant",
            "revoke_remote_computer_grant",
        ):
            self.assertNotIn(forbidden, COMPUTER)
            self.assertNotIn(forbidden, SAFETY)

    def test_computer_authority_does_not_depend_on_local_full_access_toggles(self) -> None:
        for forbidden in (
            "computerAccessSettings", "saveComputerAccessSettings",
            "state.computerAccess", "state.remoteComputerGrants",
            "full_access", "full_filesystem", "allowed_roots", "allowed_applications",
        ):
            self.assertNotIn(forbidden, HOST)
            self.assertNotIn(forbidden, COMPUTER)
            self.assertNotIn(forbidden, SAFETY)

    def test_app_intelligence_remains_a_distinct_read_only_grant(self) -> None:
        self.assertIn("app-intelligence-read", COMPUTER)
        self.assertIn("intelligence.app_catalog", COMPUTER)
        self.assertIn("intelligence.app_detail", COMPUTER)
        self.assertIn("authorize_remote_app_intelligence_grant", COMPUTER)

    def test_project_browser_authority_keeps_exact_client_and_project_scope(self) -> None:
        self.assertIn("selectedBrowserClientId", BROWSER)
        self.assertIn("client_id + space_id + project_id", BROWSER)
        self.assertIn("String(group.client_id||'')===clientId", BROWSER)
        self.assertIn("String(group.space_id||'')===scope.space_id", BROWSER)
        self.assertIn("String(group.project_id||'')===scope.project_id", BROWSER)
        self.assertIn("group.revoked_at", BROWSER)
        self.assertIn("grant.grant_group_id!==grantId", BROWSER)


if __name__ == "__main__":
    unittest.main()
