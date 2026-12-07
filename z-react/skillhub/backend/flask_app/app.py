import os

from flask import Flask, jsonify
from flask_cors import CORS

from flask_app.routes.auth import auth_bp

app = Flask(__name__)

frontend_origin = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")
allowed_origins = [frontend_origin]
if "://localhost:" in frontend_origin:
    allowed_origins.append(frontend_origin.replace("://localhost:", "://127.0.0.1:", 1))
elif "://127.0.0.1:" in frontend_origin:
    allowed_origins.append(frontend_origin.replace("://127.0.0.1:", "://localhost:", 1))

CORS(
    app,
    supports_credentials=True,
    resources={
        r"/api/*": {
            "origins": allowed_origins,
            "methods": [
                "GET",
                "POST",
                "PUT",
                "PATCH",
                "DELETE",
                "OPTIONS",
            ],
            "allow_headers": [
                "Content-Type",
                "Authorization",
            ],
        }
    },
)

app.register_blueprint(
    auth_bp,
    url_prefix="/api/auth"
)


@app.route("/", methods=["GET"])
def home():
    return jsonify({
        "message": "SkillHub Flask Backend Running"
    })


if __name__ == "__main__":
    app.run(port=5000, debug=False)