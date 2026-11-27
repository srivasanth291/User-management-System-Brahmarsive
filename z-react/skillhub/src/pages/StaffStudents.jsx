import { useRef, useState } from "react";
import { useAuth } from "../context/useAuth";
import { useUsers } from "../context/useUsers";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { fetchCourses } from "../store/slices/coursesSlice";
import { useCourseMappings } from "../context/useCourseMappings";
import { hasPermission } from "../utils/permissions";
import { notify } from "../components/ui/notify";
import { useModalAccessibility } from "../components/ui/useModalAccessibility";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/DataState";
import PaginationBar from "../components/ui/PaginationBar";
import "./StaffStudents.css";

const PAGE_SIZE = 10;

function StaffStudents() {
  const { currentUser } = useAuth();
  const dispatch = useAppDispatch();
  const { users, loading: usersLoading, error: usersError, refreshUsers, inviteUser } = useUsers();
  const { items: courses, loading: coursesLoading, error: coursesError } = useAppSelector(
    (state) => state.courses,
  );
  const { mappings, loading: mappingsLoading, error: mappingsError, refreshMappings } =
    useCourseMappings();

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const modalRef = useRef(null);
  useModalAccessibility(showModal, () => setShowModal(false), modalRef);

  const staffId = String(currentUser?.id ?? "");
  const canViewStudents = hasPermission(currentUser, "view_students");
  const canAddStudent = hasPermission(currentUser, "add_student");

  if (!canViewStudents) {
    return (
      <div className="staff-students-page">
        <div className="staff-students-header">
          <div>
            <h2>Access Denied</h2>
            <p>You do not have permission to view students. Please contact your Admin.</p>
          </div>
        </div>
      </div>
    );
  }

  const myCourses = courses.filter(
    (course) =>
      String(course.createdBy ?? "") === staffId ||
      String(course.instructorId ?? "") === staffId,
  );

  const myCourseIds = new Set(myCourses.map((course) => String(course.id)));
  const myMappings = mappings.filter((mapping) =>
    myCourseIds.has(String(mapping.courseId)),
  );
  const assignedStudentIds = new Set(
    myMappings.map((mapping) => String(mapping.studentId)),
  );

  const myStudents = users.filter((user) => {
    const isStudent = (user.role || "").toLowerCase() === "student";
    const isAssigned = assignedStudentIds.has(String(user.id));
    const invitedByMe =
      String(user.invitedById ?? user.invitedBy ?? "") === staffId;
    return isStudent && (isAssigned || invitedByMe);
  });

  const filteredStudents = myStudents.filter((student) => {
    const keyword = search.trim().toLowerCase();
    if (keyword.length < 3) return true;
    return (
      (student.name || "").toLowerCase().includes(keyword) ||
      (student.email || "").toLowerCase().includes(keyword)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedStudents = filteredStudents.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  function getAssignedCourses(studentId) {
    const courseIds = new Set(
      myMappings
        .filter((mapping) => String(mapping.studentId) === String(studentId))
        .map((mapping) => String(mapping.courseId)),
    );
    return myCourses.filter((course) => courseIds.has(String(course.id)));
  }

  async function handleInvite(event) {
    event.preventDefault();
    if (!canAddStudent) {
      notify.error("You do not have permission to add students.");
      return;
    }

    const studentEmail = email.trim().toLowerCase();
    if (!studentEmail) {
      notify.error("Please enter a valid student email.");
      return;
    }

    const exists = users.some(
      (user) => (user.email || "").toLowerCase() === studentEmail,
    );
    if (exists) {
      notify.error("This email is already registered or invited.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await inviteUser({
        email: studentEmail,
        role: "student",
        invitedById: currentUser.id,
      });

      if (result?.ok === false) {
        notify.error(result.message || "Unable to create invitation.");
        return;
      }

      setMessage("Student invitation sent.");
      notify.success("Student invitation sent.");
      setEmail("");
      setShowModal(false);
    } catch (error) {
      notify.error(error?.message || "Unable to invite student.");
    } finally {
      setSubmitting(false);
    }
  }

  const isLoading = (usersLoading || coursesLoading || mappingsLoading) && myStudents.length === 0;
  const loadError = usersError || coursesError || mappingsError;

  return (
    <div className="staff-students-page">
      <div className="staff-students-header">
        <div>
          <h2>Assigned Students</h2>
          <p>Students assigned to your courses or invited by you</p>
        </div>

        {canAddStudent && (
          <button
            type="button"
            onClick={() => {
              setMessage("");
              setEmail("");
              setShowModal(true);
            }}
          >
            + Invite Student
          </button>
        )}
      </div>

      <div className="staff-students-summary">
        <div>
          <span>Total Students</span>
          <h3>{myStudents.length}</h3>
        </div>

        <div>
          <span>My Courses</span>
          <h3>{myCourses.length}</h3>
        </div>

        <div>
          <span>Active Students</span>
          <h3>
            {
              myStudents.filter(
                (student) => (student.status || "Active").toLowerCase() === "active",
              ).length
            }
          </h3>
        </div>
      </div>

      <div className="staff-students-panel">
        <div className="staff-students-filters">
          <h3>Student List</h3>

          <input
            type="search"
            aria-label="Search students"
            placeholder="Search students..."
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>

        {message && (
          <p className="staff-student-message" role="status">
            {message}
          </p>
        )}

        {isLoading ? (
          <LoadingState label="Loading students..." variant="spinner" />
        ) : loadError && myStudents.length === 0 ? (
          <ErrorState
            message={loadError}
            onRetry={() => {
              refreshUsers();
              dispatch(fetchCourses());
              refreshMappings();
            }}
          />
        ) : (
          <>
            <div className="staff-students-table-wrapper">
              <table className="staff-students-table">
                <thead>
                  <tr>
                    <th>Student Name</th>
                    <th>Email</th>
                    <th>Assigned Courses</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {pagedStudents.length > 0 ? (
                    pagedStudents.map((student) => {
                      const assignedCourses = getAssignedCourses(student.id);

                      return (
                        <tr key={student.id}>
                          <td>{student.name}</td>
                          <td>{student.email}</td>
                          <td>
                            {assignedCourses.length > 0
                              ? assignedCourses
                                  .map((course) => {
                                    const mapping = mappings.find(
                                      (item) =>
                                        String(item.courseId) === String(course.id) &&
                                        String(item.studentId) === String(student.id),
                                    );
                                    return mapping?.progress == null
                                      ? course.title
                                      : `${course.title} (${mapping.progress}%)`;
                                  })
                                  .join(", ")
                              : "Not assigned"}
                          </td>
                          <td>
                            <span className="staff-student-status">
                              {student.status || "Active"}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="4" className="staff-students-empty">
                        <EmptyState
                          title="No students found"
                          description="Students assigned to your courses or invited by you will appear here."
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <PaginationBar
              page={currentPage}
              totalPages={totalPages}
              totalItems={filteredStudents.length}
              onPageChange={setPage}
              label="Staff students pagination"
            />
          </>
        )}
      </div>

      {showModal && canAddStudent && (
        <div
          className="staff-student-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowModal(false);
          }}
        >
          <div
            ref={modalRef}
            className="staff-student-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-invite-student-title"
            tabIndex={-1}
          >
            <div className="staff-student-modal-header">
              <h3 id="staff-invite-student-title">Invite Student</h3>

              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close invite student modal"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleInvite}>
              <div className="staff-student-field">
                <label htmlFor="staffInviteStudentEmail">Email Address *</label>
                <input
                  id="staffInviteStudentEmail"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="student@example.com"
                  required
                />
              </div>

              <div className="staff-student-modal-actions">
                <button
                  type="button"
                  className="cancel-btn"
                  onClick={() => setShowModal(false)}
                >
                  Cancel
                </button>

                <button type="submit" disabled={submitting}>
                  {submitting ? "Sending..." : "Invite Student"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default StaffStudents;
