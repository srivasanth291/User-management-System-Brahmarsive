import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { useUsers } from "../context/useUsers";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { fetchCourses, updateCourse } from "../store/slices/coursesSlice";
import CourseViewModal from "../components/CourseViewModal";
import CourseEditModal from "../components/CourseEditModal";
import {
  getCourseDraftKey,
  hasDraftContent,
  readCourseDraft,
} from "../utils/courseDraft";
import { hasPermission } from "../utils/permissions";
import { notify } from "../components/ui/notify";
import { confirmDialog } from "../components/ui/confirm";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/DataState";
import PaginationBar from "../components/ui/PaginationBar";
import "./AdminCourses.css";
import "./StaffCourses.css";

const PAGE_SIZE = 12;

function StaffCourses() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { users } = useUsers();
  const { items: courses, loading, error } = useAppSelector((state) => state.courses);
  const dispatch = useAppDispatch();

  const [search, setSearch] = useState("");
  const [courseTab, setCourseTab] = useState("All");
  const [page, setPage] = useState(1);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [editingCourse, setEditingCourse] = useState(null);

  const staffId = String(currentUser?.id ?? "");
  const staff = users.find((user) => String(user.id) === staffId);

  const isActiveStaff = currentUser?.role === "staff";
  const canCreate = isActiveStaff && hasPermission(currentUser, "create_course");
  const canEdit = isActiveStaff && hasPermission(currentUser, "edit_course");
  const canPublish = isActiveStaff && hasPermission(currentUser, "publish_course");

  function isOwnCourse(course) {
    return isActiveStaff && String(course.createdBy ?? "") === staffId;
  }

  const myCourses = courses.filter(
    (course) =>
      String(course.createdBy ?? "") === staffId ||
      String(course.instructorId ?? "") === staffId,
  );

  let draft = null;
  if (canCreate) {
    const draftKey = getCourseDraftKey("staff", staffId);
    const parsed = readCourseDraft(draftKey);
    if (hasDraftContent(parsed)) {
      draft = {
        id: `staff-draft-${staffId}`,
        title: parsed.courseForm?.title?.trim() || "Untitled Course",
        category: parsed.courseForm?.category || "Uncategorized",
        thumbnailUrl: parsed.courseForm?.thumbnailUrl || "",
        instructor: staff?.name || currentUser?.name,
        modules: parsed.modules || [],
        isDraft: true,
      };
    }
  }

  const allCourses = [
    ...myCourses.map((course) => ({
      ...course,
      isDraft: String(course.status || "").toLowerCase() === "draft",
    })),
    ...(draft ? [draft] : []),
  ];

  const filteredCourses = allCourses.filter((course) => {
    const createdByMe = isOwnCourse(course);
    const matchesTab =
      courseTab === "All" ||
      (courseTab === "Created" && !course.isDraft && createdByMe) ||
      (courseTab === "Assigned" && !course.isDraft && !createdByMe) ||
      (courseTab === "Draft" && course.isDraft);
    const keyword = search.trim().toLowerCase();
    const matchesSearch =
      keyword.length < 3 ||
      (course.title || "").toLowerCase().includes(keyword);
    return matchesTab && matchesSearch;
  });

  const totalPages = Math.max(1, Math.ceil(filteredCourses.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedCourses = filteredCourses.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  function handleCreateCourse() {
    if (!canCreate) {
      notify.error("You do not have permission to create courses.");
      return;
    }
    navigate("/staff/courses/create");
  }

  async function handleEditCourse(updatedData) {
    if (!editingCourse) return;
    const originalCourse = courses.find(
      (course) => String(course.id) === String(editingCourse.id),
    );

    if (!originalCourse || !isOwnCourse(originalCourse)) {
      notify.error("You can only edit courses created by you.");
      setEditingCourse(null);
      return;
    }

    await dispatch(
      updateCourse({
        id: originalCourse.id,
        changes: {
          ...updatedData,
          instructorId: originalCourse.instructorId,
          instructor: originalCourse.instructor,
          createdBy: originalCourse.createdBy,
        },
      }),
    ).unwrap();
    setEditingCourse(null);
    notify.success("Course updated successfully!");
  }

  async function handleMoveToDraft(course) {
    const originalCourse = courses.find(
      (item) => String(item.id) === String(course.id),
    );
    if (!originalCourse || !isOwnCourse(originalCourse)) {
      notify.error("You can only manage courses created by you.");
      return;
    }

    const confirmed = await confirmDialog({
      title: "Move Course to Draft",
      message: `Move "${course.title}" to Draft?`,
      confirmLabel: "Move to Draft",
    });
    if (!confirmed) return;

    try {
      await dispatch(
        updateCourse({
          id: originalCourse.id,
          changes: { status: "draft" },
        }),
      ).unwrap();
      setSelectedCourse(null);
      setEditingCourse(null);
      setCourseTab("Draft");
      notify.success("Course moved to Draft successfully!");
    } catch (err) {
      notify.error(err?.message || "Unable to move course to Draft.");
    }
  }

  async function handlePublishCourse(course) {
    if (!isOwnCourse(course)) {
      notify.error("Only the course creator can publish this course.");
      return;
    }

    const confirmed = await confirmDialog({
      title: "Publish Course",
      message: `Publish "${course.title}"?`,
      confirmLabel: "Publish",
    });
    if (!confirmed) return;

    try {
      await dispatch(
        updateCourse({
          id: course.id,
          changes: { status: "published" },
        }),
      ).unwrap();
      setCourseTab("Created");
      notify.success("Course published successfully!");
    } catch (err) {
      notify.error(err?.message || "Unable to publish course.");
    }
  }

  const editInstructor = editingCourse
    ? users.find((user) => String(user.id) === String(editingCourse.instructorId))
    : null;

  return (
    <div className="staff-courses-page admin-courses">
      <div className="courses-toolbar">
        <div className="course-status-tabs" role="tablist" aria-label="Course view">
          {["All", "Created", "Assigned", "Draft"].map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={courseTab === tab}
              className={courseTab === tab ? "active" : ""}
              onClick={() => {
                setCourseTab(tab);
                setPage(1);
              }}
            >
              {tab}
            </button>
          ))}
        </div>

        {canCreate && (
          <button type="button" onClick={handleCreateCourse}>
            + Create Course
          </button>
        )}
      </div>

      <div className="courses-filters">
        <input
          type="search"
          aria-label="Search courses"
          placeholder="Search courses..."
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
      </div>

      {search.trim().length > 0 && search.trim().length < 3 && (
        <p className="courses-search-hint">Enter at least 3 characters to search.</p>
      )}

      {loading && courses.length === 0 ? (
        <LoadingState label="Loading courses..." />
      ) : error && courses.length === 0 ? (
        <ErrorState message={error} onRetry={() => dispatch(fetchCourses())} />
      ) : pagedCourses.length > 0 ? (
        <>
          <div className="courses-grid">
            {pagedCourses.map((course) => (
              <div className="course-item" key={course.id}>
                {course.thumbnailUrl ? (
                  <img src={course.thumbnailUrl} alt={course.title} />
                ) : (
                  <div className="course-image-placeholder">📚</div>
                )}

                <div className="course-details">
                  {course.isDraft && <span className="course-draft-badge">Draft</span>}

                  <h3>{course.title}</h3>
                  <p>{course.category}</p>

                  <span>
                    Instructor:{" "}
                    {users.find((user) => String(user.id) === String(course.instructorId))
                      ?.name ||
                      course.instructor ||
                      "Not assigned"}
                  </span>

                  <p>Modules: {course.modules?.length || 0}</p>

                  {course.isDraft ? (
                    <div className="course-card-actions">
                      {String(course.id).startsWith("staff-draft-") ? (
                        <button type="button" onClick={handleCreateCourse}>
                          Resume Editing
                        </button>
                      ) : (
                        <>
                          <button type="button" onClick={() => setSelectedCourse(course)}>
                            View
                          </button>

                          {isOwnCourse(course) && canEdit && (
                            <button
                              type="button"
                              onClick={() => setEditingCourse(course)}
                            >
                              Edit Course
                            </button>
                          )}

                          {isOwnCourse(course) && canPublish && (
                            <button
                              type="button"
                              onClick={() => handlePublishCourse(course)}
                            >
                              Publish
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="course-card-actions">
                      <button type="button" onClick={() => setSelectedCourse(course)}>
                        View
                      </button>

                      {isOwnCourse(course) && canEdit && (
                        <button
                          type="button"
                          className="staff-edit-course-btn"
                          onClick={() => setEditingCourse(course)}
                        >
                          Edit
                        </button>
                      )}

                      {isOwnCourse(course) && canPublish && (
                        <button
                          type="button"
                          className="delete-course-btn"
                          onClick={() => handleMoveToDraft(course)}
                        >
                          Move to Draft
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <PaginationBar
            page={currentPage}
            totalPages={totalPages}
            totalItems={filteredCourses.length}
            onPageChange={setPage}
            label="Staff course list pagination"
          />
        </>
      ) : (
        <EmptyState
          title={courseTab === "Draft" ? "No draft courses available" : "No matching courses found"}
          description="Try clearing your search or create a course if you have permission."
        />
      )}

      {selectedCourse && (
        <CourseViewModal
          course={selectedCourse}
          onClose={() => setSelectedCourse(null)}
        />
      )}

      {editingCourse && isOwnCourse(editingCourse) && canEdit && (
        <CourseEditModal
          course={editingCourse}
          staffUsers={editInstructor ? [editInstructor] : []}
          canChangeInstructor={false}
          onSave={handleEditCourse}
          onClose={() => setEditingCourse(null)}
        />
      )}
    </div>
  );
}

export default StaffCourses;
