import os
import smtplib
import ssl

from pathlib import Path
from email.message import EmailMessage
from dotenv import load_dotenv

load_dotenv(
    Path(__file__).resolve().parent.parent / ".env"
)


def _send_email(recipient: str, subject: str, body: str) -> None:
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = os.environ["MAIL_FROM"]
    message["To"] = recipient
    message.set_content(body)

    with smtplib.SMTP(
        os.environ["SMTP_HOST"],
        int(os.getenv("SMTP_PORT", "587")),
        timeout=20
    ) as server:
        server.starttls(context=ssl.create_default_context())
        server.login(
            os.environ["SMTP_USER"],
            os.environ["SMTP_PASSWORD"]
        )
        server.send_message(message)


def send_invitation_email(
    recipient: str,
    role: str,
    registration_link: str
):
    _send_email(
        recipient=recipient,
        subject="SkillHub - Registration Invitation",
        body=(
            f"""Welcome to SkillHub!

You have been invited to join SkillHub as {role}.

Click the following link to register:

{registration_link}

This invitation expires in 24 hours.
The link can only be used once.

If you did not expect this invitation,
you can ignore this email.

SkillHub Team
"""
        ),
    )


def send_course_assignment_email(
    recipient: str,
    student_name: str,
    course_title: str,
    course_url: str,
):
    _send_email(
        recipient=recipient,
        subject=f"SkillHub - New Course Assigned: {course_title}",
        body=(
            f"""Hello {student_name},

You have been assigned to the course "{course_title}" on SkillHub.

Open your course here:
{course_url}

SkillHub Team
"""
        ),
    )
