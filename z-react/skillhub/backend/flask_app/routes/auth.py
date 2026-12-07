from collections import defaultdict, deque
import threading
import time

from flask import Blueprint, g, jsonify, request
from sqlalchemy import select

from flask_app.auth_guard import login_required
from shared.database import SessionLocal
from shared.models.user import User
from shared.security import SESSION_COOKIE_NAME, create_access_token, verify_password


auth_bp = Blueprint("auth", __name__)

MAX_FAILED_LOGINS = 5
MAX_IP_FAILED_LOGINS = 25
LOGIN_WINDOW_SECONDS = 900

_rate_lock = threading.Lock()
_account_failures: dict[tuple[str, str], deque[float]] = defaultdict(deque)
_ip_failures: dict[str, deque[float]] = defaultdict(deque)


def reset_login_rate_limits() -> None:
    with _rate_lock:
        _account_failures.clear()
        _ip_failures.clear()


def _prune(bucket: deque[float], cutoff: float) -> None:
    while bucket and bucket[0] < cutoff:
        bucket.popleft()


def _is_rate_limited(client_ip: str, email: str, now: float) -> bool:
    cutoff = now - LOGIN_WINDOW_SECONDS
    with _rate_lock:
        account_bucket = _account_failures[(client_ip, email)]
        ip_bucket = _ip_failures[client_ip]
        _prune(account_bucket, cutoff)
        _prune(ip_bucket, cutoff)
        return (
            len(account_bucket) >= MAX_FAILED_LOGINS
            or len(ip_bucket) >= MAX_IP_FAILED_LOGINS
        )


def _record_failure(client_ip: str, email: str, now: float) -> bool:
    cutoff = now - LOGIN_WINDOW_SECONDS
    with _rate_lock:
        account_bucket = _account_failures[(client_ip, email)]
        ip_bucket = _ip_failures[client_ip]
        _prune(account_bucket, cutoff)
        _prune(ip_bucket, cutoff)
        account_bucket.append(now)
        ip_bucket.append(now)
        return (
            len(account_bucket) >= MAX_FAILED_LOGINS
            or len(ip_bucket) >= MAX_IP_FAILED_LOGINS
        )


def _clear_failures(client_ip: str, email: str) -> None:
    with _rate_lock:
        _account_failures.pop((client_ip, email), None)


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "message": "Valid JSON body required"
        }), 400

    email = data.get("email")
    password = data.get("password")

    if (
        not isinstance(email, str)
        or not isinstance(password, str)
    ):
        return jsonify({
            "message": "Email and password required"
        }), 400

    email = email.strip().lower()

    if not email or not password:
        return jsonify({
            "message": "Email and password required"
        }), 400

    client_ip = request.remote_addr or "unknown"
    now = time.monotonic()

    if _is_rate_limited(client_ip, email, now):
        return jsonify({
            "message": "Too many failed login attempts. Please try again later."
        }), 429

    with SessionLocal() as db:
        user = db.scalar(
            select(User).where(User.email == email)
        )

        if user is None or not verify_password(password, user.password_hash):
            if _record_failure(client_ip, email, now):
                return jsonify({
                    "message": "Too many failed login attempts. Please try again later."
                }), 429
            return jsonify({
                "message": "Invalid email or password"
            }), 401

        if not user.is_active:
            if _record_failure(client_ip, email, now):
                return jsonify({
                    "message": "Too many failed login attempts. Please try again later."
                }), 429
            return jsonify({
                "message": "Invalid email or password"
            }), 403

        _clear_failures(client_ip, email)
        token = create_access_token(user.id, user.token_version)

        response = jsonify({
            "message": "Login successful",
            "access_token": token,
            "token_type": "bearer",
            "user": {
                "id": user.id,
                "name": user.name,
                "email": user.email,
                "phone": user.phone,
                "isActive": user.is_active,
                "permissions": user.permissions or [],
                "role": user.role.value,
                "createdAt": user.created_at.isoformat() if user.created_at else None,
            }
        })
        response.set_cookie(
            SESSION_COOKIE_NAME,
            token,
            httponly=True,
            samesite="Lax",
            path="/",
        )
        return response, 200


@auth_bp.route("/logout", methods=["POST"])
@login_required
def logout():
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.id == g.current_user["id"]))
        if user is not None:
            user.token_version += 1
            db.commit()
    response = jsonify({"message": "Logged out successfully"})
    response.delete_cookie(SESSION_COOKIE_NAME, path="/", samesite="Lax")
    return response, 200


@auth_bp.route("/me", methods=["GET"])
@login_required
def get_current_user():
    return jsonify({
        "message": "Authenticated user",
        "user": g.current_user
    }), 200
