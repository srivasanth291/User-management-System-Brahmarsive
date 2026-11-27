import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { useUsers } from "../context/useUsers";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  deleteCourse,
  fetchCourses,
  updateCourse,
} from "../store/slices/coursesSlice";
import CourseViewModal from "../components/CourseViewModal";
import CourseEditModal from "../components/CourseEditModal";
import CourseWizard from "../components/CourseWizard";
import {
  getCourseDraftKey,
  hasDraftContent,
  readCourseDraft,
} from "../utils/courseDraft";
import { notify } from "../components/ui/notify";
import { confirmDialog } from "../components/ui/confirm";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/DataState";
import PaginationBar from "../components/ui/PaginationBar";
import "./AdminCourses.css";

const PAGE_SIZE = 12;

function AdminCourses() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { currentUser } = useAuth();
  const { items: courses, loading, error } = useAppSelector((state) => state.courses);
  const dispatch = useAppDispatch();
  const { users } = useUsers();

  const showCreateForm = searchParams.get("create") === "true";

  const [courseTab, setCourseTab] = useState("All");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [editingCourse, setEditingCourse] = useState(null);

  const staffUsers = users.filter((user) => {
    const role = (user.role || "").toLowerCase();
    const status = (user.status || "Active").toLowerCase();
    return role === "staff" && status === "active";
  });

  if (showCreateForm) {
    return (
      <CourseWizard
        role="admin"
        currentUser={currentUser}
        staffUsers={staffUsers}
        backPath="/admin/courses"
        onPublished={(status) => setCourseTab(status === "draft" ? "Draft" : "Published")}
      />
    );
  }

  const draftKey = getCourseDraftKey("admin", currentUser?.id);
  const savedDraft = readCourseDraft(draftKey);
  const draftCourse = hasDraftContent(savedDraft)
    ? {
        id: "current-draft",
        title: savedDraft.courseForm.title.trim() || "Untitled Course",
        category: savedDraft.courseForm.category || "Uncategorized",
        instructorId: savedDraft.courseForm.instructorId,
        instructor:
          staffUsers.find(
            (staff) => String(staff.id) === String(savedDraft.courseForm.instructorId),
          )?.name || "Not assigned",
        thumbnailUrl: savedDraft.courseForm.thumbnailUrl,
        modules: savedDraft.modules,
        isDraft: true,
      }
    : null;

  const allCourses = [
    ...courses.map((course) => ({
      ...course,
      isDraft: String(course.status || "").toLowerCase() === "draft",
    })),
    ...(draftCourse ? [draftCourse] : []),
  ];

  const categories = [
    ...new Set(allCourses.map((course) => course.category).filter(Boolean)),
  ];

  const filteredCourses = allCourses.filter((course) => {
    const keyword = search.trim().toLowerCase();
    const title = (course.title || "").toLowerCase();
    const matchesTab =
      courseTab === "All" ||
      (courseTab === "Published" && !course.isDraft) ||
      (courseTab === "Draft" && course.isDraft);
    const matchesSearch = keyword.length < 3 || title.includes(keyword);
    const matchesCategory = categoryFilter === "All" || course.category === categoryFilter;
    return matchesTab && matchesSearch && matchesCategory;
  });

  const totalPages = Math.max(1, Math.ceil(filteredCourses.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedCourses = filteredCourses.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  async function handleEditCourse(updatedCourse) {
    if (!editingCourse) return;
    await dispatch(updateCourse({ id: editingCourse.id, updatedCourse })).unwrap();
    setEditingCourse(null);
    notify.success("Course updated successfully!");
  }

  async function handleMoveToDraft(course) {
    const confirmed = await confirmDialog({
      title: "Move Course to Draft",
      message: `Move "${course.title}" back to Draft? Students will no longer see it until published again.`,
      confirmLabel: "Move to Draft",
    });
    if (!confirmed) return;

    try {
      await dispatch(
        updateCourse({ id: course.id, updatedCourse: { status: "draft" } }),
      ).unwrap();
      setCourseTab("Draft");
      notify.success("Course moved to Draft successfully!");
    } catch (err) {
      notify.error(err?.message || "Failed to move course to Draft.");
    }
  }

  async function handlePublishDraft(course) {
    const confirmed = await confirmDialog({
      title: "Publish Course",
      message: `Publish "${course.title}" so assigned students can access it?`,
      confirmLabel: "Publish",
    });
    if (!confirmed) return;

    try {
      await dispatch(
        updateCourse({ id: course.id, updatedCourse: { status: "published" } }),
      ).unwrap();
      setCourseTab("Published");
      notify.success("Course published successfully!");
    } catch (err) {
      notify.error(err?.message || "Failed to publish course.");
    }
  }

  async function handleHardDelete(course) {
    const confirmed = await confirmDialog({
      title: "Delete Course Permanently",
      message: `Permanently delete "${course.title}" along with its modules, enrollments, and progress? This cannot be undone.`,
      confirmLabel: "Delete Permanently",
      tone: "danger",
    });
    if (!confirmed) return;

    try {
      await dispatch(deleteCourse(course.id)).unwrap();
      notify.success("Course deleted permanently.");
    } catch (err) {
      notify.error(err?.message || "Failed to delete course.");
    }
  }

  return (
    <div className="admin-courses">
      <div className="courses-toolbar">
        <div className="course-status-tabs" role="tablist" aria-label="Course status">
          {["All", "Published", "Draft"].map((tab) => (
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

        <button type="button" onClick={() => navigate("/admin/courses?create=true")}>
          + Create Course
        </button>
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

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(event) => {
            setCategoryFilter(event.target.value);
            setPage(1);
          }}
        >
          <option value="All">All Categories</option>
          {categories.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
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
                    {staffUsers.find(
                      (staff) => String(staff.id) === String(course.instructorId),
                    )?.name ||
                      course.instructor ||
                      "Not assigned"}
                  </span>

                  {!course.isDraft ? (
                    <div className="course-card-actions">
                      <button type="button" onClick={() => setSelectedCourse(course)}>
                        View
                      </button>
                      <button type="button" onClick={() => setEditingCourse(course)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="draft-course-btn"
                        onClick={() => handleMoveToDraft(course)}
                      >
                        Move to Draft
                      </button>
                      <button
                        type="button"
                        className="delete-course-btn"
                        onClick={() => handleHardDelete(course)}
                      >
                        Delete
                      </button>
                    </div>
                  ) : (
                    <div className="course-card-actions">
                      {course.id === "current-draft" ? (
                        <button
                          type="button"
                          onClick={() => navigate("/admin/courses?create=true")}
                        >
                          Resume Editing
                        </button>
                      ) : (
                        <>
                          <button type="button" onClick={() => setSelectedCourse(course)}>
                            View
                          </button>
                          <button type="button" onClick={() => setEditingCourse(course)}>
                            Edit Course
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePublishDraft(course)}
                          >
                            Publish
                          </button>
                          <button
                            type="button"
                            className="delete-course-btn"
                            onClick={() => handleHardDelete(course)}
                          >
                            Delete
                          </button>
                        </>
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
            label="Course list pagination"
          />
        </>
      ) : (
        <EmptyState
          title={courseTab === "Draft" ? "No draft courses available" : "No matching courses found"}
          description="Try clearing your filters or create a new course."
        />
      )}

      {selectedCourse && (
        <CourseViewModal
          course={selectedCourse}
          onClose={() => setSelectedCourse(null)}
        />
      )}

      {editingCourse && (
        <CourseEditModal
          course={editingCourse}
          staffUsers={staffUsers}
          canChangeInstructor
          onSave={handleEditCourse}
          onClose={() => setEditingCourse(null)}
        />
      )}
    </div>
  );
}

export default AdminCourses;
