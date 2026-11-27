from unittest.mock import patch
from shared.email_service import send_course_assignment_email, send_invitation_email


def test_invitation_message_and_tls(monkeypatch):
    settings = {"MAIL_FROM": "office@example.org", "SMTP_HOST": "mail.example.org",
                "SMTP_PORT": "587", "SMTP_USER": "test-user", "SMTP_PASSWORD": "test-only"}
    for key, value in settings.items():
        monkeypatch.setenv(key, value)
    with patch("shared.email_service.smtplib.SMTP") as smtp:
        link = "https://example.org/register?token=test"
        send_invitation_email("learner@example.org", "student", link)
        client = smtp.return_value.__enter__.return_value
        client.starttls.assert_called_once()
        client.login.assert_called_once_with("test-user", "test-only")
        message = client.send_message.call_args.args[0]
        assert message["To"] == "learner@example.org"
        assert link in message.get_content()


def test_course_assignment_message_and_tls(monkeypatch):
    settings = {"MAIL_FROM": "office@example.org", "SMTP_HOST": "mail.example.org",
                "SMTP_PORT": "587", "SMTP_USER": "test-user", "SMTP_PASSWORD": "test-only"}
    for key, value in settings.items():
        monkeypatch.setenv(key, value)
    with patch("shared.email_service.smtplib.SMTP") as smtp:
        course_url = "https://example.org/student/courses/42"
        send_course_assignment_email("learner@example.org", "Learner", "Python Basics", course_url)
        client = smtp.return_value.__enter__.return_value
        client.starttls.assert_called_once()
        message = client.send_message.call_args.args[0]
        assert message["To"] == "learner@example.org"
        assert "Python Basics" in message["Subject"]
        assert course_url in message.get_content()
