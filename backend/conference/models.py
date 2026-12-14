from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin, BaseUserManager
from django.core.exceptions import ValidationError
from django.db import models
from django.conf import settings
from django.utils import timezone

class Manager(BaseUserManager):
    def create_user(self, email, password=None, **extra):
        u = self.model(email=email.strip().lower(), **extra)
        u.set_password(password); u.save(); return u
    def create_superuser(self, email, password, **extra):
        return self.create_user(email, password, is_staff=True, is_superuser=True, role="superadmin", **extra)

class User(AbstractBaseUser, PermissionsMixin):
    ROLES = [
        ("author", "Author"),
        ("participant", "Participant"),
        ("reviewer", "Reviewer"),
        ("editor", "Editor"),
        ("executive_editor", "Executive Editor"),
        ("editor_in_chief", "Editor-in-Chief"),
        ("superadmin", "Superadmin"),
    ]
    email = models.EmailField(unique=True)
    full_name = models.CharField(max_length=120)
    role = models.CharField(max_length=32, default="participant")
    totp_secret = models.CharField(max_length=64, blank=True)
    mfa_enabled = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    objects = Manager()
    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]

class Role(models.Model):
    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=32, unique=True)
    access_profile = models.CharField(max_length=32, choices=User.ROLES)
    is_system = models.BooleanField(default=False)

    class Meta:
        ordering = ["name", "id"]

class HeroSlide(models.Model):
    image = models.ImageField(upload_to="homepage/hero/")
    alt_text = models.CharField(max_length=180)
    order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["order", "id"]

    def save(self, *args, **kwargs):
        previous_image = None
        if self.pk:
            previous_image = type(self).objects.filter(pk=self.pk).values_list(
                "image", flat=True
            ).first()
        super().save(*args, **kwargs)
        if previous_image and previous_image != self.image.name:
            self.image.storage.delete(previous_image)

    def delete(self, *args, **kwargs):
        image_name = self.image.name
        storage = self.image.storage
        result = super().delete(*args, **kwargs)
        if image_name:
            storage.delete(image_name)
        return result

class Conference(models.Model):
    title = models.CharField(max_length=200)
    theme = models.TextField(blank=True)
    venue = models.CharField(max_length=200)
    start_date = models.DateField()
    deadline = models.DateField()


class SubmissionPeriod(models.Model):
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    opens_at = models.DateTimeField()
    closes_at = models.DateTimeField()
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="submission_periods_created",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-opens_at", "-id"]

    def clean(self):
        if self.closes_at <= self.opens_at:
            raise ValidationError({"closes_at": "The closing time must be after the opening time."})

    @property
    def is_open(self):
        now = timezone.now()
        return self.is_active and self.opens_at <= now <= self.closes_at


def pdf_only(f):
    head = f.read(5); f.seek(0)
    if head != b"%PDF-" or f.size > 10*1024*1024:
        raise ValidationError("Upload a PDF under 10 MB.")

class Paper(models.Model):
    STATUS = [(s, s) for s in ("submitted","under_review","revision","accepted","rejected")]
    conference = models.ForeignKey(Conference, null=True, blank=True, on_delete=models.SET_NULL)
    submission_period = models.ForeignKey(
        SubmissionPeriod,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="papers",
    )
    author = models.ForeignKey(User, on_delete=models.CASCADE)
    title = models.CharField(max_length=250)
    abstract = models.TextField()
    file = models.FileField(upload_to="papers/", validators=[pdf_only])
    status = models.CharField(max_length=15, choices=STATUS, default="submitted")


class ManuscriptVersion(models.Model):
    paper = models.ForeignKey(Paper, on_delete=models.CASCADE, related_name="versions")
    version_number = models.PositiveIntegerField()
    title = models.CharField(max_length=250)
    abstract = models.TextField()
    file = models.FileField(upload_to="papers/", validators=[pdf_only])
    submitted_by = models.ForeignKey(User, on_delete=models.CASCADE)
    submitted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["version_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["paper", "version_number"],
                name="one_manuscript_version_number",
            )
        ]


class Review(models.Model):
    paper = models.ForeignKey(Paper, on_delete=models.CASCADE, related_name="reviews")
    reviewer = models.ForeignKey(User, on_delete=models.CASCADE)
    version = models.ForeignKey(
        ManuscriptVersion,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="reviews",
    )
    due_at = models.DateTimeField(null=True, blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    recommendation = models.CharField(max_length=24, blank=True)
    score = models.PositiveSmallIntegerField(null=True)
    comments = models.TextField(blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["version", "reviewer"],
                name="one_version_review",
            )
        ]


class PaperActivity(models.Model):
    EVENT_TYPES = [
        ("submission", "Submission"),
        ("version_submitted", "Version submitted"),
        ("status_changed", "Status changed"),
        ("reviewer_assigned", "Reviewer assigned"),
        ("review_submitted", "Review submitted"),
    ]
    paper = models.ForeignKey(Paper, on_delete=models.CASCADE, related_name="activity")
    version = models.ForeignKey(
        ManuscriptVersion,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="activity",
    )
    actor = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="paper_activity",
    )
    event_type = models.CharField(max_length=24, choices=EVENT_TYPES)
    from_status = models.CharField(max_length=15, blank=True)
    to_status = models.CharField(max_length=15, blank=True)
    message = models.TextField(blank=True)
    is_internal = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]


class Registration(models.Model):
    conference = models.ForeignKey(Conference, on_delete=models.CASCADE)
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    class Meta:
        constraints = [models.UniqueConstraint(fields=["conference","user"], name="one_seat")]
