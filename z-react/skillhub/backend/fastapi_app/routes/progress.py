
import logging
import os
import smtplib

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from shared.constants import QUIZ_PASS_MARK
from shared.database import get_db
from shared.email_service import send_course_assignment_email
from shared.models.user import DEFAULT_USER_PREFERENCES, User
from shared.models.course import Course
from shared.models.learning import (
    Module, QuizQuestion, QuizOption
)
from shared.models.progress import (
    Enrollment, ModuleProgress, QuizAttempt
)
from fastapi_app.dependencies import (
    get_current_user,
    require_roles,
    check_permission,
    has_permission,
)

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api",
    tags=["Enrollment and Progress"]
)


class EnrollmentInput(BaseModel):
    studentId: int


class QuizSubmission(BaseModel):
    answers: dict[int, int] = Field(
        description="Question ID mapped to selected option ID"
    )


def get_course(db, course_id):
    course = db.get(Course, course_id)

    if course is None:
        raise HTTPException(404, "Course not found")

    return course


def check_manager(course, user, permission):
    if user.role.value == "admin":
        return

    if user.role.value != "staff":
        raise HTTPException(
            status_code=403,
            detail="Staff or admin access required"
        )

    check_permission(user, permission)

    if (
        course.created_by != user.id
        and course.instructor_id != user.id
    ):
        raise HTTPException(
            status_code=403,
            detail="You cannot manage this course"
        )

def require_enrollment(db, student_id, course_id):
    enrollment = db.scalar(
        select(Enrollment).where(
            Enrollment.student_id == student_id,
            Enrollment.course_id == course_id
        )
    )

    if enrollment is None:
        raise HTTPException(
            403, "Student is not enrolled"
        )

    return enrollment


def get_student_module(db, module_id, user):
    module = db.get(Module, module_id)

    if module is None:
        raise HTTPException(404, "Module not found")

    course = get_course(db, module.course_id)

    if course.status != "published":
        raise HTTPException(
            403, "Course is not published"
        )

    require_enrollment(
        db, user.id, course.id
    )

    return module


def ensure_module_unlocked(db: Session, student_id: int, module: Module):
    earlier_ids = db.scalars(
        select(Module.id).where(
            Module.course_id == module.course_id,
            Module.position < module.position,
        )
    ).all()
    if not earlier_ids:
        return
    completed_count = db.scalar(
        select(func.count(ModuleProgress.id)).where(
            ModuleProgress.student_id == student_id,
            ModuleProgress.module_id.in_(earlier_ids),
            ModuleProgress.completed.is_(True),
        )
    ) or 0
    if completed_count < len(earlier_ids):
        raise HTTPException(409, "Complete previous modules before continuing")


def _deliver_assignment_email(
    recipient: str,
    student_name: str,
    course_title: str,
    course_url: str,
) -> None:
    try:
        send_course_assignment_email(
            recipient,
            student_name,
            course_title,
            course_url,
        )
    except (KeyError, OSError, smtplib.SMTPException) as exc:
        logger.warning("Course assignment email failed for %s: %s", recipient, exc)


@router.post(
    "/courses/{course_id}/enrollments",
    status_code=201
)
def enroll_student(
    course_id: int,
    data: EnrollmentInput,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(
        require_roles("admin", "staff")
    )
):
    course = get_course(db, course_id)
    check_manager(course, user, "assign_course")
    if course.status != "published":
        raise HTTPException(
            status_code=409,
            detail="Publish the course before enrolling students"
        )

    student = db.get(User, data.studentId)

    if (
        student is None
        or not student.is_active
        or student.role.value != "student"
    ):
        raise HTTPException(
            422, "Valid active student required"
        )

    existing = db.scalar(
        select(Enrollment).where(
            Enrollment.student_id == student.id,
            Enrollment.course_id == course_id
        )
    )

    if existing:
        return {
            "message": "Student already enrolled",
            "enrollmentId": existing.id
        }

    enrollment = Enrollment(
        student_id=student.id,
        course_id=course_id
    )

    db.add(enrollment)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            409, "Enrollment already exists"
        )

    db.refresh(enrollment)

    prefs = {**DEFAULT_USER_PREFERENCES, **(student.preferences or {})}
    if (
        prefs.get("emailNotifications")
        and prefs.get("courseNotifications")
        and os.getenv("SMTP_HOST")
    ):
        frontend_url = os.environ.get("FRONTEND_URL", "http://localhost:5173").rstrip("/")
        course_url = f"{frontend_url}/student/courses/{course.id}"
        background_tasks.add_task(
            _deliver_assignment_email,
            student.email,
            student.name,
            course.title,
            course_url,
        )

    return {
        "message": "Student enrolled successfully",
        "enrollmentId": enrollment.id
    }


@router.get("/courses/{course_id}/enrollments")
def list_enrollments(
    course_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(
        require_roles("admin", "staff")
    )
):
    course = get_course(db, course_id)
    check_manager(course, user, "view_students")

    rows = db.execute(
        select(Enrollment, User)
        .join(
            User,
            Enrollment.student_id == User.id
        )
        .where(Enrollment.course_id == course_id)
    ).all()

    progress = {}
    if has_permission(user, "view_progress"):
        total = db.scalar(select(func.count(Module.id)).where(Module.course_id == course_id))
        completed = dict(db.execute(select(ModuleProgress.student_id, func.count(ModuleProgress.id))
            .join(Module, Module.id == ModuleProgress.module_id)
            .where(Module.course_id == course_id, ModuleProgress.completed.is_(True))
            .group_by(ModuleProgress.student_id)).all())
        progress = {student.id: round(100 * completed.get(student.id, 0) / total) if total else 0
                    for _, student in rows}

    return {
        "students": [
            {
                "id": student.id,
                "name": student.name,
                "email": student.email,
                "enrollmentId": enrollment.id,
                "enrolledAt": (
                    enrollment.enrolled_at.isoformat()
                    if enrollment.enrolled_at else None
                ),
                **({"progressPercentage": progress[student.id]} if student.id in progress else {})
            }
            for enrollment, student in rows
        ]
    }


@router.delete(
    "/courses/{course_id}/enrollments/{student_id}"
)
def remove_enrollment(
    course_id: int,
    student_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(
        require_roles("admin", "staff")
    )
):
    course = get_course(db, course_id)
    check_manager(course, user, "unassign_course")

    enrollment = db.scalar(
        select(Enrollment).where(
            Enrollment.course_id == course_id,
            Enrollment.student_id == student_id
        )
    )

    if enrollment is None:
        raise HTTPException(404, "Enrollment not found")

    db.delete(enrollment)
    db.commit()

    return {"message": "Enrollment removed"}


@router.get("/students/me/courses")
def my_courses(
    db: Session = Depends(get_db),
    user: User = Depends(
        require_roles("student")
    )
):
    courses = db.scalars(
        select(Course)
        .join(
            Enrollment,
            Enrollment.course_id == Course.id
        )
        .where(
            Enrollment.student_id == user.id,
            Course.status == "published"
        )
        .order_by(Course.id.desc())
    ).all()

    return {
        "courses": [
            {
                "id": course.id,
                "title": course.title,
                "category": course.category,
                "description": course.description,
                "thumbnailUrl": course.thumbnail_url,
                "status": course.status
            }
            for course in courses
        ]
    }


@router.post("/modules/{module_id}/complete")
def complete_module(
    module_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(
        require_roles("student")
    )
):
    module = get_student_module(db, module_id, user)
    ensure_module_unlocked(db, user.id, module)

    has_quiz = db.scalar(select(QuizQuestion.id).where(
        QuizQuestion.module_id == module_id
    ).limit(1))
    if has_quiz:
        passed = db.scalar(select(QuizAttempt.id).where(
            QuizAttempt.module_id == module_id,
            QuizAttempt.student_id == user.id,
            QuizAttempt.score >= QUIZ_PASS_MARK,
        ).limit(1))
        if not passed:
            raise HTTPException(409, "Pass the module quiz before completing it")

    progress = db.scalar(
        select(ModuleProgress).where(
            ModuleProgress.student_id == user.id,
            ModuleProgress.module_id == module_id
        )
    )

    if progress is None:
        progress = ModuleProgress(
            student_id=user.id,
            module_id=module_id,
            completed=True
        )
        db.add(progress)
    else:
        progress.completed = True

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            409, "Concurrent progress update"
        )

    return {
        "message": "Module completed",
        "moduleId": module_id
    }


@router.post("/modules/{module_id}/quiz/submit")
def submit_quiz(
    module_id: int,
    data: QuizSubmission,
    db: Session = Depends(get_db),
    user: User = Depends(
        require_roles("student")
    )
):
    module = get_student_module(db, module_id, user)
    ensure_module_unlocked(db, user.id, module)

    questions = db.scalars(
        select(QuizQuestion).where(
            QuizQuestion.module_id == module_id
        )
    ).all()

    if not questions:
        raise HTTPException(
            422, "This module has no quiz"
        )

    question_ids = {q.id for q in questions}

    if set(data.answers.keys()) != question_ids:
        raise HTTPException(
            422, "Answer every question exactly once"
        )

    correct_count = 0

    for question in questions:
        selected_id = data.answers[question.id]

        selected = db.scalar(
            select(QuizOption).where(
                QuizOption.id == selected_id,
                QuizOption.question_id == question.id
            )
        )

        if selected is None:
            raise HTTPException(
                422, "Invalid answer option"
            )

        if selected.is_correct:
            correct_count += 1

    score = round(
        correct_count / len(questions) * 100,
        2
    )

    attempt = QuizAttempt(
        student_id=user.id,
        module_id=module_id,
        score=score
    )

    db.add(attempt)
    db.commit()
    db.refresh(attempt)

    return {
        "message": "Quiz submitted",
        "attemptId": attempt.id,
        "correctAnswers": correct_count,
        "totalQuestions": len(questions),
        "score": score
    }


@router.get("/courses/{course_id}/progress")
def course_progress(
    course_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(
        require_roles("student")
    )
):
    course = get_course(db, course_id)

    if course.status != "published":
        raise HTTPException(
            403, "Course is not published"
        )

    require_enrollment(db, user.id, course_id)

    modules = db.scalars(
        select(Module)
        .where(Module.course_id == course_id)
        .order_by(Module.position)
    ).all()

    completed_ids = set(
        db.scalars(
            select(ModuleProgress.module_id).where(
                ModuleProgress.student_id == user.id,
                ModuleProgress.completed.is_(True)
            )
        ).all()
    )

    module_ids = [module.id for module in modules]
    quiz_module_ids = (
        set(
            db.scalars(
                select(QuizQuestion.module_id)
                .where(QuizQuestion.module_id.in_(module_ids))
                .distinct()
            ).all()
        )
        if module_ids
        else set()
    )
    best_scores = (
        dict(
            db.execute(
                select(QuizAttempt.module_id, func.max(QuizAttempt.score))
                .where(
                    QuizAttempt.student_id == user.id,
                    QuizAttempt.module_id.in_(module_ids),
                )
                .group_by(QuizAttempt.module_id)
            ).all()
        )
        if module_ids
        else {}
    )

    completed = sum(
        module.id in completed_ids
        for module in modules
    )

    total = len(modules)

    percentage = (
        round(completed / total * 100, 2)
        if total else 0
    )

    module_rows = []
    previous_completed = True
    for module in modules:
        is_completed = module.id in completed_ids
        module_rows.append(
            {
                "id": module.id,
                "title": module.title,
                "completed": is_completed,
                "unlocked": previous_completed,
                "hasQuiz": module.id in quiz_module_ids,
                "bestScore": best_scores.get(module.id),
            }
        )
        previous_completed = is_completed

    return {
        "courseId": course_id,
        "totalModules": total,
        "completedModules": completed,
        "progressPercentage": percentage,
        "modules": module_rows,
    }
