import { useRef, useState } from "react";
import { useModalAccessibility } from "./ui/useModalAccessibility";
import { notify } from "./ui/notify";
import { confirmDialog } from "./ui/confirm";
import { isHttpUrl, processThumbnailFile } from "../utils/thumbnail";

function CourseEditModal({
  course,
  staffUsers,
  canChangeInstructor = true,
  onSave,
  onClose,
}) {
  const modalRef = useRef(null);
  useModalAccessibility(true, onClose, modalRef);

  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: course.title || "",
    category: course.category || "",
    instructorId: String(course.instructorId || ""),
    description: course.description || "",
    thumbnailUrl: course.thumbnailUrl || "",
    modules: (course.modules || []).map((module) => ({
      ...module,
      quizzes: (module.quizzes || []).map((quiz) => ({
        ...quiz,
        options: { ...quiz.options },
      })),
    })),
  });

  function updateField(event) {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  function updateModule(index, field, value) {
    setForm((previous) => ({
      ...previous,
      modules: previous.modules.map((module, i) =>
        i === index ? { ...module, [field]: value } : module,
      ),
    }));
  }

  function updateQuiz(moduleIndex, quizIndex, field, value) {
    setForm((previous) => ({
      ...previous,
      modules: previous.modules.map((module, i) => {
        if (i !== moduleIndex) return module;
        return {
          ...module,
          quizzes: module.quizzes.map((quiz, j) =>
            j === quizIndex ? { ...quiz, [field]: value } : quiz,
          ),
        };
      }),
    }));
  }

  function updateOption(moduleIndex, quizIndex, option, value) {
    setForm((previous) => ({
      ...previous,
      modules: previous.modules.map((module, i) => {
        if (i !== moduleIndex) return module;
        return {
          ...module,
          quizzes: module.quizzes.map((quiz, j) =>
            j === quizIndex
              ? { ...quiz, options: { ...quiz.options, [option]: value } }
              : quiz,
          ),
        };
      }),
    }));
  }

  function addModule() {
    setForm((previous) => ({
      ...previous,
      modules: [
        ...previous.modules,
        {
          moduleTitle: "",
          videoTitle: "",
          videoUrl: "",
          blogText: "",
          quizzes: Array.from({ length: 3 }, () => ({
            question: "",
            options: { A: "", B: "", C: "" },
            correct: "A",
          })),
        },
      ],
    }));
  }

  async function removeModule(index) {
    const confirmed = await confirmDialog({
      title: "Remove Module",
      message: "Remove this module and its quiz questions?",
      confirmLabel: "Remove",
      tone: "danger",
    });
    if (!confirmed) return;

    setForm((previous) => ({
      ...previous,
      modules: previous.modules.filter((_, i) => i !== index),
    }));
  }

  async function handleImageUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    const result = await processThumbnailFile(file);
    if (result) {
      setForm((previous) => ({ ...previous, thumbnailUrl: result }));
    }
  }

  async function handleSave(event) {
    event.preventDefault();

    if (
      !form.title.trim() ||
      !form.category ||
      (canChangeInstructor && !form.instructorId) ||
      !form.description.trim()
    ) {
      notify.error("Please complete all required fields.");
      return;
    }

    if (form.modules.length === 0) {
      notify.error("A course needs at least one module.");
      return;
    }

    const selectedInstructor = staffUsers.find(
      (staff) => String(staff.id) === String(form.instructorId),
    );

    if (canChangeInstructor && !selectedInstructor) {
      notify.error("Please select a valid instructor.");
      return;
    }

    for (const module of form.modules) {
      if (
        !module.moduleTitle?.trim() ||
        !module.videoTitle?.trim() ||
        !module.videoUrl?.trim()
      ) {
        notify.error("Please complete the module title and video details.");
        return;
      }

      if (!isHttpUrl(module.videoUrl)) {
        notify.error("Module video URLs must start with http:// or https://.");
        return;
      }

      for (const quiz of module.quizzes) {
        if (
          !quiz.question?.trim() ||
          !Object.keys(quiz.options).every((option) => quiz.options?.[option]?.trim()) ||
          !Object.keys(quiz.options).includes(quiz.correct)
        ) {
          notify.error("Please complete all quiz questions and answers.");
          return;
        }
      }
    }

    setSaving(true);
    try {
      await onSave({
        ...form,
        ...(selectedInstructor
          ? { instructorId: selectedInstructor.id, instructor: selectedInstructor.name }
          : {}),
      });
    } catch (error) {
      notify.error(error?.message || "Unable to save course changes.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="course-edit-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={modalRef}
        className="course-edit-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="course-edit-title"
        tabIndex={-1}
      >
        <div className="course-edit-header">
          <h2 id="course-edit-title">Edit Course</h2>

          <button type="button" onClick={onClose} aria-label="Close edit course modal">
            ×
          </button>
        </div>

        <form onSubmit={handleSave}>
          <div className="course-edit-content">
            <div className="form-group">
              <label htmlFor="editCourseTitle">Course Title *</label>
              <input
                id="editCourseTitle"
                name="title"
                value={form.title}
                onChange={updateField}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="editCourseCategory">Category *</label>
              <select
                id="editCourseCategory"
                name="category"
                value={form.category}
                onChange={updateField}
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
              <label htmlFor="editCourseInstructor">Instructor *</label>
              <select
                id="editCourseInstructor"
                name="instructorId"
                value={form.instructorId}
                onChange={updateField}
                disabled={!canChangeInstructor}
                required={canChangeInstructor}
              >
                <option value="">Select Instructor</option>
                {staffUsers.map((staff) => (
                  <option key={staff.id} value={staff.id}>
                    {staff.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="editCourseDescription">Description *</label>
              <textarea
                id="editCourseDescription"
                name="description"
                value={form.description}
                onChange={updateField}
                rows="4"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="editCourseThumbnailUrl">Thumbnail URL</label>
              <input
                id="editCourseThumbnailUrl"
                type="url"
                value={form.thumbnailUrl.startsWith("data:") ? "" : form.thumbnailUrl}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, thumbnailUrl: event.target.value }))
                }
                placeholder="https://example.com/image.png"
              />

              <label htmlFor="editCourseThumbnailFile">Or Upload JPG / PNG</label>
              <input
                id="editCourseThumbnailFile"
                type="file"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                onChange={handleImageUpload}
              />

              {form.thumbnailUrl && (
                <img
                  className="course-edit-thumbnail"
                  src={form.thumbnailUrl}
                  alt="Course thumbnail"
                />
              )}
            </div>

            <h3>Course Modules</h3>

            {form.modules.map((module, moduleIndex) => (
              <div className="course-edit-module" key={module.id ?? `new-${moduleIndex}`}>
                <div className="course-edit-module-title">
                  <h4>Module {moduleIndex + 1}</h4>

                  <button
                    type="button"
                    className="course-edit-remove"
                    onClick={() => removeModule(moduleIndex)}
                  >
                    Remove Module
                  </button>
                </div>

                {[
                  ["moduleTitle", "Module Title"],
                  ["videoTitle", "Video Title"],
                  ["videoUrl", "Video URL"],
                ].map(([field, label]) => {
                  const fieldId = `edit-mod-${moduleIndex}-${field}`;
                  return (
                    <div className="form-group" key={field}>
                      <label htmlFor={fieldId}>{label}</label>
                      <input
                        id={fieldId}
                        type={field === "videoUrl" ? "url" : "text"}
                        value={module[field] || ""}
                        onChange={(event) =>
                          updateModule(moduleIndex, field, event.target.value)
                        }
                        required
                      />
                    </div>
                  );
                })}

                <div className="form-group">
                  <label htmlFor={`edit-mod-${moduleIndex}-blogText`}>
                    Module Explanation
                  </label>
                  <textarea
                    id={`edit-mod-${moduleIndex}-blogText`}
                    rows="4"
                    value={module.blogText || ""}
                    onChange={(event) =>
                      updateModule(moduleIndex, "blogText", event.target.value)
                    }
                  />
                </div>

                <h4>Quiz Questions</h4>

                {module.quizzes.map((quiz, quizIndex) => (
                  <div className="course-edit-quiz" key={quiz.id ?? quizIndex}>
                    <div className="form-group">
                      <label htmlFor={`edit-mod-${moduleIndex}-q-${quizIndex}`}>
                        Question {quizIndex + 1}
                      </label>
                      <input
                        id={`edit-mod-${moduleIndex}-q-${quizIndex}`}
                        value={quiz.question || ""}
                        onChange={(event) =>
                          updateQuiz(moduleIndex, quizIndex, "question", event.target.value)
                        }
                        required
                      />
                    </div>

                    {Object.keys(quiz.options).map((option) => (
                      <div className="form-group" key={option}>
                        <label htmlFor={`edit-mod-${moduleIndex}-q-${quizIndex}-opt-${option}`}>
                          Option {option}
                        </label>
                        <input
                          id={`edit-mod-${moduleIndex}-q-${quizIndex}-opt-${option}`}
                          value={quiz.options?.[option] || ""}
                          onChange={(event) =>
                            updateOption(
                              moduleIndex,
                              quizIndex,
                              option,
                              event.target.value,
                            )
                          }
                          required
                        />
                      </div>
                    ))}

                    <div className="form-group">
                      <label htmlFor={`edit-mod-${moduleIndex}-q-${quizIndex}-correct`}>
                        Correct Answer
                      </label>
                      <select
                        id={`edit-mod-${moduleIndex}-q-${quizIndex}-correct`}
                        value={quiz.correct || "A"}
                        onChange={(event) =>
                          updateQuiz(moduleIndex, quizIndex, "correct", event.target.value)
                        }
                      >
                        {Object.keys(quiz.options).map((key) => (
                          <option key={key} value={key}>
                            Option {key}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            ))}

            <button type="button" className="course-edit-add" onClick={addModule}>
              + Add Module
            </button>
          </div>

          <div className="course-edit-footer">
            <button type="button" className="cancel-btn" onClick={onClose}>
              Cancel
            </button>

            <button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default CourseEditModal;
