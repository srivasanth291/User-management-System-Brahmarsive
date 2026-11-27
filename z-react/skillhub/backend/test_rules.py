from fastapi.testclient import TestClient

from fastapi_app.main import app
from shared.constants import QUIZ_PASS_MARK
from shared.database import SessionLocal
from shared.models.user import User, UserRole
from shared.security import create_access_token, hash_password


def _make_user(db, name: str, email: str, role: UserRole, permissions=None) -> tuple[int, dict]:
    user = User(
        name=name,
        email=email,
        role=role,
        password_hash=hash_password("strong password"),
        permissions=permissions or [],
    )
    db.add(user)
    db.flush()
    return user.id, {"Authorization": "Bearer " + create_access_token(user.id)}


def test_cannot_publish_with_zero_modules_and_video_url_requires_http():
    assert QUIZ_PASS_MARK == 70
    api = TestClient(app)
    with SessionLocal.begin() as db:
        _, admin = _make_user(db, "Rules Admin", "rules-admin@example.org", UserRole.ADMIN)

    # Cannot create published course with 0 modules
    res = api.post(
        "/api/courses",
        headers=admin,
        json={"title": "Empty Published", "category": "QA", "status": "published"},
    )
    assert res.status_code == 422

    # Reject non-http(s) videoUrl
    bad_video = api.post(
        "/api/courses",
        headers=admin,
        json={
            "title": "Bad Video",
            "category": "QA",
            "modules": [{"title": "Lesson", "videoUrl": "javascript:alert(1)"}],
        },
    )
    assert bad_video.status_code == 422

    # Create draft with 0 modules -> cannot publish until module added
    draft = api.post(
        "/api/courses",
        headers=admin,
        json={"title": "Draft Course", "category": "QA", "status": "draft"},
    )
    assert draft.status_code == 201
    course_id = draft.json()["course"]["id"]
    assert api.patch(f"/api/courses/{course_id}", headers=admin, json={"status": "published"}).status_code == 422

    # Add module with valid https URL, publish, then block removing last module
    mod = api.post(
        f"/api/courses/{course_id}/modules",
        headers=admin,
        json={"title": "Intro", "videoUrl": "https://example.org/video.mp4"},
    )
    assert mod.status_code == 201
    mod_id = mod.json()["module"]["id"]
    assert api.patch(f"/api/courses/{course_id}", headers=admin, json={"status": "published"}).status_code == 200
    assert api.patch(f"/api/courses/{course_id}", headers=admin, json={"removedModuleIds": [mod_id]}).status_code == 422
    assert api.delete(f"/api/modules/{mod_id}", headers=admin).status_code == 422


def test_sequential_modules_best_score_and_no_answer_keys():
    api = TestClient(app)
    with SessionLocal.begin() as db:
        _, admin = _make_user(db, "Seq Admin", "seq-admin@example.org", UserRole.ADMIN)
        student_id, student = _make_user(db, "Seq Student", "seq-student@example.org", UserRole.STUDENT)

    q1 = {
        "question": "Q1",
        "options": [{"text": "Right", "isCorrect": True}, {"text": "Wrong", "isCorrect": False}],
    }
    q2 = {
        "question": "Q2",
        "options": [{"text": "Right", "isCorrect": True}, {"text": "Wrong", "isCorrect": False}],
    }
    course = api.post(
        "/api/courses",
        headers=admin,
        json={
            "title": "Sequential Course",
            "category": "QA",
            "status": "published",
            "modules": [
                {"title": "Module 1", "questions": [q1, q2]},
                {"title": "Module 2"},
            ],
        },
    ).json()["course"]
    cid = course["id"]
    assert api.post(f"/api/courses/{cid}/enrollments", headers=admin, json={"studentId": student_id}).status_code == 201

    modules = api.get(f"/api/courses/{cid}/modules", headers=student).json()["modules"]
    assert len(modules) == 2
    for opt in modules[0]["questions"][0]["options"]:
        assert "isCorrect" not in opt

    m1_id, m2_id = modules[0]["id"], modules[1]["id"]

    # Module 2 is locked initially
    progress = api.get(f"/api/courses/{cid}/progress", headers=student).json()
    assert progress["modules"][0]["unlocked"] is True
    assert progress["modules"][1]["unlocked"] is False
    assert api.post(f"/api/modules/{m2_id}/complete", headers=student).status_code == 409

    # Fail Module 1 quiz (50%) -> stays incomplete, bestScore == 50
    qs = modules[0]["questions"]
    half_answers = {
        qs[0]["id"]: qs[0]["options"][0]["id"],  # right
        qs[1]["id"]: qs[1]["options"][1]["id"],  # wrong
    }
    fail_res = api.post(f"/api/modules/{m1_id}/quiz/submit", headers=student, json={"answers": half_answers})
    assert fail_res.status_code == 200
    assert fail_res.json()["score"] == 50.0
    assert api.post(f"/api/modules/{m1_id}/complete", headers=student).status_code == 409

    progress_after_fail = api.get(f"/api/courses/{cid}/progress", headers=student).json()
    assert progress_after_fail["modules"][0]["bestScore"] == 50.0
    assert progress_after_fail["modules"][0]["completed"] is False
    assert progress_after_fail["modules"][1]["unlocked"] is False

    # Pass Module 1 (100%), then score lower (0%) -> bestScore remains 100, Module 2 unlocks
    full_answers = {qs[0]["id"]: qs[0]["options"][0]["id"], qs[1]["id"]: qs[1]["options"][0]["id"]}
    assert api.post(f"/api/modules/{m1_id}/quiz/submit", headers=student, json={"answers": full_answers}).json()["score"] == 100.0
    assert api.post(f"/api/modules/{m1_id}/complete", headers=student).status_code == 200

    zero_answers = {qs[0]["id"]: qs[0]["options"][1]["id"], qs[1]["id"]: qs[1]["options"][1]["id"]}
    assert api.post(f"/api/modules/{m1_id}/quiz/submit", headers=student, json={"answers": zero_answers}).json()["score"] == 0.0

    progress_after_pass = api.get(f"/api/courses/{cid}/progress", headers=student).json()
    assert progress_after_pass["modules"][0]["bestScore"] == 100.0
    assert progress_after_pass["modules"][1]["unlocked"] is True
    assert api.post(f"/api/modules/{m2_id}/complete", headers=student).status_code == 200


def test_only_admin_changes_instructor_and_hard_deletes_course():
    api = TestClient(app)
    with SessionLocal.begin() as db:
        _, admin = _make_user(db, "Del Admin", "del-admin@example.org", UserRole.ADMIN)
        staff1_id, staff1 = _make_user(
            db,
            "Staff One",
            "staff1-rules@example.org",
            UserRole.STAFF,
            ["create_course", "edit_course", "manage_modules", "publish_course"],
        )
        staff2_id, _ = _make_user(db, "Staff Two", "staff2-rules@example.org", UserRole.STAFF)
        student_id, _ = _make_user(db, "Enrolled Student", "enrolled-rules@example.org", UserRole.STUDENT)

    # Staff cannot assign another instructor on create
    bad_create = api.post(
        "/api/courses",
        headers=staff1,
        json={"title": "Staff Course", "category": "QA", "instructorId": staff2_id, "modules": [{"title": "L1"}]},
    )
    assert bad_create.status_code == 403

    created = api.post(
        "/api/courses",
        headers=staff1,
        json={
            "title": "Staff Course",
            "category": "QA",
            "status": "published",
            "instructorId": staff1_id,
            "modules": [{"title": "L1"}],
        },
    )
    assert created.status_code == 201
    cid = created.json()["course"]["id"]
    assert api.post(f"/api/courses/{cid}/enrollments", headers=admin, json={"studentId": student_id}).status_code == 201

    # Staff cannot change instructor on PATCH, nor permanently delete
    assert api.patch(f"/api/courses/{cid}", headers=staff1, json={"instructorId": staff2_id}).status_code == 403
    assert api.delete(f"/api/courses/{cid}?permanent=true", headers=staff1).status_code == 403

    # Admin can change instructor and permanently delete even with enrollment
    assert api.patch(f"/api/courses/{cid}", headers=admin, json={"instructorId": staff2_id}).status_code == 200
    assert api.delete(f"/api/courses/{cid}?permanent=true", headers=admin).status_code == 200
    assert api.get(f"/api/courses/{cid}", headers=admin).status_code == 404
