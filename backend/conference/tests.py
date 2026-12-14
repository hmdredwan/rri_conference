from io import BytesIO
import re
from smtplib import SMTPException
from tempfile import TemporaryDirectory
from datetime import timedelta
from unittest.mock import patch

from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from .models import (
    Conference,
    HeroSlide,
    ManuscriptVersion,
    Paper,
    PaperActivity,
    Registration,
    Review,
    Role,
    SubmissionPeriod,
    User,
)


class AdminDashboardApiTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            email="admin@example.test",
            password="NotARealPassword-548!",
            full_name="RRI Administrator",
        )
        self.member = User.objects.create_user(
            email="member@example.test",
            password="NotARealPassword-549!",
            full_name="RRI Member",
            role="participant",
        )
        self.conference = Conference.objects.create(
            title="River systems forum",
            theme="River science",
            venue="Online",
            start_date="2027-05-10",
            deadline="2027-03-10",
        )
        self.registration = Registration.objects.create(
            conference=self.conference,
            user=self.member,
        )
        self.client = APIClient()

    def test_admin_can_read_dashboard_summary(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get("/api/admin/overview")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["users_total"], 2)
        self.assertEqual(response.data["users_active"], 2)
        self.assertEqual(response.data["conferences_total"], 1)
        self.assertEqual(response.data["registrations_total"], 1)

    def test_admin_can_update_own_profile(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            "/api/admin/profile",
            {"full_name": "Updated Administrator"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["full_name"], "Updated Administrator")
        self.admin.refresh_from_db()
        self.assertEqual(self.admin.full_name, "Updated Administrator")

    def test_admin_can_change_password_without_losing_session(self):
        self.client.force_login(
            self.admin,
            backend="django.contrib.auth.backends.ModelBackend",
        )
        new_password = "Qz!8vL#2"

        response = self.client.post(
            "/api/admin/password",
            {
                "current_password": "NotARealPassword-548!",
                "new_password": new_password,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.check_password(new_password))
        self.assertEqual(self.client.get("/api/auth/me").status_code, 200)

    def test_password_change_rejects_wrong_current_and_weak_passwords(self):
        self.client.force_authenticate(self.admin)

        wrong_current = self.client.post(
            "/api/admin/password",
            {
                "current_password": "incorrect",
                "new_password": "Qz!8vL#2",
            },
            format="json",
        )
        weak_new = self.client.post(
            "/api/admin/password",
            {
                "current_password": "NotARealPassword-548!",
                "new_password": "Qz!8vL#",
            },
            format="json",
        )

        self.assertEqual(wrong_current.status_code, 400)
        self.assertEqual(weak_new.status_code, 400)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.check_password("NotARealPassword-548!"))

    def test_admin_can_list_and_remove_registrations(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get("/api/admin/registrations")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data[0]["conference_title"], self.conference.title)
        self.assertEqual(response.data[0]["participant_email"], self.member.email)

        response = self.client.delete(
            f"/api/admin/registrations/{self.registration.id}"
        )

        self.assertEqual(response.status_code, 204)
        self.assertFalse(Registration.objects.filter(id=self.registration.id).exists())

    def test_non_admin_cannot_access_admin_endpoints(self):
        self.client.force_authenticate(self.member)

        overview = self.client.get("/api/admin/overview")
        registrations = self.client.get("/api/admin/registrations")
        profile = self.client.patch(
            "/api/admin/profile",
            {"full_name": "Unauthorized"},
            format="json",
        )
        password = self.client.post(
            "/api/admin/password",
            {
                "current_password": "NotARealPassword-549!",
                "new_password": "ChangedRiverPass-726!",
            },
            format="json",
        )

        self.assertEqual(overview.status_code, 403)
        self.assertEqual(registrations.status_code, 403)
        self.assertEqual(profile.status_code, 403)
        self.assertEqual(password.status_code, 403)

    def test_last_admin_cannot_be_demoted_or_deactivated(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            f"/api/users/{self.admin.id}",
            {"role": "editor"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.admin.refresh_from_db()
        self.assertEqual(self.admin.role, "superadmin")


class LoginApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            email="inactive@example.test",
            password="NotARealPassword-549!",
            full_name="Inactive Member",
            is_active=False,
        )

    def test_inactive_user_with_correct_password_gets_reactivation_message(self):
        response = self.client.post(
            "/api/auth/login",
            {"email": self.user.email, "password": "NotARealPassword-549!"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            response.data[0],
            "This account is currently inactive. Please contact the River Research Institute editorial team or administration to request reactivation.",
        )
        self.assertFalse(response.wsgi_request.user.is_authenticated)

    def test_inactive_user_with_wrong_password_gets_generic_login_error(self):
        response = self.client.post(
            "/api/auth/login",
            {"email": self.user.email, "password": "WrongPassword-549!"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            response.data[0],
            "Wrong details, or account locked for 30 minutes.",
        )


class AccountSettingsApiTests(TestCase):
    def setUp(self):
        self.author = User.objects.create_user(
            email="author@example.test",
            password="NotARealPassword-549!",
            full_name="RRI Author",
            role="author",
        )
        self.client = APIClient()

    def test_author_can_update_own_profile_without_changing_account_role(self):
        self.client.force_authenticate(self.author)

        response = self.client.patch(
            "/api/auth/profile",
            {"full_name": "Updated Author"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["full_name"], "Updated Author")
        self.assertEqual(response.data["email"], "author@example.test")
        self.assertEqual(response.data["role"], "author")
        self.author.refresh_from_db()
        self.assertEqual(self.author.full_name, "Updated Author")

    def test_author_can_change_password_without_losing_session(self):
        self.client.force_login(
            self.author,
            backend="django.contrib.auth.backends.ModelBackend",
        )
        new_password = "Qz!8vL#2"

        response = self.client.post(
            "/api/auth/password",
            {
                "current_password": "NotARealPassword-549!",
                "new_password": new_password,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.author.refresh_from_db()
        self.assertTrue(self.author.check_password(new_password))
        self.assertEqual(self.client.get("/api/auth/me").status_code, 200)

    def test_password_change_rejects_wrong_current_and_weak_passwords(self):
        self.client.force_authenticate(self.author)

        wrong_current = self.client.post(
            "/api/auth/password",
            {
                "current_password": "incorrect",
                "new_password": "Qz!8vL#2",
            },
            format="json",
        )
        weak_new = self.client.post(
            "/api/auth/password",
            {
                "current_password": "NotARealPassword-549!",
                "new_password": "12345678",
            },
            format="json",
        )

        self.assertEqual(wrong_current.status_code, 400)
        self.assertEqual(weak_new.status_code, 400)
        self.author.refresh_from_db()
        self.assertTrue(self.author.check_password("NotARealPassword-549!"))

    def test_account_settings_require_authentication(self):
        profile = self.client.patch(
            "/api/auth/profile",
            {"full_name": "Unauthenticated Update"},
            format="json",
        )
        password = self.client.post(
            "/api/auth/password",
            {
                "current_password": "NotARealPassword-549!",
                "new_password": "Qz!8vL#2",
            },
            format="json",
        )

        self.assertEqual(profile.status_code, 403)
        self.assertEqual(password.status_code, 403)


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    EMAIL_HOST="smtp.example.test",
    EMAIL_HOST_USER="mailer@example.test",
    EMAIL_HOST_PASSWORD="test-only",
    DEFAULT_FROM_EMAIL="mailer@example.test",
    FRONTEND_BASE_URL="https://rri.example.test",
)
class UserProvisioningApiTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            email="admin@example.test",
            password="NotARealPassword-548!",
            full_name="RRI Administrator",
        )
        self.client = APIClient()

    def test_superadmin_can_delete_user_and_cascades_related_records(self):
        user = User.objects.create_user(
            email="delete-me@example.test",
            password="NotARealPassword-549!",
            full_name="Delete Me",
            role="author",
        )
        with TemporaryDirectory() as media_root, override_settings(MEDIA_ROOT=media_root):
            conference = Conference.objects.create(
                title="River systems forum",
                theme="River science",
                venue="Online",
                start_date="2027-05-10",
                deadline="2027-03-10",
            )
            paper = Paper.objects.create(
                conference=conference,
                author=user,
                title="A river study",
                abstract="Study abstract.",
                file=SimpleUploadedFile("delete-me.pdf", b"%PDF-test", content_type="application/pdf"),
            )
            paper_file_name = paper.file.name
            storage = paper.file.storage
            registration = Registration.objects.create(conference=conference, user=user)
            self.client.force_authenticate(self.admin)

            response = self.client.delete(f"/api/users/{user.id}")

            self.assertEqual(response.status_code, 204)
            self.assertFalse(User.objects.filter(pk=user.pk).exists())
            self.assertFalse(Paper.objects.filter(pk=paper.pk).exists())
            self.assertFalse(Registration.objects.filter(pk=registration.pk).exists())
            self.assertFalse(storage.exists(paper_file_name))

    def test_user_deletion_is_superadmin_only(self):
        user = User.objects.create_user(
            email="delete-me@example.test",
            password="NotARealPassword-549!",
            full_name="Delete Me",
            role="author",
        )
        member = User.objects.create_user(
            email="member@example.test",
            password="NotARealPassword-550!",
            full_name="RRI Member",
            role="participant",
        )
        self.client.force_authenticate(member)

        response = self.client.delete(f"/api/users/{user.id}")

        self.assertEqual(response.status_code, 403)
        self.assertTrue(User.objects.filter(pk=user.pk).exists())

    def test_superadmin_cannot_delete_own_account(self):
        self.client.force_authenticate(self.admin)

        response = self.client.delete(f"/api/users/{self.admin.id}")

        self.assertEqual(response.status_code, 400)
        self.assertTrue(User.objects.filter(pk=self.admin.pk).exists())

    def test_custom_roles_inherit_access_profiles_and_cannot_be_deleted_while_assigned(self):
        self.client.force_authenticate(self.admin)

        created = self.client.post(
            "/api/roles",
            {"name": "River Section Editor", "access_profile": "editor"},
            format="json",
        )

        self.assertEqual(created.status_code, 201, created.data)
        role = Role.objects.get(slug=created.data["slug"])
        member = User.objects.create_user(
            email="section-editor@example.test",
            password="NotARealPassword-549!",
            full_name="Section Editor",
            role=role.slug,
        )
        member_client = APIClient()
        member_client.force_authenticate(member)
        profile = member_client.get("/api/auth/me")
        role_list = self.client.get("/api/roles")
        role_row = next(item for item in role_list.data if item["id"] == role.id)
        blocked_delete = self.client.delete(f"/api/roles/{role.id}")

        self.assertEqual(profile.data["role_name"], "River Section Editor")
        self.assertEqual(profile.data["access_profile"], "editor")
        self.assertEqual(role_row["user_count"], 1)
        self.assertEqual(blocked_delete.status_code, 400)

        self.client.patch(f"/api/users/{member.id}", {"role": "reviewer"}, format="json")
        deleted = self.client.delete(f"/api/roles/{role.id}")
        self.assertEqual(deleted.status_code, 204)

    def test_custom_role_uses_its_access_profile_for_manuscript_permissions(self):
        role = Role.objects.create(
            name="River Review Associate",
            slug="river-review-associate",
            access_profile="reviewer",
        )
        reviewer = User.objects.create_user(
            email="custom-reviewer@example.test",
            password="NotARealPassword-549!",
            full_name="Custom Reviewer",
            role=role.slug,
        )
        author = User.objects.create_user(
            email="paper-author@example.test",
            password="NotARealPassword-550!",
            full_name="Paper Author",
            role="author",
        )
        conference = Conference.objects.create(
            title="River systems forum",
            theme="River science",
            venue="Online",
            start_date="2027-05-10",
            deadline="2027-03-10",
        )
        assigned_paper = Paper.objects.create(
            conference=conference,
            author=author,
            title="Assigned manuscript",
            abstract="Assigned paper abstract.",
            file="papers/assigned.pdf",
            status="under_review",
        )
        unassigned_paper = Paper.objects.create(
            conference=conference,
            author=author,
            title="Unassigned manuscript",
            abstract="Unassigned paper abstract.",
            file="papers/unassigned.pdf",
            status="under_review",
        )
        Review.objects.create(paper=assigned_paper, reviewer=reviewer)
        self.client.force_authenticate(reviewer)

        response = self.client.get("/api/papers")

        self.assertEqual(response.status_code, 200)
        self.assertEqual([paper["id"] for paper in response.data], [assigned_paper.id])
        self.assertNotIn(unassigned_paper.id, [paper["id"] for paper in response.data])

    def test_admin_can_update_user_name_but_not_email(self):
        user = User.objects.create_user(
            email="profile-edit@example.test",
            password="NotARealPassword-549!",
            full_name="Original Name",
            role="author",
        )
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            f"/api/users/{user.id}",
            {"full_name": "Updated Name", "email": "changed@example.test"},
            format="json",
        )

        self.assertEqual(response.status_code, 200, response.data)
        user.refresh_from_db()
        self.assertEqual(user.full_name, "Updated Name")
        self.assertEqual(user.email, "profile-edit@example.test")

    def test_admin_can_send_a_secure_password_reset_email(self):
        user = User.objects.create_user(
            email="reset-user@example.test",
            password="NotARealPassword-549!",
            full_name="Reset User",
            role="author",
        )
        self.client.force_authenticate(self.admin)

        response = self.client.post(f"/api/users/{user.id}/password-reset")
        match = re.search(
            r"auth#mode=reset-password&uid=([^&\s]+)&token=([^\s]+)",
            mail.outbox[0].body,
        )

        self.assertEqual(response.status_code, 200, response.data)
        self.assertIn("Reset your River Research Institute password", mail.outbox[0].subject)
        self.assertIsNotNone(match)
        uid, token = match.groups()

        reset = self.client.post(
            "/api/auth/set-password",
            {"uid": uid, "token": token, "new_password": "NewSecureRiverPass-726!"},
            format="json",
        )
        user.refresh_from_db()
        self.assertEqual(reset.status_code, 200, reset.data)
        self.assertTrue(user.check_password("NewSecureRiverPass-726!"))

    def test_superadmin_can_create_users_for_every_role(self):
        self.client.force_authenticate(self.admin)
        roles = [
            "author",
            "participant",
            "reviewer",
            "editor",
            "executive_editor",
            "editor_in_chief",
            "superadmin",
        ]

        for index, role in enumerate(roles):
            response = self.client.post(
                "/api/users",
                {
                    "email": f"new-user-{index}@example.test",
                    "full_name": "Research Colleague",
                    "role": role,
                },
                format="json",
            )

            self.assertEqual(response.status_code, 201, response.data)
            self.assertEqual(response.data["role"], role)
            self.assertNotIn("password", response.data)
            created_user = User.objects.get(email=f"new-user-{index}@example.test")
            self.assertFalse(created_user.has_usable_password())
            self.assertIn(created_user.email, mail.outbox[index].body)
            self.assertIn("set your password", mail.outbox[index].body.lower())
            self.assertIn("expires in 3 days", mail.outbox[index].body)
        self.assertEqual(len(mail.outbox), len(roles))
        self.assertIn("https://rri.example.test/auth#mode=set-password", mail.outbox[0].body)

    def test_user_creation_rejects_duplicate_email_and_invalid_role(self):
        User.objects.create_user(
            email="existing@example.test",
            password="NotARealPassword-549!",
            full_name="Existing User",
            role="author",
        )
        self.client.force_authenticate(self.admin)

        duplicate = self.client.post(
            "/api/users",
            {
                "email": "EXISTING@example.test",
                "full_name": "Duplicate User",
                "role": "reviewer",
            },
            format="json",
        )
        invalid_role = self.client.post(
            "/api/users",
            {
                "email": "new-reviewer@example.test",
                "full_name": "New Reviewer",
                "role": "not-a-role",
            },
            format="json",
        )

        self.assertEqual(duplicate.status_code, 400)
        self.assertEqual(invalid_role.status_code, 400)
        self.assertEqual(mail.outbox, [])

    def test_setup_email_link_sets_password_once_and_rejects_weak_password(self):
        self.client.force_authenticate(self.admin)
        response = self.client.post(
            "/api/users",
            {
                "email": "new-author@example.test",
                "full_name": "New Author",
                "role": "author",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        user = User.objects.get(email="new-author@example.test")
        match = re.search(
            r"https://rri\.example\.test/auth#mode=set-password&uid=([^&\s]+)&token=([^\s]+)",
            mail.outbox[0].body,
        )
        self.assertIsNotNone(match)
        uid, token = match.groups()

        weak_password = self.client.post(
            "/api/auth/set-password",
            {"uid": uid, "token": token, "new_password": "12345678"},
            format="json",
        )
        set_password = self.client.post(
            "/api/auth/set-password",
            {"uid": uid, "token": token, "new_password": "NewSecureRiverPass-726!"},
            format="json",
        )
        reused_link = self.client.post(
            "/api/auth/set-password",
            {"uid": uid, "token": token, "new_password": "AnotherSecureRiverPass-872!"},
            format="json",
        )

        self.assertEqual(weak_password.status_code, 400)
        self.assertEqual(set_password.status_code, 200)
        self.assertEqual(reused_link.status_code, 400)
        user.refresh_from_db()
        self.assertTrue(user.check_password("NewSecureRiverPass-726!"))

    @patch("conference.views.send_mail", side_effect=SMTPException("SMTP unavailable"))
    def test_failed_setup_email_rolls_back_user_creation(self, _send_mail):
        self.client.force_authenticate(self.admin)

        response = self.client.post(
            "/api/users",
            {
                "email": "mail-failure@example.test",
                "full_name": "Mail Failure",
                "role": "reviewer",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 503)
        self.assertFalse(User.objects.filter(email="mail-failure@example.test").exists())

    @override_settings(
        EMAIL_HOST_USER="",
        EMAIL_HOST_PASSWORD="",
        DEFAULT_FROM_EMAIL="",
    )
    def test_missing_email_configuration_explains_local_setup(self):
        self.client.force_authenticate(self.admin)

        response = self.client.post(
            "/api/users",
            {
                "email": "missing-config@example.test",
                "full_name": "Missing Configuration",
                "role": "reviewer",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 503)
        self.assertIn("EMAIL_HOST_USER, EMAIL_HOST_PASSWORD", response.data["detail"])
        self.assertIn("the example file is not loaded", response.data["detail"])
        self.assertFalse(User.objects.filter(email="missing-config@example.test").exists())

    def test_editorial_roles_can_make_editorial_decisions(self):
        author = User.objects.create_user(
            email="author@example.test",
            password="NotARealPassword-549!",
            full_name="RRI Author",
            role="author",
        )
        conference = Conference.objects.create(
            title="River systems forum",
            theme="River science",
            venue="Online",
            start_date="2027-05-10",
            deadline="2027-03-10",
        )

        for index, role in enumerate(("editor", "executive_editor", "editor_in_chief")):
            editor = User.objects.create_user(
                email=f"{role}@example.test",
                password="NotARealPassword-550!",
                full_name="Editorial Colleague",
                role=role,
            )
            paper = Paper.objects.create(
                conference=conference,
                author=author,
                title=f"Editorial test {index}",
                abstract="Editorial permissions test.",
                file="papers/test.pdf",
            )
            self.client.force_authenticate(editor)

            response = self.client.post(
                f"/api/papers/{paper.id}/decide",
                {"status": "accepted"},
                format="json",
            )

            self.assertEqual(response.status_code, 200, response.data)
            paper.refresh_from_db()
            self.assertEqual(paper.status, "accepted")

    def test_editorial_roles_cannot_manage_user_accounts(self):
        editor = User.objects.create_user(
            email="editor@example.test",
            password="NotARealPassword-550!",
            full_name="Editorial Colleague",
            role="executive_editor",
        )
        self.client.force_authenticate(editor)

        listing = self.client.get("/api/users")
        creation = self.client.post(
            "/api/users",
            {
                "email": "new-user@example.test",
                "full_name": "New User",
                "role": "author",
            },
            format="json",
        )

        self.assertEqual(listing.status_code, 403)
        self.assertEqual(creation.status_code, 403)


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    EMAIL_HOST="smtp.example.test",
    EMAIL_HOST_USER="mailer@example.test",
    EMAIL_HOST_PASSWORD="test-only",
    DEFAULT_FROM_EMAIL="mailer@example.test",
    FRONTEND_BASE_URL="https://rri.example.test",
)
class SubmissionWorkflowApiTests(TestCase):
    def setUp(self):
        self.media_dir = TemporaryDirectory()
        self.addCleanup(self.media_dir.cleanup)
        self.media_settings = override_settings(MEDIA_ROOT=self.media_dir.name)
        self.media_settings.enable()
        self.addCleanup(self.media_settings.disable)
        self.author = User.objects.create_user(
            email="workflow-author@example.test",
            password="NotARealPassword-549!",
            full_name="Workflow Author",
            role="author",
        )
        self.editor = User.objects.create_user(
            email="workflow-editor@example.test",
            password="NotARealPassword-550!",
            full_name="Workflow Editor",
            role="editor",
        )
        self.reviewer = User.objects.create_user(
            email="workflow-reviewer@example.test",
            password="NotARealPassword-551!",
            full_name="Workflow Reviewer",
            role="reviewer",
        )
        self.other_reviewer = User.objects.create_user(
            email="other-reviewer@example.test",
            password="NotARealPassword-552!",
            full_name="Other Reviewer",
            role="reviewer",
        )
        now = timezone.now()
        self.period = SubmissionPeriod.objects.create(
            title="Open research call",
            opens_at=now - timedelta(days=1),
            closes_at=now + timedelta(days=14),
        )
        self.client = APIClient()

    def upload(self, name, content):
        return SimpleUploadedFile(name, content, content_type="application/pdf")

    def submit_manuscript(self):
        self.client.force_authenticate(self.author)
        return self.client.post(
            "/api/papers",
            {
                "submission_period": self.period.id,
                "title": "River restoration outcomes",
                "abstract": "A study of restoration outcomes.",
                "file": self.upload("version-one.pdf", b"%PDF-1.4\nversion one"),
            },
            format="multipart",
        )

    def test_editors_manage_periods_and_authors_only_see_open_periods(self):
        closed = SubmissionPeriod.objects.create(
            title="Closed call",
            opens_at=timezone.now() - timedelta(days=5),
            closes_at=timezone.now() - timedelta(days=2),
        )
        self.client.force_authenticate(self.author)

        visible = self.client.get("/api/submission-periods")
        denied = self.client.post(
            "/api/submission-periods",
            {
                "title": "Unauthorized call",
                "opens_at": timezone.now().isoformat(),
                "closes_at": (timezone.now() + timedelta(days=2)).isoformat(),
            },
            format="json",
        )

        self.assertEqual(visible.status_code, 200)
        self.assertEqual([item["id"] for item in visible.data], [self.period.id])
        self.assertNotIn(closed.id, [item["id"] for item in visible.data])
        self.assertEqual(denied.status_code, 403)
        outside_window = self.client.post(
            "/api/papers",
            {
                "submission_period": closed.id,
                "title": "Out-of-window manuscript",
                "abstract": "This submission should be rejected.",
                "file": self.upload("closed-call.pdf", b"%PDF-1.4\nclosed"),
            },
            format="multipart",
        )
        self.assertEqual(outside_window.status_code, 400)

        self.client.force_authenticate(self.editor)
        created = self.client.post(
            "/api/submission-periods",
            {
                "title": "Next research call",
                "description": "Submissions for the next issue.",
                "opens_at": (timezone.now() + timedelta(days=1)).isoformat(),
                "closes_at": (timezone.now() + timedelta(days=14)).isoformat(),
                "is_active": True,
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(created.data["title"], "Next research call")

    def test_revisions_are_immutable_and_reviewer_access_is_version_scoped(self):
        submitted = self.submit_manuscript()
        self.assertEqual(submitted.status_code, 201, submitted.data)
        paper_id = submitted.data["id"]
        first_file_name = ManuscriptVersion.objects.get(paper_id=paper_id).file.name

        self.client.force_authenticate(self.editor)
        revision_request = self.client.post(
            f"/api/papers/{paper_id}/decide",
            {"status": "revision", "decision_comments": "Please clarify the methods."},
            format="json",
        )
        self.assertEqual(revision_request.status_code, 200)
        self.assertTrue(revision_request.data["email_sent"])
        self.assertIn("Please clarify the methods.", mail.outbox[-1].body)

        self.client.force_authenticate(self.author)
        revised = self.client.post(
            f"/api/papers/{paper_id}/revise",
            {"file": self.upload("version-two.pdf", b"%PDF-1.4\nversion two")},
            format="multipart",
        )
        self.assertEqual(revised.status_code, 200, revised.data)
        self.assertEqual(revised.data["version_number"], 2)

        versions = list(ManuscriptVersion.objects.filter(paper_id=paper_id).order_by("version_number"))
        self.assertEqual(len(versions), 2)
        self.assertEqual(versions[0].file.name, first_file_name)
        self.assertNotEqual(versions[0].file.name, versions[1].file.name)
        self.assertEqual(Paper.objects.get(id=paper_id).status, "submitted")
        author_paper = self.client.get("/api/papers").data[0]
        self.assertEqual([version["number"] for version in author_paper["versions"]], [1, 2])
        self.assertTrue(author_paper["activity"])
        first_download = self.client.get(f"/api/papers/{paper_id}/download?version=1")
        latest_download = self.client.get(f"/api/papers/{paper_id}/download?version=2")
        self.assertEqual(first_download.status_code, 200)
        self.assertEqual(latest_download.status_code, 200)
        first_download.close()
        latest_download.close()
        latest_preview = self.client.get(f"/api/papers/{paper_id}/download?inline=1")
        version_one_preview = self.client.get(
            f"/api/papers/{paper_id}/download?inline=1&version=1"
        )
        self.assertEqual(latest_preview["Content-Type"], "application/pdf")
        self.assertTrue(latest_preview["Content-Disposition"].startswith("inline"))
        self.assertIn(f"paper-{paper_id}-v2.pdf", latest_preview["Content-Disposition"])
        self.assertIn(f"paper-{paper_id}-v1.pdf", version_one_preview["Content-Disposition"])
        self.assertEqual(latest_preview["X-Frame-Options"], "SAMEORIGIN")
        self.assertEqual(latest_preview["Cache-Control"], "private, no-store")
        latest_preview.close()
        version_one_preview.close()

        due_at = (timezone.now() + timedelta(days=7)).isoformat()
        self.client.force_authenticate(self.editor)
        first_assignment = self.client.post(
            f"/api/papers/{paper_id}/assign",
            {"email": self.reviewer.email, "version_number": 1, "due_at": due_at},
            format="json",
        )
        second_assignment = self.client.post(
            f"/api/papers/{paper_id}/assign",
            {"email": self.other_reviewer.email, "version_number": 2, "due_at": due_at},
            format="json",
        )
        self.assertEqual(first_assignment.status_code, 200, first_assignment.data)
        self.assertEqual(second_assignment.status_code, 200, second_assignment.data)
        self.assertTrue(first_assignment.data["email_sent"])
        author_status_email = next(
            email for email in reversed(mail.outbox) if email.to == [self.author.email]
        )
        self.assertIn("moved to: under review", author_status_email.body)
        self.assertEqual(Review.objects.filter(paper_id=paper_id).count(), 2)

        self.client.force_authenticate(self.reviewer)
        assignments = self.client.get("/api/papers")
        self.assertEqual(assignments.status_code, 200)
        self.assertEqual([version["number"] for version in assignments.data[0]["versions"]], [1])
        restricted_download = self.client.get(f"/api/papers/{paper_id}/download?version=2")
        permitted_download = self.client.get(f"/api/papers/{paper_id}/download?version=1")
        self.assertEqual(restricted_download.status_code, 403)
        self.assertEqual(permitted_download.status_code, 200)
        permitted_download.close()
        report = self.client.post(
            f"/api/papers/{paper_id}/review",
            {
                "version_number": 1,
                "score": 8,
                "recommendation": "minor_revision",
                "comments": "The analysis is sound; clarify the sampling method.",
            },
            format="json",
        )
        self.assertEqual(report.status_code, 200, report.data)
        self.assertTrue(report.data["email_sent"])

        self.client.force_authenticate(self.editor)
        paper = self.client.get("/api/papers").data[0]
        self.assertTrue(paper["reviews"][0]["submitted_at"])
        self.assertEqual(paper["reviews"][0]["version_number"], 1)
        self.assertTrue(PaperActivity.objects.filter(paper_id=paper_id, event_type="review_submitted").exists())


class HeroSlideApiTests(TestCase):
    def setUp(self):
        self.media_dir = TemporaryDirectory()
        self.addCleanup(self.media_dir.cleanup)
        self.media_settings = override_settings(MEDIA_ROOT=self.media_dir.name)
        self.media_settings.enable()
        self.addCleanup(self.media_settings.disable)
        self.admin = User.objects.create_superuser(
            email="hero-admin@example.test",
            password="NotARealPassword-548!",
            full_name="Hero Administrator",
        )
        self.member = User.objects.create_user(
            email="hero-member@example.test",
            password="NotARealPassword-549!",
            full_name="RRI Member",
            role="author",
        )
        self.client = APIClient()

    def image_upload(self, name="river.png"):
        image_bytes = BytesIO()
        Image.new("RGB", (4, 4), color=(25, 100, 120)).save(image_bytes, format="PNG")
        return SimpleUploadedFile(name, image_bytes.getvalue(), content_type="image/png")

    def test_public_homepage_shows_ordered_active_slides_only(self):
        second = HeroSlide.objects.create(
            image=self.image_upload("second.png"),
            alt_text="River delta at sunset",
            order=20,
        )
        first = HeroSlide.objects.create(
            image=self.image_upload("first.png"),
            alt_text="Mountain river",
            order=10,
        )
        hidden = HeroSlide.objects.create(
            image=self.image_upload("hidden.png"),
            alt_text="Unpublished river",
            order=0,
            is_active=False,
        )

        response = self.client.get("/api/hero-slides")

        self.assertEqual(response.status_code, 200)
        self.assertEqual([slide["id"] for slide in response.data], [first.id, second.id])
        image_response = self.client.get(response.data[0]["image_url"])
        self.assertEqual(image_response.status_code, 200)
        self.assertEqual(image_response["Content-Type"], "image/png")
        image_response.close()
        self.assertEqual(self.client.get(f"/api/hero-slides/{hidden.id}/image").status_code, 404)

    def test_superadmin_can_upload_edit_and_delete_slides(self):
        self.client.force_authenticate(self.admin)
        uploaded = self.client.post(
            "/api/admin/hero-slides",
            {
                "image": self.image_upload(),
                "alt_text": "River floodplain",
                "order": 4,
                "is_active": "true",
            },
            format="multipart",
        )

        self.assertEqual(uploaded.status_code, 201, uploaded.data)
        slide = HeroSlide.objects.get(pk=uploaded.data["id"])
        image_name = slide.image.name
        self.assertTrue(slide.image.storage.exists(image_name))
        self.assertTrue(uploaded.data["image_url"].startswith("/api/hero-slides/"))

        updated = self.client.patch(
            f"/api/admin/hero-slides/{slide.id}",
            {
                "image": self.image_upload("replacement.png"),
                "alt_text": "Updated floodplain",
                "is_active": "false",
            },
            format="multipart",
        )
        self.assertEqual(updated.status_code, 200, updated.data)
        self.assertFalse(updated.data["is_active"])
        slide.refresh_from_db()
        self.assertNotEqual(slide.image.name, image_name)
        self.assertFalse(slide.image.storage.exists(image_name))
        image_name = slide.image.name
        inactive_image_response = self.client.get(f"/api/hero-slides/{slide.id}/image")
        self.assertEqual(inactive_image_response.status_code, 200)
        inactive_image_response.close()

        deleted = self.client.delete(f"/api/admin/hero-slides/{slide.id}")
        self.assertEqual(deleted.status_code, 204)
        self.assertFalse(slide.image.storage.exists(image_name))

    def test_non_admin_cannot_manage_slides_and_invalid_files_are_rejected(self):
        self.client.force_authenticate(self.member)
        listing = self.client.get("/api/admin/hero-slides")
        creation = self.client.post(
            "/api/admin/hero-slides",
            {
                "image": self.image_upload("river.txt"),
                "alt_text": "River image",
                "order": 0,
            },
            format="multipart",
        )

        self.assertEqual(listing.status_code, 403)
        self.assertEqual(creation.status_code, 403)
        self.client.force_authenticate(self.admin)
        invalid_image = self.client.post(
            "/api/admin/hero-slides",
            {
                "image": SimpleUploadedFile("not-an-image.png", b"not an image", content_type="image/png"),
                "alt_text": "Invalid image",
                "order": 0,
            },
            format="multipart",
        )
        invalid_extension = self.client.post(
            "/api/admin/hero-slides",
            {
                "image": self.image_upload("river.gif"),
                "alt_text": "Invalid extension",
                "order": 0,
            },
            format="multipart",
        )
        mismatched_extension = self.client.post(
            "/api/admin/hero-slides",
            {
                "image": self.image_upload("river.jpg"),
                "alt_text": "Mismatched extension",
                "order": 0,
            },
            format="multipart",
        )

        self.assertEqual(invalid_image.status_code, 400)
        self.assertEqual(invalid_extension.status_code, 400)
        self.assertEqual(mismatched_extension.status_code, 400)
