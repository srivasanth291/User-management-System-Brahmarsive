import os
import signal
import shutil
import subprocess
import sys
import time
from contextlib import ExitStack
from pathlib import Path

import httpx
from playwright.sync_api import expect, sync_playwright

from shared.database import SessionLocal
from shared.models.user import User, UserRole
from shared.security import hash_password

ROOT = Path(__file__).resolve().parent


def test_role_dashboards_and_course_player():
    password = "browser test password"
    with SessionLocal.begin() as db:
        for role in UserRole:
            db.add(
                User(
                    name=role.value.title(),
                    email=f"web-{role.value}@example.org",
                    role=role,
                    password_hash=hash_password(password),
                    permissions=(
                        ["create_course", "edit_course", "manage_modules", "publish_course"]
                        if role == UserRole.STAFF
                        else []
                    ),
                )
            )
        db.add(
            User(
                name="Restricted Staff",
                email="web-restricted@example.org",
                role=UserRole.STAFF,
                password_hash=hash_password(password),
                permissions=[],
            )
        )

    frontend = "http://127.0.0.1:15173"
    flask = "http://127.0.0.1:15000"
    api = "http://127.0.0.1:18000"
    env = dict(os.environ, FRONTEND_URL=frontend, VITE_AUTH_API_URL=flask, VITE_API_URL=api)
    npm_bin = shutil.which("npm") or "npm"
    services = [
        ([sys.executable, "-m", "flask", "--app", "flask_app.app", "run", "--port", "15000"], ROOT, flask),
        ([sys.executable, "-m", "uvicorn", "fastapi_app.main:app", "--port", "18000"], ROOT, api),
        ([npm_bin, "run", "dev", "--", "--host", "127.0.0.1", "--port", "15173", "--strictPort"], ROOT.parent, frontend),
    ]

    def stop_process(process: subprocess.Popen):
        if process.poll() is not None:
            return
        if sys.platform == "win32":
            subprocess.run(
                ["taskkill", "/PID", str(process.pid), "/T", "/F"],
                check=False,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        else:
            os.killpg(process.pid, signal.SIGTERM)

    def find_browser() -> str | None:
        for candidate in (
            shutil.which("chromium"),
            shutil.which("chrome"),
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        ):
            if candidate and Path(candidate).exists():
                return candidate
        return None

    with ExitStack() as stack:
        for command, cwd, url in services:
            popen_kwargs = (
                {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP}
                if sys.platform == "win32"
                else {"start_new_session": True}
            )
            process = subprocess.Popen(command, cwd=cwd, env=env, **popen_kwargs)
            stack.callback(stop_process, process)
            for _ in range(100):
                if process.poll() is not None:
                    raise RuntimeError(f"Startup failed for {url}")
                try:
                    if httpx.get(url).is_success:
                        break
                except httpx.ConnectError:
                    pass
                time.sleep(0.1)
            else:
                raise RuntimeError(f"Startup timed out for {url}")
        driver = stack.enter_context(sync_playwright())
        executable = find_browser()
        browser = driver.chromium.launch(**({"executable_path": executable} if executable else {}))
        stack.callback(browser.close)

        def login_email(email, expected_role):
            page = browser.new_page()
            page.goto(frontend)
            page.get_by_label("Email").fill(email)
            page.get_by_label("Password").fill(password)
            page.get_by_role("button", name="Login").click()
            page.wait_for_url(f"**/{expected_role}/dashboard")
            return page

        def check_responsive(page):
            for width, height in [(360, 800), (768, 1024), (1280, 800)]:
                page.set_viewport_size({"width": width, "height": height})
                info = page.evaluate(
                    """() => {
                        const sw = document.documentElement.scrollWidth;
                        const iw = window.innerWidth;
                        if (sw <= iw) return null;
                        const offenders = Array.from(document.querySelectorAll('*'))
                            .map(el => ({
                                tag: el.tagName,
                                cls: el.className,
                                right: Math.round(el.getBoundingClientRect().right),
                                width: Math.round(el.getBoundingClientRect().width),
                            }))
                            .filter(x => x.right > iw)
                            .slice(0, 5);
                        return { sw, iw, offenders };
                    }"""
                )
                assert info is None, f"Horizontal overflow at {width}x{height} on {page.url}: {info}"
            page.set_viewport_size({"width": 1280, "height": 800})

        # Admin: directory, Edit Staff permissions modal (catches object-render regression), responsive
        admin = login_email("web-admin@example.org", "admin")
        check_responsive(admin)
        admin.goto(frontend + "/admin/users")
        expect(admin.get_by_text("web-student@example.org", exact=True)).to_be_visible()
        staff_row = admin.locator("tr", has_text="web-staff@example.org")
        staff_row.get_by_role("button", name="Edit").click()
        expect(admin.get_by_role("dialog")).to_be_visible()
        expect(admin.get_by_label("Create Course")).to_be_checked()
        admin.get_by_role("button", name="Cancel").click()

        # Staff with no permissions: hidden nav items & /staff/courses/create shows Access Denied
        restricted = login_email("web-restricted@example.org", "staff")
        check_responsive(restricted)
        expect(restricted.get_by_role("link", name="My Students")).to_have_count(0)
        expect(restricted.get_by_role("link", name="Course Mapping")).to_have_count(0)
        restricted.goto(frontend + "/staff/courses/create")
        expect(restricted.get_by_role("heading", name="Access Denied")).to_be_visible()
        restricted.close()

        # Staff with authoring permissions: create 2-module x 3-question course and publish
        staff = login_email("web-staff@example.org", "staff")
        check_responsive(staff)
        staff.goto(frontend + "/staff/courses/create")
        expect(staff.get_by_placeholder("Enter course title")).to_be_visible()
        staff.get_by_placeholder("Enter course title").fill("Browser lesson")
        staff.locator("select").select_option("Python")
        staff.get_by_placeholder("Enter course description").fill("Browser test")
        staff.get_by_role("button", name="Next: Module Builder").click()

        for mod_idx, mod_title in enumerate(["Introduction", "Deep Dive"]):
            if mod_idx > 0:
                staff.get_by_role("button", name="+ Add Next Module").click()
            staff.get_by_placeholder("Example: Introduction to Python").fill(mod_title)
            staff.get_by_placeholder("Example: Python Basics").fill(f"Video {mod_idx + 1}")
            staff.get_by_placeholder("https://example.com/video").fill(frontend + "/video.mp4")
            staff.get_by_placeholder("Explain the module content").fill(f"Lesson {mod_idx + 1}")
            staff.get_by_role("button", name="Next: Quiz Builder").click()
            for i in range(3):
                staff.get_by_placeholder("Enter your question").nth(i).fill(f"M{mod_idx + 1} Q{i}")
                for key in "ABC":
                    staff.get_by_placeholder(f"Enter option {key}").nth(i).fill(f"Choice {key}")
                staff.locator('input[type=radio][value=A]').nth(i).check()
            staff.get_by_role("button", name="Save Module").click()

        staff.get_by_role("button", name="Publish Course").click()
        staff.wait_for_url("**/staff/courses")

        # Admin maps course to student
        admin.goto(frontend + "/admin/course-mapping")
        admin.get_by_label("Select Student").select_option(label="Student (web-student@example.org)")
        admin.get_by_label("Select Course").select_option(label="Browser lesson")
        admin.get_by_role("button", name="Assign Course", exact=True).click()
        expect(admin.get_by_text("Course assigned successfully.").first).to_be_visible()

        # Student: sequential lock, failing quiz keeps module incomplete + shows best score, passing unlocks module 2
        student = login_email("web-student@example.org", "student")
        check_responsive(student)
        student.goto(frontend + "/student/courses")
        student.get_by_role("heading", name="Browser lesson").click()

        module2_btn = student.locator("button.student-module-item", has_text="Module 2")
        expect(module2_btn).to_be_disabled()

        # Fail Module 1 (1 right, 2 wrong -> 33.33%)
        expect(student.get_by_label("A. Choice A", exact=True)).to_have_count(3)
        student.get_by_label("A. Choice A", exact=True).nth(0).check()
        student.get_by_label("B. Choice B", exact=True).nth(1).check()
        student.get_by_label("B. Choice B", exact=True).nth(2).check()
        student.get_by_role("button", name="Submit Quiz").click()
        expect(student.get_by_text("Minimum 70% required")).to_be_visible()
        expect(student.get_by_text("Best Score: 33.33%")).to_be_visible()
        expect(module2_btn).to_be_disabled()

        # Pass Module 1 (3/3 -> 100%)
        for answer in student.get_by_label("A. Choice A", exact=True).all():
            answer.check()
        student.get_by_role("button", name="Submit Quiz").click()
        expect(student.get_by_text("50% Complete", exact=True)).to_be_visible()
        expect(student.get_by_text("Best Score: 100%")).to_be_visible()
        expect(module2_btn).to_be_enabled()

        # Move to Module 2 and pass it
        student.get_by_role("button", name="Next Module").click()
        for answer in student.get_by_label("A. Choice A", exact=True).all():
            answer.check()
        student.get_by_role("button", name="Submit Quiz").click()
        expect(student.get_by_text("100% Complete", exact=True)).to_be_visible()

        student.reload()
        expect(student.get_by_text("100% Complete", exact=True)).to_be_visible()

        # Verify logout + refresh + protected URL redirect
        student.get_by_role("button", name="Logout").click()
        student.reload()
        student.goto(frontend + "/admin/dashboard")
        expect(student.get_by_role("heading", name="SkillHub Login")).to_be_visible()
