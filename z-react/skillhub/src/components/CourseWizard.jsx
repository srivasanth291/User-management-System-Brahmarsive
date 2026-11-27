import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAppDispatch } from "../store/hooks";
import { addCourse } from "../store/slices/coursesSlice";
import ModuleBuilder from "./ModuleBuilder";
import QuizBuilder from "./QuizzBuilder";
import { notify } from "./ui/notify";
import { confirmDialog } from "./ui/confirm";
import { hasPermission } from "../utils/permissions";
import { processThumbnailFile } from "../utils/thumbnail";
import {
  emptyCourseForm,
  getCourseDraftKey,
  hasDraftContent,
  readCourseDraft,
} from "../utils/courseDraft";

export default function CourseWizard({
  role,
  currentUser,
  staffUsers = [],
  backPath,
  onPublished,
}) {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const isAdmin = role === "admin";
  const canCreate = isAdmin || hasPermission(currentUser, "create_course");
  const canPublish = isAdmin || hasPermission(currentUser, "publish_course");

  const draftKey = getCourseDraftKey(role, currentUser?.id);
  const [savedDraft] = useState(() => readCourseDraft(draftKey));

  const [step, setStep] = useState(savedDraft?.step || 1);
  const [courseForm, setCourseForm] = useState(
    savedDraft?.courseForm || { ...emptyCourseForm },
  );
  const [modules, setModules] = useState(savedDraft?.modules || []);
  const [moduleData, setModuleData] = useState(savedDraft?.moduleData || null);
  const [quizData, setQuizData] = useState(savedDraft?.quizData || null);
  const [submitting, setSubmitting] = useState(false);
  const [thumbnailMode, setThumbnailMode] = useState(
    savedDraft?.courseForm?.thumbnailUrl?.startsWith("data:image/") ? "upload" : "url",
  );

  const hasDraft = hasDraftContent({ courseForm, modules, moduleData, quizData });

  useEffect(() => {
    if (!canCreate) return;
    try {
      if (!hasDraft) {
        localStorage.removeItem(draftKey);
        return;
      }
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          courseForm,
          modules,
          moduleData,
          quizData,
          step,
          updatedAt: new Date().toISOString(),
        }),
      );
    } catch (error) {
      console.error("Draft saving failed:", error);
    }
  }, [canCreate, draftKey, hasDraft, courseForm, modules, moduleData, quizData, step]);

  if (!canCreate) {
    return (
      <div className="admin-courses">
        <div className="courses-toolbar">
          <h2>Access Denied</h2>
          <button type="button" onClick={() => navigate(backPath)}>
            Back to Courses
          </button>
        </div>
        <div className="courses-empty">
          You do not have Create Course permission. Please contact your Admin.
        </div>
      </div>
    );
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setCourseForm((previous) => ({ ...previous, [name]: value }));
  }

  function changeThumbnailMode(mode) {
    setThumbnailMode(mode);
    setCourseForm((previous) => ({ ...previous, thumbnailUrl: "" }));
  }

  async function handleThumbnailUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    const compressed = await processThumbnailFile(file);
    if (compressed) {
      setCourseForm((previous) => ({ ...previous, thumbnailUrl: compressed }));
    }
  }

  function handleCourseSubmit(event) {
    event.preventDefault();
    if (
      !courseForm.title.trim() ||
      !courseForm.category ||
      (isAdmin && !courseForm.instructorId) ||
      !courseForm.description.trim()
    ) {
      notify.error("Please fill all required fields.");
      return;
    }
    setStep(2);
  }

  function handleModuleSave(module) {
    setModuleData(module);
    setStep(3);
  }

  function handleQuizSave(quizzes) {
    if (!moduleData) {
      notify.error("Please complete module details first.");
      return;
    }
    if (!Array.isArray(quizzes) || quizzes.length !== 3) {
      notify.error("Each module must have 3 quiz questions.");
      return;
    }
    setModules((previous) => [...previous, { ...moduleData, quizzes }]);
    setModuleData(null);
    setQuizData(null);
    setStep(4);
  }

  async function handleSaveCourse(targetStatus) {
    if (!courseForm.title.trim() || !courseForm.category || !courseForm.description.trim()) {
      notify.error("Please complete course details.");
      setStep(1);
      return;
    }

    if (targetStatus === "published" && modules.length === 0) {
      notify.error("Please add at least one module before publishing.");
      return;
    }

    let instructorId = currentUser.id;
    let instructorName = currentUser.name;

    if (isAdmin) {
      const selectedInstructor = staffUsers.find(
        (staff) => String(staff.id) === String(courseForm.instructorId),
      );
      if (!selectedInstructor) {
        notify.error("Please select an active staff instructor.");
        setStep(1);
        return;
      }
      instructorId = selectedInstructor.id;
      instructorName = selectedInstructor.name;
    }

    const incompleteModule =
      moduleData &&
      Object.values(moduleData).some((value) => String(value ?? "").trim() !== "");

    if (incompleteModule || quizData !== null) {
      const confirmed = await confirmDialog({
        title: "Unfinished Module",
        message: "You have an unfinished module. Save only the completed modules?",
        confirmLabel: "Continue",
      });
      if (!confirmed) return;
    }

    setSubmitting(true);
    try {
      await dispatch(
        addCourse({
          title: courseForm.title.trim(),
          category: courseForm.category,
          instructorId,
          instructor: instructorName,
          createdBy: currentUser.id,
          thumbnailUrl: courseForm.thumbnailUrl.trim(),
          description: courseForm.description.trim(),
          status: targetStatus,
          modules,
        }),
      ).unwrap();

      localStorage.removeItem(draftKey);
      setCourseForm({ ...emptyCourseForm });
      setModules([]);
      setModuleData(null);
      setQuizData(null);
      setStep(1);

      onPublished?.(targetStatus);
      navigate(backPath);
      notify.success(
        targetStatus === "published"
          ? "Course published successfully!"
          : "Course saved as draft!",
      );
    } catch (error) {
      notify.error(error?.message || "Unable to save course.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="admin-courses">
      {step === 1 && (
        <>
          <div className="courses-toolbar">
            <h2>{isAdmin ? "Create New Course" : "Create Course"}</h2>
            <button type="button" onClick={() => navigate(backPath)}>
              Back to Courses
            </button>
          </div>

          <form className="course-form" onSubmit={handleCourseSubmit}>
            <div className="form-group">
              <label htmlFor="wizardCourseTitle">Course Title *</label>
              <input
                id="wizardCourseTitle"
                type="text"
                name="title"
                value={courseForm.title}
                onChange={handleChange}
                placeholder="Enter course title"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="wizardCourseCategory">Category *</label>
              <select
                id="wizardCourseCategory"
                name="category"
                value={courseForm.category}
                onChange={handleChange}
                required
              >
                <option value="">Select Category</option>
                <option value="Web Development">Web Development</option>
                <option value="Python">Python</option>
                <option value="UI/UX">UI/UX</option>
                <option value="Computer Basics">Computer Basics</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="wizardCourseInstructor">
                {isAdmin ? "Instructor *" : "Instructor"}
              </label>
              {isAdmin ? (
                <select
                  id="wizardCourseInstructor"
                  name="instructorId"
                  value={courseForm.instructorId}
                  onChange={handleChange}
                  required
                >
                  <option value="">Select Instructor</option>
                  {staffUsers.map((staff) => (
                    <option key={staff.id} value={staff.id}>
                      {staff.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="wizardCourseInstructor"
                  value={currentUser?.name || ""}
                  readOnly
                />
              )}
            </div>

            <div className="form-group">
              <label htmlFor="wizardThumbnailInput">Course Thumbnail</label>
              <div className="thumbnail-options">
                <button
                  type="button"
                  className={thumbnailMode === "url" ? "selected" : ""}
                  onClick={() => changeThumbnailMode("url")}
                >
                  Image URL
                </button>
                <button
                  type="button"
                  className={thumbnailMode === "upload" ? "selected" : ""}
                  onClick={() => changeThumbnailMode("upload")}
                >
                  Upload Image
                </button>
              </div>

              {thumbnailMode === "url" ? (
                <input
                  id="wizardThumbnailInput"
                  type="url"
                  name="thumbnailUrl"
                  value={courseForm.thumbnailUrl}
                  onChange={handleChange}
                  placeholder="https://example.com/course-image.jpg"
                />
              ) : (
                <input
                  id="wizardThumbnailInput"
                  type="file"
                  accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                  onChange={handleThumbnailUpload}
                />
              )}

              {courseForm.thumbnailUrl && (
                <div className="thumbnail-preview">
                  <p>Thumbnail Preview</p>
                  <img
                    src={courseForm.thumbnailUrl}
                    alt="Course thumbnail preview"
                  />
                </div>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="wizardCourseDescription">Description *</label>
              <textarea
                id="wizardCourseDescription"
                name="description"
                value={courseForm.description}
                onChange={handleChange}
                rows="5"
                placeholder="Enter course description"
                required
              />
            </div>

            <p className="course-draft-note">
              Your course is automatically saved as a local draft for your account.
            </p>

            <div className="course-form-actions">
              <button
                type="button"
                className="cancel-btn"
                onClick={() => navigate(backPath)}
              >
                Back to Courses
              </button>
              <button type="submit">Next: Module Builder →</button>
            </div>
          </form>
        </>
      )}

      {step === 2 && (
        <ModuleBuilder
          key={modules.length}
          initialModule={moduleData}
          onDraftChange={setModuleData}
          onSave={handleModuleSave}
          onBack={() => setStep(modules.length > 0 ? 4 : 1)}
        />
      )}

      {step === 3 && (
        <QuizBuilder
          initialQuizzes={quizData}
          onDraftChange={setQuizData}
          onSave={handleQuizSave}
          onBack={() => setStep(2)}
        />
      )}

      {step === 4 && (
        <div className="module-summary">
          <div className="courses-toolbar">
            <h2>Course Draft</h2>
            <button type="button" onClick={() => navigate(backPath)}>
              Back to Courses
            </button>
          </div>

          <p>
            Course: <strong>{courseForm.title}</strong>
          </p>
          <p>Total Modules: {modules.length}</p>

          <div className="saved-modules">
            {modules.map((module, index) => (
              <div className="saved-module-card" key={index}>
                <h3>
                  Module {index + 1}: {module.moduleTitle}
                </h3>
                <p>Video: {module.videoTitle}</p>
                <p>Quiz Questions: {module.quizzes?.length || 0}</p>
              </div>
            ))}
          </div>

          <div className="course-form-actions">
            <button type="button" onClick={() => setStep(1)} disabled={submitting}>
              Edit Course Details
            </button>
            <button type="button" onClick={() => setStep(2)} disabled={submitting}>
              + Add Next Module
            </button>
            <button
              type="button"
              className="cancel-btn"
              onClick={() => handleSaveCourse("draft")}
              disabled={submitting}
            >
              Save as Draft
            </button>
            {canPublish && (
              <button
                type="button"
                onClick={() => handleSaveCourse("published")}
                disabled={submitting}
              >
                {submitting ? "Publishing..." : "Publish Course"}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
