from shared.security import hash_password, verify_password


def test_password_verification():
    hashed = hash_password("test password")
    assert verify_password("test password", hashed)
    assert not verify_password("incorrect", hashed)


def test_invalid_and_expired_sessions():
    import time
    import jwt
    from fastapi.testclient import TestClient
    from fastapi_app.main import app
    from flask_app.app import app as flask
    from shared.security import JWT_SECRET_KEY

    now = int(time.time())
    expired = jwt.encode({"sub": "1", "iat": now - 60, "exp": now - 1}, JWT_SECRET_KEY, algorithm="HS256")
    for token in ("invalid", expired):
        headers = {"Authorization": f"Bearer {token}"}
        assert TestClient(app).get("/api/auth/me", headers=headers).status_code == 401
        assert flask.test_client().get("/api/auth/me", headers=headers).status_code == 401


def test_cors_only_allows_frontend_origin(monkeypatch):
    import importlib
    import fastapi_app.main as fastapi_main
    import flask_app.app as flask_main
    from fastapi.testclient import TestClient

    monkeypatch.setenv("FRONTEND_URL", "https://app.skillhub.test")
    importlib.reload(fastapi_main)
    importlib.reload(flask_main)

    api = TestClient(fastapi_main.app)
    allowed = api.get("/", headers={"Origin": "https://app.skillhub.test"})
    assert allowed.headers.get("access-control-allow-origin") == "https://app.skillhub.test"
    blocked = api.get("/", headers={"Origin": "https://evil.example"})
    assert blocked.headers.get("access-control-allow-origin") is None

    auth = flask_main.app.test_client()
    flask_allowed = auth.post("/api/auth/login", headers={"Origin": "https://app.skillhub.test"}, json={})
    assert flask_allowed.headers.get("Access-Control-Allow-Origin") == "https://app.skillhub.test"
    flask_blocked = auth.post("/api/auth/login", headers={"Origin": "https://evil.example"}, json={})
    assert flask_blocked.headers.get("Access-Control-Allow-Origin") is None

    monkeypatch.delenv("FRONTEND_URL", raising=False)
    importlib.reload(fastapi_main)
    importlib.reload(flask_main)


def test_five_wrong_logins_returns_429_and_change_password():
    from fastapi.testclient import TestClient
    from fastapi_app.main import app
    from flask_app.app import app as flask_app
    from flask_app.routes.auth import reset_login_rate_limits
    from shared.database import SessionLocal
    from shared.models.user import User, UserRole
    from shared.security import create_access_token

    reset_login_rate_limits()
    with SessionLocal.begin() as db:
        user = User(
            name="Security User",
            email="security-user@example.org",
            role=UserRole.STUDENT,
            password_hash=hash_password("initial-password"),
        )
        db.add(user)
        db.flush()
        user_id = user.id

    auth = flask_app.test_client()
    for _ in range(4):
        resp = auth.post("/api/auth/login", json={"email": "security-user@example.org", "password": "wrong"})
        assert resp.status_code == 401
    fifth = auth.post("/api/auth/login", json={"email": "security-user@example.org", "password": "wrong"})
    assert fifth.status_code == 429
    sixth = auth.post("/api/auth/login", json={"email": "security-user@example.org", "password": "initial-password"})
    assert sixth.status_code == 429

    reset_login_rate_limits()
    api = TestClient(app)
    headers = {"Authorization": "Bearer " + create_access_token(user_id)}
    assert api.post("/api/users/me/change-password", json={"currentPassword": "a", "newPassword": "b"*8}).status_code == 401
    assert api.post("/api/users/me/change-password", headers=headers, json={"currentPassword": "wrong", "newPassword": "new-password-1"}).status_code == 400
    assert api.post("/api/users/me/change-password", headers=headers, json={"currentPassword": "initial-password", "newPassword": "short"}).status_code == 422
    pw_resp = api.post("/api/users/me/change-password", headers=headers, json={"currentPassword": "initial-password", "newPassword": "new-password-1"})
    assert pw_resp.status_code == 200
    new_token = pw_resp.json().get("access_token")
    assert new_token
    # Old token is revoked after password change; new token works
    assert api.get("/api/users/me", headers=headers).status_code == 401
    assert api.get("/api/users/me", headers={"Authorization": f"Bearer {new_token}"}).status_code == 200

    assert auth.post("/api/auth/login", json={"email": "security-user@example.org", "password": "initial-password"}).status_code == 401
    assert auth.post("/api/auth/login", json={"email": "security-user@example.org", "password": "new-password-1"}).status_code == 200
    reset_login_rate_limits()


def test_logout_revokes_token_across_flask_and_fastapi():
    from fastapi.testclient import TestClient
    from fastapi_app.main import app
    from flask_app.app import app as flask_app
    from flask_app.routes.auth import reset_login_rate_limits
    from shared.database import SessionLocal
    from shared.models.user import User, UserRole

    reset_login_rate_limits()
    with SessionLocal.begin() as db:
        db.add(
            User(
                name="Logout Test User",
                email="logout-test@example.org",
                role=UserRole.STUDENT,
                password_hash=hash_password("logout-pass-1"),
            )
        )

    auth = flask_app.test_client()
    api = TestClient(app)

    # Unauthenticated logout returns 401
    assert auth.post("/api/auth/logout").status_code == 401

    login_resp = auth.post("/api/auth/login", json={"email": "logout-test@example.org", "password": "logout-pass-1"})
    assert login_resp.status_code == 200
    token = login_resp.get_json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Token works on both Flask (/api/auth/me) and FastAPI (/api/users/me) before logout
    assert auth.get("/api/auth/me", headers=headers).status_code == 200
    assert api.get("/api/users/me", headers=headers).status_code == 200

    # Logout succeeds and revokes the token immediately on both backends
    logout_resp = auth.post("/api/auth/logout", headers=headers)
    assert logout_resp.status_code == 200
    assert auth.get("/api/auth/me", headers=headers).status_code == 401
    assert api.get("/api/users/me", headers=headers).status_code == 401
    assert auth.post("/api/auth/logout", headers=headers).status_code == 401

    # Logging in again issues a valid new token
    relogin = auth.post("/api/auth/login", json={"email": "logout-test@example.org", "password": "logout-pass-1"})
    assert relogin.status_code == 200
    new_headers = {"Authorization": f"Bearer {relogin.get_json()['access_token']}"}
    assert api.get("/api/users/me", headers=new_headers).status_code == 200
    reset_login_rate_limits()


def test_httponly_cookie_session_across_flask_and_fastapi():
    from fastapi.testclient import TestClient
    from fastapi_app.main import app
    from flask_app.app import app as flask_app
    from flask_app.routes.auth import reset_login_rate_limits
    from shared.database import SessionLocal
    from shared.models.user import User, UserRole
    from shared.security import SESSION_COOKIE_NAME

    reset_login_rate_limits()
    with SessionLocal.begin() as db:
        db.add(
            User(
                name="Cookie Session User",
                email="cookie-session@example.org",
                role=UserRole.STUDENT,
                password_hash=hash_password("cookie-pass-1"),
            )
        )

    auth = flask_app.test_client()
    api = TestClient(app)

    login_resp = auth.post("/api/auth/login", json={"email": "cookie-session@example.org", "password": "cookie-pass-1"})
    assert login_resp.status_code == 200
    set_cookie = login_resp.headers.get("Set-Cookie", "")
    assert f"{SESSION_COOKIE_NAME}=" in set_cookie
    assert "HttpOnly" in set_cookie

    cookie_value = login_resp.get_json()["access_token"]
    # Works on both Flask and FastAPI using only the session cookie (no Authorization header)
    assert auth.get("/api/auth/me").status_code == 200
    assert api.get("/api/users/me", cookies={SESSION_COOKIE_NAME: cookie_value}).status_code == 200

    # Logout clears the cookie and revokes token_version so even a replayed cookie fails 401
    logout_resp = auth.post("/api/auth/logout")
    assert logout_resp.status_code == 200
    assert auth.get("/api/auth/me").status_code == 401
    assert api.get("/api/users/me", cookies={SESSION_COOKIE_NAME: cookie_value}).status_code == 401
    reset_login_rate_limits()
