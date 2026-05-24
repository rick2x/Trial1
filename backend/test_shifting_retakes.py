import requests

BASE_URL = "http://127.0.0.1:5000"

def run_shifting_retakes_tests():
    print("--- STARTING COURSE SHIFTING, RETAKES, AND STUDENT DETAILS INTEGRATION TESTS ---")

    # 1. Login as admin
    print("\n1. Authenticating as 'admin'...")
    login_res = requests.post(f"{BASE_URL}/api/auth/login", json={
        "username": "admin",
        "password": "admin123"
    })
    if login_res.status_code != 200:
        print(f"FAILED to login: {login_res.text}")
        return
    token = login_res.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    print("Successfully authenticated.")

    # Get programs
    prog_res = requests.get(f"{BASE_URL}/api/programs", headers=headers)
    programs = {p['code']: p['id'] for p in prog_res.json()}
    bscs_id = programs['BSCS']
    bsit_id = programs['BSIT']
    print(f"Loaded program mapping: BSCS (ID: {bscs_id}), BSIT (ID: {bsit_id})")

    # Get BSCS curriculum to lookup course IDs
    bscs_curr = requests.get(f"{BASE_URL}/api/programs/{bscs_id}/curriculum", headers=headers).json()["curriculum"]
    bsit_curr = requests.get(f"{BASE_URL}/api/programs/{bsit_id}/curriculum", headers=headers).json()["curriculum"]

    # Match courses by code
    def find_course_id(curr, code):
        for year in curr.values():
            for sem in year.values():
                for course in sem:
                    if course['course_code'] == code:
                        return course['id']
        return None

    cs101_id = find_course_id(bscs_curr, 'CS-101')
    cs102_id = find_course_id(bscs_curr, 'CS-102')
    math101_id = find_course_id(bscs_curr, 'MATH-101')
    nstp1_id = find_course_id(bscs_curr, 'NSTP-1')

    it_math101_id = find_course_id(bsit_curr, 'IT-MATH-101')
    it_nstp1_id = find_course_id(bsit_curr, 'IT-NSTP-1')

    print(f"Course mappings:\n  BSCS: CS-101 (ID: {cs101_id}), CS-102 (ID: {cs102_id}), MATH-101 (ID: {math101_id}), NSTP-1 (ID: {nstp1_id})")
    print(f"  BSIT: IT-MATH-101 (ID: {it_math101_id}), IT-NSTP-1 (ID: {it_nstp1_id})")

    # 2. Register new student with complete details
    print("\n2. Creating a student with full address, contact, and guardian details...")
    payload = {
        "first_name": "Shift",
        "last_name": "Scholar",
        "email": "shift.scholar@university.edu",
        "date_of_birth": "2005-02-14",
        "enrollment_date": "2026-05-24",
        "program_id": bscs_id,
        "address": "456 Aegis Heights, Quezon City",
        "contact_number": "+63 915 555 1234",
        "guardian_name": "Elena Scholar",
        "guardian_contact": "+63 920 888 5678"
    }
    create_res = requests.post(f"{BASE_URL}/api/students", json=payload, headers=headers)
    if create_res.status_code != 201:
        print(f"FAILED to create student: {create_res.text}")
        return
    student = create_res.json()
    student_id = student['id']
    print(f"Created student successfully! ID: {student_id}")
    print(f"Stored Address: '{student['address']}'")
    print(f"Stored Contact: '{student['contact_number']}'")
    print(f"Stored Guardian: '{student['guardian_name']}' ({student['guardian_contact']})")

    try:
        # 3. Complete NSTP-1 and MATH-101
        print("\n3. Enrolling and completing NSTP-1 and MATH-101...")
        e1 = requests.post(f"{BASE_URL}/api/enrollments", json={"student_id": student_id, "course_id": nstp1_id, "enrollment_semester": "Fall 2026"}, headers=headers).json()
        e2 = requests.post(f"{BASE_URL}/api/enrollments", json={"student_id": student_id, "course_id": math101_id, "enrollment_semester": "Fall 2026"}, headers=headers).json()
        
        # Grade them Completed
        requests.put(f"{BASE_URL}/api/enrollments/{e1['id']}", json={"status": "Completed"}, headers=headers)
        requests.put(f"{BASE_URL}/api/enrollments/{e2['id']}", json={"status": "Completed"}, headers=headers)
        print("Completed MATH-101 and NSTP-1 successfully.")

        # 4. Enroll in CS-101 (completes prerequisite check implicitly)
        requests.post(f"{BASE_URL}/api/enrollments", json={"student_id": student_id, "course_id": cs101_id, "enrollment_semester": "Fall 2026"}, headers=headers)
        # Grade Completed so CS-102 prerequisite is unblocked
        enrolls = requests.get(f"{BASE_URL}/api/students/{student_id}", headers=headers).json()["enrollments"]
        e_cs101 = next(e for e in enrolls if e["course"]["course_code"] == "CS-101")
        requests.put(f"{BASE_URL}/api/enrollments/{e_cs101['id']}", json={"status": "Completed"}, headers=headers)

        # 5. Enroll and FAIL CS-102 in Fall 2026
        print("\n4. Enrolling in CS-102 and failing it...")
        e3 = requests.post(f"{BASE_URL}/api/enrollments", json={"student_id": student_id, "course_id": cs102_id, "enrollment_semester": "Fall 2026"}, headers=headers).json()
        requests.put(f"{BASE_URL}/api/enrollments/{e3['id']}", json={"status": "Failed"}, headers=headers)
        print("CS-102 graded as: Failed.")

        # 6. Attempt to double-enroll in CS-102 in the SAME term (should FAIL)
        print("\n5. Attempting to re-enroll in CS-102 in the SAME semester (should FAIL)...")
        dup_res = requests.post(f"{BASE_URL}/api/enrollments", json={"student_id": student_id, "course_id": cs102_id, "enrollment_semester": "Fall 2026"}, headers=headers)
        print(f"Response status: {dup_res.status_code} - {dup_res.json().get('message')}")
        assert dup_res.status_code == 400

        # 7. Re-enroll in CS-102 in a NEW semester (should SUCCEED)
        print("\n6. Re-enrolling in failed CS-102 in a NEW semester (should SUCCEED)...")
        retake_res = requests.post(f"{BASE_URL}/api/enrollments", json={"student_id": student_id, "course_id": cs102_id, "enrollment_semester": "Spring 2027"}, headers=headers)
        print(f"Response status: {retake_res.status_code}")
        assert retake_res.status_code == 201
        print("SUCCESS: Failed course retake re-enrollment allowed!")

        # 8. Shift program from BSCS to BSIT
        print("\n7. Shifting program path from BSCS to BSIT...")
        shift_payload = {
            "first_name": "Shift",
            "last_name": "Scholar",
            "email": "shift.scholar@university.edu",
            "date_of_birth": "2005-02-14",
            "enrollment_date": "2026-05-24",
            "program_id": bsit_id, # Changing program
            "address": "456 Aegis Heights, Quezon City",
            "contact_number": "+63 915 555 1234",
            "guardian_name": "Elena Scholar",
            "guardian_contact": "+63 920 888 5678"
        }
        shift_res = requests.put(f"{BASE_URL}/api/students/{student_id}", json=shift_payload, headers=headers)
        if shift_res.status_code != 200:
            print(f"FAILED to shift program: {shift_res.text}")
            return
        print("Degree shifted successfully!")

        # 9. Verify equivalent subjects credited
        print("\n8. Verifying credited subjects under the new program (BSIT)...")
        details = requests.get(f"{BASE_URL}/api/students/{student_id}", headers=headers).json()
        new_enrolls = details["enrollments"]
        
        credited_codes = []
        for enroll in new_enrolls:
            if enroll['enrollment_semester'] == 'Credited':
                print(f"  -> Credited Course: {enroll['course']['course_code']} ({enroll['course']['course_name']}) - Status: {enroll['status']}")
                credited_codes.append(enroll['course']['course_code'])

        # We completed: MATH-101 and NSTP-1
        # They should credit to: IT-MATH-101 and IT-NSTP-1
        assert 'IT-MATH-101' in credited_codes
        assert 'IT-NSTP-1' in credited_codes
        
        # Verify failed course (CS-102) did NOT credit
        assert 'IT-102' not in [e['course']['course_code'] for e in new_enrolls if e['enrollment_semester'] == 'Credited']
        
        print("\nSUCCESS: All shifting crediting rules verified perfectly!")

    finally:
        # Cleanup
        print("\nCleaning up test student profile...")
        requests.delete(f"{BASE_URL}/api/students/{student_id}", headers=headers)
        print("Cleanup completed.")

    print("\n--- ALL COURSE SHIFTING AND RETAKE INTEGRATION TESTS COMPLETED SUCCESSFULLY ---")

if __name__ == "__main__":
    run_shifting_retakes_tests()
