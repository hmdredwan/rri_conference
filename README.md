# River Research Institute: conference management
Needs Python 3.10+ and Node 20+.

## Backend
    cd backend
    python -m venv venv
    source venv/bin/activate      # Windows: venv\Scripts\activate
    pip install -r requirements.txt
    python manage.py makemigrations conference
    python manage.py migrate
    python manage.py createsuperuser
    python manage.py runserver

## Frontend (second terminal)
    cd frontend
    npm install
    npm run dev

Open http://localhost:3000. Sign in as the superuser to manage conferences, people, roles, and the homepage hero image slider. The People tab supports profile-name updates, account status changes, secure password-reset emails, role filtering/sorting, and confirmed account deletion. Deleting a user also removes their linked manuscripts, reviews, and conference registrations. The Roles tab supports custom role creation and editing; each custom role inherits one built-in role's access profile, and roles with assigned users cannot be deleted. Built-in roles are protected from editing and deletion. Hero slides support uploads, alternative text, ordering, and visibility; if there are no active slides, the existing built-in hero image is used. Uploaded images are stored under `backend/private_media/homepage/hero/` and served through the public active-slide API. Editorial roles are Editor, Executive Editor, and Editor-in-Chief; they share manuscript-management permissions. Reviewers can access assigned manuscripts and submit reviews.

New accounts receive a formatted welcome email containing their login email, role, and a time-limited password setup link. The initial account has no usable password until the recipient sets one. Copy `backend/.env.example` to `backend/.env`, then set `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, and `DEFAULT_FROM_EMAIL` in `backend/.env`. The example file is only a template and is not loaded by Django. Restart the backend after changing the local `.env` file:

The backend also accepts process environment variables, which take precedence over values in `.env`. Use a provider-issued app password and keep it only in the ignored local `.env` or deployment secret manager. Never commit mail credentials. Account setup and password-reset links expire after three days.

## Before going live
Set DJANGO_DEBUG=0, DJANGO_SECRET_KEY, ALLOWED_HOSTS, FRONTEND_ORIGIN; use HTTPS, PostgreSQL and a production server.
