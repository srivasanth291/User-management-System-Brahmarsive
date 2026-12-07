from functools import wraps

import jwt
from flask import request, jsonify, g
from sqlalchemy import select

from shared.database import SessionLocal
from shared.models.user import User
from shared.security import SESSION_COOKIE_NAME, decode_access_token_with_version


def login_required(function):

    @wraps(function)
    def wrapper(*args, **kwargs):

        authorization = request.headers.get(
            "Authorization", ""
        )

        scheme, _, token = authorization.partition(" ")

        if scheme.lower() == "bearer" and token:
            raw_token = token
        else:
            raw_token = request.cookies.get(SESSION_COOKIE_NAME, "")

        if not raw_token:
            return jsonify({
                "message": "Authentication required"
            }), 401

        try:
            user_id, token_version = decode_access_token_with_version(raw_token)

        except (jwt.InvalidTokenError, ValueError):
            return jsonify({
                "message": "Invalid or expired token"
            }), 401

        with SessionLocal() as db:
            user = db.scalar(
                select(User).where(User.id == user_id)
            )

            if user is None or not user.is_active or token_version != user.token_version:
                return jsonify({
                    "message": "User not found or inactive"
                }), 401

            g.current_user = {
                "id": user.id,
                "name": user.name,
                "email": user.email,
                "phone": user.phone,
                "isActive": user.is_active,
                "permissions": user.permissions or [],
                "role": user.role.value,
                "createdAt": user.created_at.isoformat() if user.created_at else None,
            }

        return function(*args, **kwargs)

    return wrapper
