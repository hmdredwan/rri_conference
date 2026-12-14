import logging
import mimetypes
from pathlib import Path
import uuid
from datetime import timedelta
from smtplib import SMTPException

import pyotp
from django.conf import settings
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoError
from django.core.mail import send_mail
from django.db import transaction
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils.encoding import force_bytes, force_str
from django.utils.html import format_html
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.utils.text import slugify
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import serializers as s, viewsets, mixins
from rest_framework.decorators import action
from rest_framework.exceptions import APIException, NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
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
    pdf_only,
)

logger = logging.getLogger(__name__)

STAFF = ("editor","executive_editor","editor_in_chief","superadmin")


def access_profile(role_slug):
    return Role.objects.filter(slug=role_slug).values_list("access_profile", flat=True).first() or role_slug


def role_display_name(role_slug):
    return Role.objects.filter(slug=role_slug).values_list("name", flat=True).first() or role_slug


def active_superadmin_count():
    superadmin_roles = Role.objects.filter(access_profile="superadmin").values_list("slug", flat=True)
    return User.objects.filter(is_active=True, role__in=superadmin_roles).count()


def need(request, *roles):
    if access_profile(request.user.role) not in roles: raise PermissionDenied("Your role cannot do this.")

class AccountSetupEmailError(APIException):
    status_code = 503
    default_detail = "The account was not created because its setup email could not be delivered. Check the email configuration and try again."
    default_code = "account_setup_email_failed"


class PasswordResetEmailError(APIException):
    status_code = 503
    default_detail = "The password reset email could not be sent. Check the email configuration and try again."
    default_code = "password_reset_email_failed"


def missing_email_settings():
    required_settings = (
        ("EMAIL_HOST", settings.EMAIL_HOST),
        ("EMAIL_HOST_USER", settings.EMAIL_HOST_USER),
        ("EMAIL_HOST_PASSWORD", settings.EMAIL_HOST_PASSWORD),
        ("DEFAULT_FROM_EMAIL", settings.DEFAULT_FROM_EMAIL),
        ("FRONTEND_ORIGIN", settings.FRONTEND_BASE_URL),
    )
    return [name for name, value in required_settings if not value]


def email_configuration_error_detail(missing_settings):
    return (
        f"Email delivery is not configured. Missing settings: {', '.join(missing_settings)}. "
        "Copy backend/.env.example to backend/.env (the example file is not loaded), "
        "fill in those values, and restart the backend."
    )


def send_workflow_email(recipients, subject, message):
    recipient_list = sorted({email for email in recipients if email})
    if not recipient_list:
        logger.warning("Workflow email was not sent because it has no recipients.")
        return {
            "email_sent": False,
            "email_error": "The workflow update was saved, but there are no email recipients.",
        }

    missing_settings = missing_email_settings()
    if missing_settings:
        logger.warning("Workflow email was not sent because email settings are incomplete.")
        return {
            "email_sent": False,
            "email_error": "The workflow update was saved, but email delivery is not configured.",
        }

    try:
        sent = send_mail(
            subject,
            message,
            settings.DEFAULT_FROM_EMAIL,
            recipient_list,
            fail_silently=False,
        )
    except (SMTPException, OSError):
        logger.exception("Workflow email could not be delivered.")
        return {
            "email_sent": False,
            "email_error": "The workflow update was saved, but its email notification could not be delivered.",
        }

    if sent != len(recipient_list):
        logger.error("Workflow email was delivered to only %s of %s recipients.", sent, len(recipient_list))
        return {
            "email_sent": False,
            "email_error": "The workflow update was saved, but its email notification could not be delivered.",
        }
    return {"email_sent": True, "email_error": ""}


def send_account_setup_email(user):
    missing_settings = missing_email_settings()
    if missing_settings:
        raise AccountSetupEmailError(
            email_configuration_error_detail(missing_settings)
        )

    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    setup_url = f"{settings.FRONTEND_BASE_URL}/auth#mode=set-password&uid={uid}&token={token}"
    message = (
        f"Hello {user.full_name},\n\n"
        "Your River Research Institute account is ready.\n\n"
        f"Email: {user.email}\n"
        f"Role: {role_display_name(user.role)}\n\n"
        "Use this secure link to set your password:\n"
        f"{setup_url}\n\n"
        "The link expires in 3 days. If you did not expect this account, contact the RRI administrator."
    )
    html_message = format_html(
        """<!doctype html>
        <html><body style="margin:0;background:#f2f6f7;font-family:Arial,sans-serif;color:#20343d">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px">
            <tr><td align="center">
              <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border:1px solid #dce7e9;border-radius:12px">
                <tr><td style="padding:34px 38px">
                  <p style="margin:0 0 18px;color:#087e8b;font-size:12px;font-weight:bold;letter-spacing:1.5px">RIVER RESEARCH INSTITUTE</p>
                  <h1 style="margin:0 0 14px;font-size:26px;line-height:1.25;color:#173b45">Welcome, {}.</h1>
                  <p style="margin:0 0 22px;color:#52666e;line-height:1.6">Your RRI workspace account is ready. Set a password to securely access your role dashboard.</p>
                  <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px">
                    <tr><td style="padding:4px 18px 4px 0;color:#6b7c82">Email</td><td style="padding:4px 0;font-weight:bold">{}</td></tr>
                    <tr><td style="padding:4px 18px 4px 0;color:#6b7c82">Role</td><td style="padding:4px 0;font-weight:bold">{}</td></tr>
                  </table>
                  <p style="margin:0 0 24px">
                    <a href="{}" style="display:inline-block;padding:13px 22px;border-radius:6px;background:#087e8b;color:#fff;text-decoration:none;font-weight:bold">Set your password</a>
                  </p>
                  <p style="margin:0 0 12px;color:#52666e;font-size:13px;line-height:1.6">This secure link expires in 3 days. For your protection, never forward it or share it with anyone.</p>
                  <p style="margin:0;color:#829096;font-size:12px;line-height:1.6">If you did not expect this account, contact the RRI administrator. This is an automated message; please do not reply.</p>
                </td></tr>
              </table>
            </td></tr>
          </table>
        </body></html>""",
        user.full_name,
        user.email,
        role_display_name(user.role),
        setup_url,
    )
    sent = send_mail(
        subject="Your River Research Institute account",
        message=message,
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        fail_silently=False,
        html_message=html_message,
    )
    if sent != 1:
        raise AccountSetupEmailError()


def send_password_reset_email(user):
    missing_settings = missing_email_settings()
    if missing_settings:
        raise PasswordResetEmailError(
            email_configuration_error_detail(missing_settings)
        )

    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    reset_url = f"{settings.FRONTEND_BASE_URL}/auth#mode=reset-password&uid={uid}&token={token}"
    message = (
        f"Hello {user.full_name},\n\n"
        "An administrator requested a password reset for your River Research Institute account.\n\n"
        "Use this secure link to choose a new password:\n"
        f"{reset_url}\n\n"
        "The link expires in 3 days. If you did not expect this request, contact the RRI administrator."
    )
    html_message = format_html(
        """
        <div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;color:#173b45">
          <p style="color:#087e8b;font-size:12px;font-weight:bold;letter-spacing:1.5px">RIVER RESEARCH INSTITUTE</p>
          <h1 style="font-size:25px;line-height:1.3">Reset your password</h1>
          <p style="color:#52666e;line-height:1.6">Hello {}, an administrator requested a password reset for your RRI workspace account.</p>
          <p style="margin:24px 0">
            <a href="{}" style="display:inline-block;padding:13px 22px;border-radius:6px;background:#087e8b;color:#fff;text-decoration:none;font-weight:bold">Choose a new password</a>
          </p>
          <p style="color:#52666e;font-size:13px;line-height:1.6">This secure link expires in 3 days. If you did not expect this request, contact the RRI administrator.</p>
        </div>
        """,
        user.full_name,
        reset_url,
    )
    try:
        sent = send_mail(
            "Reset your River Research Institute password",
            message,
            settings.DEFAULT_FROM_EMAIL,
            [user.email],
            html_message=html_message,
        )
    except (SMTPException, OSError) as exc:
        logger.error("Password reset email delivery failed for user id %s.", user.pk)
        raise PasswordResetEmailError() from exc
    if sent != 1:
        raise PasswordResetEmailError()


class UserS(s.ModelSerializer):
    role = s.CharField(required=False, max_length=32)
    role_name = s.SerializerMethodField()
    access_profile = s.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "email", "full_name", "role", "role_name", "access_profile", "mfa_enabled", "is_active"]
        read_only_fields = ["email", "role_name", "access_profile", "mfa_enabled"]

    def get_role_definition(self, user):
        if not hasattr(user, "_role_definition"):
            user._role_definition = Role.objects.filter(slug=user.role).first()
        return user._role_definition

    def get_role_name(self, user):
        role = self.get_role_definition(user)
        return role.name if role else user.role

    def get_access_profile(self, user):
        role = self.get_role_definition(user)
        return role.access_profile if role else user.role

    def validate_role(self, value):
        if not Role.objects.filter(slug=value).exists():
            raise ValidationError("Choose an existing role.")
        return value

    def validate_full_name(self, value):
        full_name = value.strip()
        if not full_name:
            raise ValidationError("Enter a full name.")
        return full_name

class UserCreateS(s.ModelSerializer):
    role = s.CharField(max_length=32)

    class Meta:
        model = User
        fields = ["id","email","full_name","role"]
        read_only_fields = ["id"]

    def validate_email(self, value):
        email = value.strip().lower()
        if User.objects.filter(email__iexact=email).exists():
            raise ValidationError("A user with this email already exists.")
        return email

    def validate_role(self, value):
        if not Role.objects.filter(slug=value).exists():
            raise ValidationError("Choose an existing role.")
        return value

    def create(self, validated_data):
        return User.objects.create_user(
            validated_data["email"],
            None,
            full_name=validated_data["full_name"],
            role=validated_data["role"],
        )

class RoleS(s.ModelSerializer):
    access_profile = s.ChoiceField(choices=User.ROLES)
    slug = s.SlugField(read_only=True)
    is_system = s.BooleanField(read_only=True)
    user_count = s.SerializerMethodField()

    class Meta:
        model = Role
        fields = ["id", "name", "slug", "access_profile", "is_system", "user_count"]
        read_only_fields = ["id", "slug", "is_system", "user_count"]

    def validate_name(self, value):
        name = value.strip()
        if not name:
            raise ValidationError("Enter a role name.")
        matches = Role.objects.filter(name__iexact=name)
        if self.instance:
            matches = matches.exclude(pk=self.instance.pk)
        if matches.exists():
            raise ValidationError("A role with this name already exists.")
        return name

    def get_user_count(self, role):
        return User.objects.filter(role=role.slug).count()

    def create(self, validated_data):
        slug = slugify(validated_data["name"])[:32].strip("-")
        if not slug:
            slug = f"custom-{uuid.uuid4().hex[:12]}"
        if Role.objects.filter(slug=slug).exists():
            raise ValidationError({"name": "This role name conflicts with an existing role."})
        return Role.objects.create(slug=slug, **validated_data)


class HeroSlideS(s.ModelSerializer):
    image = s.ImageField(write_only=True)
    image_url = s.SerializerMethodField()

    class Meta:
        model = HeroSlide
        fields = ["id", "image", "image_url", "alt_text", "order", "is_active", "created_at"]
        read_only_fields = ["id", "image_url", "created_at"]

    def validate_image(self, image):
        if image.size > 8 * 1024 * 1024:
            raise ValidationError("Hero images must be 8 MB or smaller.")
        extension = Path(image.name).suffix.lower()
        supported_extensions = {
            "JPEG": {".jpg", ".jpeg"},
            "PNG": {".png"},
            "WEBP": {".webp"},
        }
        if extension not in supported_extensions.get(image.image.format, set()):
            raise ValidationError("Upload a JPG, PNG, or WebP image.")
        return image

    def get_image_url(self, slide):
        return f"/api/hero-slides/{slide.pk}/image"

class PublicHeroSlides(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        slides = HeroSlide.objects.filter(is_active=True)
        return Response(HeroSlideS(slides, many=True, context={"request": request}).data)

class HeroSlideImage(APIView):
    permission_classes = [AllowAny]

    def get(self, request, pk):
        slide = get_object_or_404(HeroSlide, pk=pk)
        if not slide.is_active and getattr(request.user, "role", None) != "superadmin":
            raise NotFound()
        content_type = mimetypes.guess_type(slide.image.name)[0] or "application/octet-stream"
        response = FileResponse(slide.image.open("rb"), content_type=content_type)
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "public, max-age=300" if slide.is_active else "private, no-store"
        return response

class AdminHeroSlides(viewsets.ModelViewSet):
    serializer_class = HeroSlideS
    permission_classes = [IsAuthenticated]
    queryset = HeroSlide.objects.all()

    def get_queryset(self):
        need(self.request, "superadmin")
        return super().get_queryset()

    def create(self, request, *args, **kwargs):
        need(request, "superadmin")
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        need(self.request, "superadmin")
        serializer.save()

@method_decorator(ensure_csrf_cookie, name="get")
class Csrf(APIView):
    permission_classes = [AllowAny]
    def get(self, r): return Response({})

@method_decorator(csrf_protect, name="dispatch")
class Public(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]; throttle_scope = "auth"

class Register(Public):
    def post(self, r):
        d = r.data
        email = s.EmailField().run_validation(d.get("email")).lower()
        name = s.CharField(max_length=120).run_validation(d.get("full_name"))
        role = s.ChoiceField(["author","participant"]).run_validation(d.get("role"))
        if User.objects.filter(email=email).exists(): raise ValidationError("Could not register with these details.")
        try: validate_password(d.get("password",""), User(email=email, full_name=name))
        except DjangoError as e: raise ValidationError(e.messages)
        User.objects.create_user(email, d["password"], full_name=name, role=role)
        return Response({}, status=201)

class Login(Public):
    def post(self, r):
        email = str(r.data.get("email","")).lower()
        password = r.data.get("password")
        inactive_user = User.objects.filter(email=email, is_active=False).first()
        if inactive_user and isinstance(password, str) and inactive_user.check_password(password):
            raise ValidationError(
                "This account is currently inactive. Please contact the River Research Institute editorial team or administration to request reactivation."
            )
        u = authenticate(r._request, email=email, password=password)
        if not u: raise ValidationError("Wrong details, or account locked for 30 minutes.")
        if u.mfa_enabled and not pyotp.TOTP(u.totp_secret).verify(str(r.data.get("code","")), valid_window=1):
            raise ValidationError("Enter the 6-digit code from your authenticator app.")
        login(r._request, u, backend="django.contrib.auth.backends.ModelBackend")
        return Response(UserS(u).data)

class Me(APIView):
    def get(self, r): return Response(UserS(r.user).data)
    def delete(self, r): logout(r._request); return Response(status=204)

class AccountProfile(APIView):
    def patch(self, r):
        full_name = s.CharField(max_length=120).run_validation(r.data.get("full_name"))
        r.user.full_name = full_name
        r.user.save(update_fields=["full_name"])
        return Response(UserS(r.user).data)

class AccountPassword(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, r):
        current_password = s.CharField(trim_whitespace=False).run_validation(
            r.data.get("current_password")
        )
        new_password = s.CharField(trim_whitespace=False).run_validation(
            r.data.get("new_password")
        )
        if not r.user.check_password(current_password):
            raise ValidationError({"current_password": "Current password is incorrect."})
        try:
            validate_password(new_password, r.user)
        except DjangoError as exc:
            raise ValidationError({"new_password": exc.messages}) from exc
        r.user.set_password(new_password)
        r.user.save(update_fields=["password"])
        update_session_auth_hash(r._request, r.user)
        return Response({"detail": "Password updated."})

class Mfa(APIView):
    throttle_classes = [ScopedRateThrottle]; throttle_scope = "auth"
    def post(self, r):
        u = r.user
        if u.mfa_enabled: raise ValidationError("Two-step login is already on.")
        if "code" not in r.data:
            u.totp_secret = pyotp.random_base32(); u.save()
            return Response({"secret": u.totp_secret})
        if not u.totp_secret or not pyotp.TOTP(u.totp_secret).verify(str(r.data["code"]), valid_window=1):
            raise ValidationError("Code did not match.")
        u.mfa_enabled = True; u.save(); return Response({})

class AdminOverview(APIView):
    def get(self, r):
        need(r,"superadmin")
        return Response({
            "users_total": User.objects.count(),
            "users_active": User.objects.filter(is_active=True).count(),
            "conferences_total": Conference.objects.count(),
            "papers_total": Paper.objects.count(),
            "papers_needing_action": Paper.objects.exclude(status__in=("accepted","rejected")).count(),
            "registrations_total": Registration.objects.count(),
        })

class AdminProfile(APIView):
    def patch(self, r):
        need(r,"superadmin")
        full_name = s.CharField(max_length=120).run_validation(r.data.get("full_name"))
        r.user.full_name = full_name
        r.user.save(update_fields=["full_name"])
        return Response(UserS(r.user).data)

class AdminPassword(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, r):
        need(r,"superadmin")
        current_password = s.CharField(trim_whitespace=False).run_validation(
            r.data.get("current_password")
        )
        new_password = s.CharField(trim_whitespace=False).run_validation(
            r.data.get("new_password")
        )
        if not r.user.check_password(current_password):
            raise ValidationError({"current_password": "Current password is incorrect."})
        try:
            validate_password(new_password, r.user)
        except DjangoError as exc:
            raise ValidationError({"new_password": exc.messages}) from exc
        r.user.set_password(new_password)
        r.user.save(update_fields=["password"])
        update_session_auth_hash(r._request, r.user)
        return Response({"detail": "Password updated."})

class SetAccountPassword(Public):
    def post(self, r):
        uid = s.CharField().run_validation(r.data.get("uid"))
        token = s.CharField().run_validation(r.data.get("token"))
        new_password = s.CharField(trim_whitespace=False).run_validation(
            r.data.get("new_password")
        )
        try:
            user_id = force_str(urlsafe_base64_decode(uid))
            user = User.objects.get(pk=user_id, is_active=True)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist) as exc:
            raise ValidationError({"token": "This password setup link is invalid or expired."}) from exc
        if not default_token_generator.check_token(user, token):
            raise ValidationError({"token": "This password setup link is invalid or expired."})
        try:
            validate_password(new_password, user)
        except DjangoError as exc:
            raise ValidationError({"new_password": exc.messages}) from exc
        user.set_password(new_password)
        user.save(update_fields=["password"])
        return Response({"detail": "Password set. You can now sign in."})

class Users(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = UserS; queryset = User.objects.order_by("id")
    def get_serializer_class(self):
        return UserCreateS if self.action == "create" else UserS
    def list(self, r): need(r,"superadmin"); return super().list(r)
    def create(self, r, *a, **k):
        need(r,"superadmin")
        return super().create(r,*a,**k)
    def perform_create(self, serializer):
        user = None
        try:
            with transaction.atomic():
                user = serializer.save()
                send_account_setup_email(user)
        except (SMTPException, OSError) as exc:
            logger.error("Setup email delivery failed for user id %s.", user.pk if user else "unknown")
            raise AccountSetupEmailError() from exc
    def update(self, r, *a, **k):
        need(r,"superadmin")
        target = self.get_object()
        role = r.data.get("role", target.role)
        old_profile = access_profile(target.role)
        new_profile = access_profile(role)
        active = r.data.get("is_active", target.is_active)
        if target == r.user and (new_profile != "superadmin" or not active):
            raise ValidationError("You cannot demote or deactivate your own administrator account.")
        if old_profile == "superadmin" and (new_profile != "superadmin" or not active):
            if active_superadmin_count() <= 1:
                raise ValidationError("At least one active administrator must remain.")
        return super().update(r,*a,**k)
    def destroy(self, r, *a, **k):
        need(r,"superadmin")
        target = self.get_object()
        if target == r.user:
            raise ValidationError("You cannot delete your own administrator account.")
        if access_profile(target.role) == "superadmin" and target.is_active:
            if active_superadmin_count() <= 1:
                raise ValidationError("At least one active administrator must remain.")
        return super().destroy(r,*a,**k)

    def perform_destroy(self, instance):
        for paper in Paper.objects.filter(author=instance).only("file"):
            if paper.file:
                paper.file.delete(save=False)
        instance.delete()

    @action(detail=True, methods=["post"], url_path="password-reset")
    def password_reset(self, r, *a, **k):
        need(r,"superadmin")
        target = self.get_object()
        if not target.is_active:
            raise ValidationError("Activate this account before sending a password reset email.")
        send_password_reset_email(target)
        return Response({"detail": "Password reset email sent."})


class Roles(viewsets.ModelViewSet):
    serializer_class = RoleS
    queryset = Role.objects.order_by("-is_system", "name", "id")

    def initial(self, r, *a, **k):
        super().initial(r, *a, **k)
        need(r, "superadmin")

    def perform_update(self, serializer):
        if serializer.instance.is_system:
            raise ValidationError("Built-in roles cannot be changed.")
        serializer.save()

    def destroy(self, r, *a, **k):
        target = self.get_object()
        if target.is_system:
            raise ValidationError("Built-in roles cannot be deleted.")
        if User.objects.filter(role=target.slug).exists():
            raise ValidationError("Reassign all users before deleting this role.")
        return super().destroy(r, *a, **k)

class ConferenceS(s.ModelSerializer):
    class Meta: model = Conference; fields = "__all__"

class AdminRegistrationS(s.ModelSerializer):
    conference_title = s.CharField(source="conference.title", read_only=True)
    participant_name = s.CharField(source="user.full_name", read_only=True)
    participant_email = s.EmailField(source="user.email", read_only=True)
    class Meta:
        model = Registration
        fields = ["id","conference","conference_title","user","participant_name","participant_email"]
        read_only_fields = fields

class AdminRegistrations(mixins.ListModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    serializer_class = AdminRegistrationS
    queryset = Registration.objects.select_related("conference","user").order_by("-id")
    def list(self, r, *a, **k):
        need(r,"superadmin")
        return super().list(r,*a,**k)
    def destroy(self, r, *a, **k):
        need(r,"superadmin")
        return super().destroy(r,*a,**k)

class Conferences(viewsets.ModelViewSet):
    serializer_class = ConferenceS; queryset = Conference.objects.order_by("start_date")
    def get_permissions(self):
        return [AllowAny()] if self.action in ("list","retrieve") else super().get_permissions()
    def initial(self, r, *a, **k):
        super().initial(r,*a,**k)
        if self.action in ("create","update","partial_update","destroy"): need(r,*STAFF)
    @action(detail=True, methods=["post"])
    def join(self, r, pk):
        need(r,"participant","author")
        Registration.objects.get_or_create(conference=self.get_object(), user=r.user)
        return Response({})


class SubmissionPeriodS(s.ModelSerializer):
    is_open = s.SerializerMethodField()

    class Meta:
        model = SubmissionPeriod
        fields = ["id", "title", "description", "opens_at", "closes_at", "is_active", "is_open", "created_at"]
        read_only_fields = ["id", "is_open", "created_at"]

    def validate(self, attrs):
        opens_at = attrs.get("opens_at", getattr(self.instance, "opens_at", None))
        closes_at = attrs.get("closes_at", getattr(self.instance, "closes_at", None))
        if opens_at and closes_at and closes_at <= opens_at:
            raise ValidationError({"closes_at": "The closing time must be after the opening time."})
        return attrs

    def get_is_open(self, period):
        return period.is_open


class SubmissionPeriods(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = SubmissionPeriodS
    queryset = SubmissionPeriod.objects.all()

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if self.action in ("list", "retrieve"):
            need(request, "author", *STAFF)
        else:
            need(request, *STAFF)

    def get_queryset(self):
        queryset = super().get_queryset()
        if access_profile(self.request.user.role) in STAFF:
            return queryset
        now = timezone.now()
        return queryset.filter(is_active=True, opens_at__lte=now, closes_at__gte=now)

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class PaperS(s.ModelSerializer):
    reviews = s.SerializerMethodField()
    author_name = s.SerializerMethodField()
    versions = s.SerializerMethodField()
    activity = s.SerializerMethodField()
    submission_period_title = s.SerializerMethodField()

    class Meta:
        model = Paper
        fields = [
            "id", "conference", "submission_period", "title", "abstract", "file",
            "status", "reviews", "author_name", "versions", "activity", "submission_period_title",
        ]
        read_only_fields = ["status", "reviews", "author_name", "versions", "activity", "submission_period_title"]
        extra_kwargs = {"file": {"write_only": True}}

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        if request and access_profile(request.user.role) == "reviewer":
            assignment = instance.reviews.filter(reviewer=request.user).select_related("version").order_by(
                "-version__version_number"
            ).first()
            if assignment and assignment.version_id:
                data["title"] = assignment.version.title
                data["abstract"] = assignment.version.abstract
        return data

    def validate(self, attrs):
        if self.instance is None:
            period = attrs.get("submission_period")
            if not period or not period.is_open:
                raise ValidationError({"submission_period": "Choose an open submission period."})
            conference = attrs.get("conference")
            if conference and conference.deadline < timezone.localdate():
                raise ValidationError({"conference": "The conference deadline has passed."})
        return attrs

    def get_author_name(self, p):
        u = self.context["request"].user
        return p.author.full_name if access_profile(u.role) in STAFF or p.author == u else None  # blind review

    def get_submission_period_title(self, p):
        return p.submission_period.title if p.submission_period_id else None

    def get_versions(self, p):
        request = self.context["request"]
        role = access_profile(request.user.role)
        versions = p.versions.all()
        if role == "reviewer":
            versions = versions.filter(reviews__reviewer=request.user).distinct()
        return [
            {
                "number": version.version_number,
                "title": version.title,
                "abstract": version.abstract,
                "submitted_at": version.submitted_at,
            }
            for version in versions
        ]

    def get_activity(self, p):
        request = self.context["request"]
        role = access_profile(request.user.role)
        activities = p.activity.all()
        if role not in STAFF:
            activities = activities.filter(is_internal=False)
        return [
            {
                "event_type": event.event_type,
                "from_status": event.from_status,
                "to_status": event.to_status,
                "message": event.message,
                "created_at": event.created_at,
            }
            for event in activities
        ]

    def get_reviews(self, p):
        u = self.context["request"].user
        role = access_profile(u.role)
        q = p.reviews.all()
        if role == "reviewer": q = q.filter(reviewer=u)
        elif role not in STAFF and not (p.author == u and p.status not in ("submitted","under_review")): return []
        return [
            {
                "version_number": review.version.version_number if review.version_id else None,
                "due_at": review.due_at,
                "submitted_at": review.submitted_at,
                "recommendation": review.recommendation,
                "score": review.score,
                "comments": review.comments,
                **({"reviewer": review.reviewer.full_name} if role in STAFF else {}),
            }
            for review in q
        ]

class Papers(mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    serializer_class = PaperS

    def get_queryset(self):
        u = self.request.user
        role = access_profile(u.role)
        q = Paper.objects.select_related("author", "conference", "submission_period").prefetch_related(
            "versions", "reviews__version", "reviews__reviewer", "activity"
        ).order_by("-id")
        if role in STAFF: return q
        if role == "author": return q.filter(author=u)
        if role == "reviewer": return q.filter(reviews__reviewer=u).distinct()
        return q.filter(status="accepted")

    def perform_create(self, ser):
        need(self.request,"author")
        uploaded_file = ser.validated_data["file"]
        uploaded_file.name = f"{uuid.uuid4().hex}.pdf"
        with transaction.atomic():
            paper = ser.save(author=self.request.user)
            version = ManuscriptVersion.objects.create(
                paper=paper,
                version_number=1,
                title=paper.title,
                abstract=paper.abstract,
                file=paper.file,
                submitted_by=self.request.user,
            )
            PaperActivity.objects.create(
                paper=paper,
                version=version,
                actor=self.request.user,
                event_type="submission",
                to_status=paper.status,
                message="Manuscript submitted to the editorial team.",
            )
            self.workflow_email_result = send_workflow_email(
                [paper.author.email],
                f"Manuscript received: {paper.title}",
                f"Dear {paper.author.full_name},\n\n"
                f"Your manuscript “{paper.title}” has been received as version 1. "
                "You can track its status and future updates in your RRI author dashboard.\n\n"
                "River Research Institute Editorial Team",
            )

    def create(self, request, *args, **kwargs):
        self.workflow_email_result = None
        response = super().create(request, *args, **kwargs)
        if self.workflow_email_result:
            response.data.update(self.workflow_email_result)
        return response

    @action(detail=True)
    def download(self, r, pk):
        paper = self.get_object()
        need(r, "author", "reviewer", *STAFF)
        version_number = r.query_params.get("version")
        version = None
        if version_number:
            try:
                version_number = int(version_number)
            except (TypeError, ValueError):
                raise ValidationError({"version": "Choose a valid manuscript version."})
            version = paper.versions.filter(version_number=version_number).first()
            if not version:
                raise NotFound("Manuscript version not found.")
        elif paper.versions.exists():
            version = paper.versions.order_by("-version_number").first()

        role = access_profile(r.user.role)
        if role == "reviewer":
            assigned = paper.reviews.filter(reviewer=r.user, version=version).exists()
            if version is None:
                assigned = paper.reviews.filter(reviewer=r.user, version__isnull=True).exists()
            if not assigned:
                raise PermissionDenied("You can only download versions assigned to you.")

        file_field = version.file if version else paper.file
        version_label = version.version_number if version else 1
        inline = r.query_params.get("inline") == "1"
        response = FileResponse(
            file_field.open("rb"),
            as_attachment=not inline,
            filename=f"paper-{paper.id}-v{version_label}.pdf",
            content_type="application/pdf",
        )
        if inline:
            response["X-Frame-Options"] = "SAMEORIGIN"
            response["X-Content-Type-Options"] = "nosniff"
            response["Cache-Control"] = "private, no-store"
        return response

    @action(detail=True, methods=["post"])
    def assign(self, r, pk):
        need(r,*STAFF)
        paper = self.get_object()
        reviewer = User.objects.filter(
            email__iexact=str(r.data.get("email", "")).strip(),
            is_active=True,
        ).first()
        if not reviewer or access_profile(reviewer.role) != "reviewer" or reviewer == paper.author:
            raise ValidationError("No eligible reviewer with that email.")
        if paper.status in ("accepted", "rejected"):
            raise ValidationError("This manuscript has already received a final decision.")

        version_number = r.data.get("version_number")
        if version_number in (None, ""):
            version = paper.versions.order_by("-version_number").first()
        else:
            try:
                version_number = int(version_number)
            except (TypeError, ValueError):
                raise ValidationError({"version_number": "Choose a valid manuscript version."})
            version = paper.versions.filter(version_number=version_number).first()
            if not version:
                raise ValidationError({"version_number": "Choose a version belonging to this manuscript."})

        due_at = s.DateTimeField(required=False, allow_null=True).run_validation(r.data.get("due_at"))
        due_at = due_at or (timezone.now() + timedelta(days=14))
        if due_at <= timezone.now():
            raise ValidationError({"due_at": "The review deadline must be in the future."})

        with transaction.atomic():
            assignment, created = Review.objects.get_or_create(
                paper=paper,
                reviewer=reviewer,
                version=version,
                defaults={"due_at": due_at},
            )
            if assignment.submitted_at:
                raise ValidationError("This reviewer has already reviewed this version.")
            if not created and assignment.due_at != due_at:
                assignment.due_at = due_at
                assignment.save(update_fields=["due_at"])
            previous_status = paper.status
            if paper.status != "under_review":
                paper.status = "under_review"
                paper.save(update_fields=["status"])
                PaperActivity.objects.create(
                    paper=paper,
                    actor=r.user,
                    event_type="status_changed",
                    from_status=previous_status,
                    to_status=paper.status,
                    message="Manuscript moved into peer review.",
                )
            PaperActivity.objects.create(
                paper=paper,
                version=version,
                actor=r.user,
                event_type="reviewer_assigned",
                message=f"Review assigned to {reviewer.full_name}.",
                is_internal=True,
            )
            reviewer_email_result = send_workflow_email(
                [reviewer.email],
                f"Review assignment: {paper.title}",
                f"Dear {reviewer.full_name},\n\n"
                f"You have been assigned version {version.version_number if version else 1} "
                f"of “{paper.title}”. Please submit your report by {due_at:%Y-%m-%d %H:%M %Z}.\n\n"
                "Sign in to your RRI reviewer dashboard to access the assigned manuscript.\n\n"
                "River Research Institute Editorial Team",
            )
            email_results = [reviewer_email_result]
            if previous_status != paper.status:
                email_results.append(
                    send_workflow_email(
                        [paper.author.email],
                        f"Manuscript update: {paper.title}",
                        f"Dear {paper.author.full_name},\n\n"
                        f"Your manuscript “{paper.title}” has moved to: {paper.status.replace('_', ' ')}. "
                        "A reviewer has been assigned, and you can follow progress in your RRI author dashboard.\n\n"
                        "River Research Institute Editorial Team",
                    )
                )
            failed_email_results = [result for result in email_results if not result["email_sent"]]
            email_result = {
                "email_sent": not failed_email_results,
                "email_error": " ".join(
                    dict.fromkeys(result["email_error"] for result in failed_email_results)
                ),
            }
        return Response(email_result)

    @action(detail=True, methods=["post"])
    def review(self, r, pk):
        need(r,"reviewer")
        paper = self.get_object()
        if paper.status != "under_review":
            raise ValidationError("This manuscript is not open for review.")
        version_number = r.data.get("version_number")
        assignments = paper.reviews.filter(reviewer=r.user)
        if version_number in (None, ""):
            assignment = assignments.filter(version__isnull=True).first()
        else:
            try:
                version_number = int(version_number)
            except (TypeError, ValueError):
                raise ValidationError({"version_number": "Choose a valid manuscript version."})
            assignment = assignments.filter(version__version_number=version_number).first()
        if not assignment:
            raise PermissionDenied("You are not assigned to review this version.")
        if assignment.submitted_at:
            raise ValidationError("Your review for this version has already been submitted.")
        if assignment.due_at and timezone.now() > assignment.due_at:
            raise ValidationError("The review deadline has passed. Contact the editorial team for an extension.")

        score = s.IntegerField(min_value=1, max_value=10).run_validation(r.data.get("score"))
        recommendation = s.ChoiceField(
            choices=["accept", "minor_revision", "major_revision", "reject"]
        ).run_validation(r.data.get("recommendation"))
        comments = s.CharField(max_length=10000).run_validation(r.data.get("comments"))
        assignment.score = score
        assignment.recommendation = recommendation
        assignment.comments = comments
        assignment.submitted_at = timezone.now()
        assignment.save(update_fields=["score", "recommendation", "comments", "submitted_at"])
        PaperActivity.objects.create(
            paper=paper,
            version=assignment.version,
            actor=r.user,
            event_type="review_submitted",
            message=f"Review for version {assignment.version.version_number if assignment.version else 1} submitted.",
            is_internal=True,
        )
        editors = [
            user.email
            for user in User.objects.filter(is_active=True)
            if access_profile(user.role) in STAFF and user.email
        ]
        email_result = send_workflow_email(
            editors,
            f"Review report submitted: {paper.title}",
            f"A review report for “{paper.title}” has been submitted. "
            "Sign in to the RRI editorial dashboard to read the report and record a decision.",
        )
        return Response(email_result)

    @action(detail=True, methods=["post"])
    def decide(self, r, pk):
        need(r,*STAFF)
        paper = self.get_object()
        status = s.ChoiceField(["accepted", "rejected", "revision"]).run_validation(r.data.get("status"))
        message = s.CharField(max_length=5000, required=False, allow_blank=True).run_validation(
            r.data.get("decision_comments", r.data.get("comments", ""))
        ).strip()
        previous_status = paper.status
        paper.status = status
        paper.save(update_fields=["status"])
        PaperActivity.objects.create(
            paper=paper,
            actor=r.user,
            event_type="status_changed",
            from_status=previous_status,
            to_status=status,
            message=message or f"The editorial team recorded a decision: {status.replace('_', ' ')}.",
        )
        email_result = send_workflow_email(
            [paper.author.email],
            f"Editorial decision: {paper.title}",
            f"Dear {paper.author.full_name},\n\n"
            f"The status of your manuscript “{paper.title}” is now: {status.replace('_', ' ')}.\n"
            + (f"\nEditorial note:\n{message}\n" if message else "\n")
            + "You can review the full update in your RRI author dashboard.\n\n"
            "River Research Institute Editorial Team",
        )
        return Response(email_result)

    @action(detail=True, methods=["post"])
    def revise(self, r, pk):
        need(r,"author")
        paper = self.get_object()
        if paper.status != "revision":
            raise ValidationError("No revision was requested.")
        uploaded_file = s.FileField(validators=[pdf_only]).run_validation(r.data.get("file"))
        title = s.CharField(max_length=250, required=False, allow_blank=False).run_validation(
            r.data.get("title", paper.title)
        )
        abstract = s.CharField(required=False, allow_blank=False).run_validation(
            r.data.get("abstract", paper.abstract)
        )
        uploaded_file.name = f"{uuid.uuid4().hex}.pdf"
        previous_status = paper.status
        version_number = (paper.versions.order_by("-version_number").values_list("version_number", flat=True).first() or 0) + 1
        with transaction.atomic():
            version = ManuscriptVersion.objects.create(
                paper=paper,
                version_number=version_number,
                title=title,
                abstract=abstract,
                file=uploaded_file,
                submitted_by=r.user,
            )
            paper.title = title
            paper.abstract = abstract
            paper.status = "submitted"
            paper.save(update_fields=["title", "abstract", "status"])
            PaperActivity.objects.create(
                paper=paper,
                version=version,
                actor=r.user,
                event_type="version_submitted",
                from_status=previous_status,
                to_status=paper.status,
                message=f"Version {version_number} submitted for editorial assessment.",
            )
            PaperActivity.objects.create(
                paper=paper,
                actor=r.user,
                event_type="status_changed",
                from_status=previous_status,
                to_status=paper.status,
                message="The revised manuscript was received by the editorial team.",
            )
            email_result = send_workflow_email(
                [paper.author.email],
                f"Revised manuscript received: {paper.title}",
                f"Dear {paper.author.full_name},\n\n"
                f"Version {version_number} of “{paper.title}” has been received. "
                "The earlier versions remain available in your dashboard.\n\n"
                "River Research Institute Editorial Team",
            )
        return Response({"version_number": version_number, **email_result})
