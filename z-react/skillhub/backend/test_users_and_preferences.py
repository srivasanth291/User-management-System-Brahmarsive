from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient

from fastapi_app.main import app
from fastapi_app.routes import invitations, progress
from shared.database import SessionLocal
from shared.models.user import User, UserRole
from shared.security import create_access_token, hash_password


def _auth_header(user_id: int) -> dict[str, str]:
    return {"Authorization": "Bearer " + create_access_token(user_id)}


def test_invite_staff_with_permissions_and_admin_role_change(monkeypatch):
    api = TestClient(app)
    with SessionLocal.begin() as db:
        admin = User(
            name="Admin Users",
            email="users-admin@example.org",
            role=UserRole.ADMIN,
            password_hash=hash_password("admin password"),
        )
        db.add(admin)
        db.flush()
        admin_headers = _auth_header(admin.id)

    links = []
    monkeypatch.setattr(invitations, "send_invitation_email", lambda _, _role, link: links.append(link))

    # Student invitation cannot carry staff permissions
    bad_student_invite = api.post(
        "/api/invitations/send",
        headers=admin_headers,
        json={"email": "bad-stu@example.org", "role": "student", "permissions": ["create_course"]},
    )
    assert bad_student_invite.status_code == 422

    # Staff invitation saves chosen permissions and grants them on registration
    chosen = ["create_course", "manage_modules"]
    sent = api.post(
        "/api/invitations/send",
        headers=admin_headers,
        json={"email": "invited-staff@example.org", "role": "staff", "permissions": chosen},
    )
    assert sent.status_code == 201
    token = parse_qs(urlparse(links.pop()).query)["token"][0]
    registered = api.post(
        "/api/invitations/register",
        json={"token": token, "name": "Invited Staff", "password": "staff password"},
    )
    assert registered.status_code == 201
    staff_id = registered.json()["user"]["id"]
    staff_headers = _auth_header(staff_id)
    assert api.get("/api/users/me", headers=staff_headers).json()["user"]["permissions"] == sorted(chosen)

    # Non-admin cannot change role
    assert api.patch(f"/api/users/{staff_id}", headers=staff_headers, json={"role": "student"}).status_code == 403

    # Admin changes staff -> student (clears permissions) and back -> staff
    demote = api.patch(f"/api/users/{staff_id}", headers=admin_headers, json={"role": "student"})
    assert demote.status_code == 200
    assert demote.json()["user"]["role"] == "student"
    assert demote.json()["user"]["permissions"] == []
    promote = api.patch(f"/api/users/{staff_id}", headers=admin_headers, json={"role": "staff"})
    assert promote.status_code == 200
    assert promote.json()["user"]["role"] == "staff"


def test_preferences_and_assignment_email_respects_toggle(monkeypatch):
    api = TestClient(app)
    with SessionLocal.begin() as db:
        admin = User(
            name="Pref Admin",
            email="pref-admin@example.org",
            role=UserRole.ADMIN,
            password_hash=hash_password("admin password"),
        )
        s1 = User(
            name="Notify Student",
            email="notify-stu@example.org",
            role=UserRole.STUDENT,
            password_hash=hash_password("student password"),
        )
        s2 = User(
            name="Quiet Student",
            email="quiet-stu@example.org",
            role=UserRole.STUDENT,
            password_hash=hash_password("student password"),
        )
        db.add_all([admin, s1, s2])
        db.flush()
        admin_headers = _auth_header(admin.id)
        s1_id, s1_headers = s1.id, _auth_header(s1.id)
        s2_id, s2_headers = s2.id, _auth_header(s2.id)

    assert api.get("/api/users/me/preferences").status_code == 401
    default_prefs = api.get("/api/users/me/preferences", headers=s2_headers).json()["preferences"]
    assert default_prefs["emailNotifications"] is True

    updated = api.put(
        "/api/users/me/preferences",
        headers=s2_headers,
        json={"emailNotifications": False, "courseNotifications": True},
    )
    assert updated.status_code == 200
    assert updated.json()["preferences"]["emailNotifications"] is False

    course = api.post(
        "/api/courses",
        headers=admin_headers,
        json={"title": "Notify Course", "category": "QA", "status": "published", "modules": [{"title": "Intro"}]},
    ).json()["course"]

    sent_to = []
    monkeypatch.setenv("SMTP_HOST", "mail.example.org")
    monkeypatch.setattr(progress, "send_course_assignment_email", lambda recipient, *_: sent_to.append(recipient))

    assert api.post(f"/api/courses/{course['id']}/enrollments", headers=admin_headers, json={"studentId": s1_id}).status_code == 201
    assert api.post(f"/api/courses/{course['id']}/enrollments", headers=admin_headers, json={"studentId": s2_id}).status_code == 201
    assert sent_to == ["notify-stu@example.org"]
