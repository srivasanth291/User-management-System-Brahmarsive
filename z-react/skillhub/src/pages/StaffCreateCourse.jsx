import { useAuth } from "../context/useAuth";
import CourseWizard from "../components/CourseWizard";
import "./AdminCourses.css";

function StaffCreateCourse() {
  const { currentUser } = useAuth();

  return (
    <CourseWizard
      role="staff"
      currentUser={currentUser}
      backPath="/staff/courses"
    />
  );
}

export default StaffCreateCourse;
