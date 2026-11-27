import os

from flask import Flask, jsonify
from flask_cors import CORS

from flask_app.routes.auth import auth_bp

app = Flask(__name__)

frontend_origin = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")

# Allow React frontend to access Flask API
CORS(
    app,
    resources={
        r"/api/*": {
            "origins": [frontend_origin],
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

# Register authentication routes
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