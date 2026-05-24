import requests

BASE_URL = "http://127.0.0.1:5000"

def run_tests():
    print("--- STARTING CURRICULUM AND PREREQUISITE ENROLLMENT FLOW TESTS ---")

    # 1. Login as admin to get auth token
    print("\n1. Logging in as 'admin'...")
    login_res = requests.post(f"{BASE_URL}/api/auth/login", json={
        "username": "admin",
        "password": "admin123"
    })
    if login_res.status_code != 200:
        print(f"FAILED to login as admin: {login_res.status_code} - {login_res.text}")
        return
    
    admin_token = login_res.json()["token"]
    headers = {"Authorization": f"Bearer {admin_token}"}
    print("Successfully authenticated as admin.")

    # 2. Get available degree programs
    print("\n2. Fetching degree programs...")
    prog_res = requests.get(f"{BASE_URL}/api/programs", headers=headers)
    if prog_res.status_code != 200:
        print(f"FAILED to fetch programs: {prog_res.text}")
        return
    
    programs = prog_res.json()
    print("Available programs:")
    bscs_id = None
    for p in programs:
        print(f" - {p['code']}: {p['name']} (ID: {p['id']})")
        if p['code'] == 'BSCS':
            bscs_id = p['id']
            
    if not bscs_id:
        print("FAILED: BSCS program not found.")
        return

    # 3. Fetch BSCS curriculum and verify categorization
    print(f"\n3. Fetching curriculum for BSCS (ID: {bscs_id})...")
    curr_res = requests.get(f"{BASE_URL}/api/programs/{bscs_id}/curriculum", headers=headers)
    if curr_res.status_code != 200:
        print(f"FAILED to fetch BSCS curriculum: {curr_res.text}")
        return
    
    curr_data = curr_res.json()
    print(f"Curriculum Loaded for: {curr_data['program']['name']}")
    
    # Verify year/semester structures
    curriculum = curr_data['curriculum']
    print("Semester Structure Verification:")
    for year_key in sorted(curriculum.keys()):
        print(f"  * {year_key}:")
        for sem_key in sorted(curriculum[year_key].keys()):
            courses = curriculum[year_key][sem_key]
            print(f"    - {sem_key}: {len(courses)} subjects")
            
    # Find CS-101 and CS-102 IDs
    cs101_id = None
    cs102_id = None
    
    for course in curriculum["Year 1"]["Semester 1"]:
        if course["course_code"] == 'CS-101':
            cs101_id = course["id"]
            
    for course in curriculum["Year 1"]["Semester 2"]:
        if course["course_code"] == 'CS-102':
            cs102_id = course["id"]
            
    print(f"Found Course IDs -> CS-101: {cs101_id}, CS-102: {cs102_id}")
    if not cs101_id or not cs102_id:
        print("FAILED: CS-101 or CS-102 not found in curriculum.")
        return

    # 4. Create a fresh test student profile linked to BSCS
    print("\n4. Registering a new student profile in BSCS...")
    student_res = requests.post(f"{BASE_URL}/api/students", headers=headers, json={
        "first_name": "Testy",
        "last_name": "Enrollment",
        "email": "testy.enroll@aegis.com",
        "date_of_birth": "2005-08-20",
        "enrollment_date": "2026-05-24",
        "program_id": bscs_id
    })
    
    if student_res.status_code != 201:
        print(f"FAILED to create student profile: {student_res.text}")
        return
        
    student = student_res.json()
    student_id = student["id"]
    print(f"Created student profile successfully. ID: {student_id}, Major: {student['program']['code']}")

    try:
        # 5. Attempt enrollment in CS-102 (Year 1 Sem 2, prerequisite: CS-101) BEFORE CS-101 is enrolled/completed
        print("\n5. Attempting to enroll in CS-102 (Prereq: CS-101) immediately (should FAIL)...")
        fail_enroll_res1 = requests.post(f"{BASE_URL}/api/enrollments", headers=headers, json={
            "student_id": student_id,
            "course_id": cs102_id,
            "enrollment_semester": "Fall 2026"
        })
        
        print(f"Response status: {fail_enroll_res1.status_code}")
        if fail_enroll_res1.status_code == 400:
            err_data = fail_enroll_res1.json()
            print(f"SUCCESS: Prevented enrollment with 400 Bad Request!")
            print(f"Error Message: '{err_data['message']}'")
        else:
            print(f"FAILED: Expected 400 Bad Request but got {fail_enroll_res1.status_code} - {fail_enroll_res1.text}")
            return

        # 6. Enroll in CS-101 (succeeds)
        print("\n6. Enrolling in CS-101 (Intro to CS)...")
        cs101_enroll_res = requests.post(f"{BASE_URL}/api/enrollments", headers=headers, json={
            "student_id": student_id,
            "course_id": cs101_id,
            "enrollment_semester": "Fall 2026"
        })
        
        print(f"Response status: {cs101_enroll_res.status_code}")
        if cs101_enroll_res.status_code == 201:
            cs101_enroll = cs101_enroll_res.json()
            print(f"SUCCESS: Enrolled in CS-101! Status: {cs101_enroll['status']}")
            cs101_enroll_id = cs101_enroll["id"]
        else:
            print(f"FAILED to enroll in CS-101: {cs101_enroll_res.text}")
            return

        # 7. Attempt enrollment in CS-102 again (status of CS-101 is 'Enrolled', not 'Completed' - should FAIL)
        print("\n7. Attempting to enroll in CS-102 while CS-101 is in 'Enrolled' status (should FAIL)...")
        fail_enroll_res2 = requests.post(f"{BASE_URL}/api/enrollments", headers=headers, json={
            "student_id": student_id,
            "course_id": cs102_id,
            "enrollment_semester": "Fall 2026"
        })
        
        print(f"Response status: {fail_enroll_res2.status_code}")
        if fail_enroll_res2.status_code == 400:
            err_data = fail_enroll_res2.json()
            print(f"SUCCESS: Prevented enrollment with 400 Bad Request!")
            print(f"Error Message: '{err_data['message']}'")
        else:
            print(f"FAILED: Expected 400 Bad Request but got {fail_enroll_res2.status_code} - {fail_enroll_res2.text}")
            return

        # 8. Grade CS-101 as 'Completed'
        print("\n8. Grading CS-101 enrollment as 'Completed'...")
        grade_res = requests.put(f"{BASE_URL}/api/enrollments/{cs101_enroll_id}", headers=headers, json={
            "status": "Completed"
        })
        
        print(f"Response status: {grade_res.status_code}")
        if grade_res.status_code == 200:
            graded_enroll = grade_res.json()
            print(f"SUCCESS: Graded CS-101! New Status: {graded_enroll['status']}")
        else:
            print(f"FAILED to grade CS-101: {grade_res.text}")
            return

        # 9. Attempt enrollment in CS-102 a third time (CS-101 is 'Completed' - should SUCCEED)
        print("\n9. Attempting to enroll in CS-102 after completing CS-101 (should SUCCEED)...")
        success_enroll_res = requests.post(f"{BASE_URL}/api/enrollments", headers=headers, json={
            "student_id": student_id,
            "course_id": cs102_id,
            "enrollment_semester": "Spring 2027"
        })
        
        print(f"Response status: {success_enroll_res.status_code}")
        if success_enroll_res.status_code == 201:
            enroll_data = success_enroll_res.json()
            print(f"SUCCESS: Successfully enrolled in CS-102! Status: {enroll_data['status']}")
        else:
            print(f"FAILED: Expected 201 Created but got {success_enroll_res.status_code} - {success_enroll_res.text}")
            return

    finally:
        # Cleanup test student
        print("\nCleaning up: deleting test student profile...")
        del_res = requests.delete(f"{BASE_URL}/api/students/{student_id}", headers=headers)
        print(f"Cleanup status: {del_res.status_code}")

    print("\n--- ALL ENROLLMENT AND PREREQUISITE TESTS COMPLETED SUCCESSFULLY ---")

if __name__ == "__main__":
    run_tests()
