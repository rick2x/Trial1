**Role:** You are an expert Full-Stack Software Engineer and Database Architect.

**Context:** I am building a clean, simple CRUD (Create, Read, Update, Delete) Student Enrollment System. The application needs to handle basic student profiles and their course registrations using a decoupled modern stack.

**Tech Stack:**
- **Frontend:** React (built with Vite), Tailwind CSS for styling, and Axios (or native Fetch) for API requests.
- **Backend:** Python with Flask (REST API).
- **Database:** SQLite (using Flask-SQLAlchemy for ORM mapping).

**Database Schema Requirements (SQLAlchemy Models):**
1. `Student`: id (PK), first_name, last_name, email (unique), date_of_birth, enrollment_date.
2. `Course`: id (PK), course_code (unique), course_name, credits.
3. `Enrollment`: id (PK), student_id (FK to students.id), course_id (FK to courses.id), enrollment_semester (string).
*Configure cascading deletes so that if a student is deleted, their associated enrollment links are removed.*

**Tasks & Deliverables:**

1. **Backend Application (`app.py`):**
   - Initialize the Flask app, configure SQLite database (`enrollment.db`), and handle **CORS** setup so the React frontend can talk to it.
   - Define the SQLAlchemy models.
   - Implement the following REST API endpoints returning JSON data:
     - `POST /api/students` (Create student)
     - `GET /api/students` (Read all students)
     - `GET /api/students/<id>` (Read single student details + list of their enrolled courses)
     - `PUT /api/students/<id>` (Update student info)
     - `DELETE /api/students/<id>` (Delete student)
     - `POST /api/enrollments` (Enroll a student in a course)
     - `GET /api/courses` (Helper endpoint to fetch available courses for selection dropdowns)

2. **Frontend UI Components (React + Tailwind):**
   - Provide a clean, modular single-page React interface layout.
   - **`Dashboard.jsx`**: Main state controller managing the views. Includes a responsive Tailwind data table showing the student roster with dynamic "Edit", "Delete", and "Manage Enrollments" actions.
   - **`StudentForm.jsx`**: A reusable, controlled form component used for both adding a new student and editing an existing one.
   - **`EnrollmentModal.jsx`**: A modal component that opens for a selected student. It shows their current courses and provides a simple dropdown/button interface to enroll them in a new course.

**Coding Standards:**
- Implement basic error handling and validation on the backend (e.g., catching duplicate emails and returning a `400 Bad Request` with an error message).
- Use clean, modern Python coding structures and React functional components with hooks (`useState`, `useEffect`).
- Provide complete code blocks for easy copy-pasting. Include instructions on how to run both the Flask development server and the Vite development server.
