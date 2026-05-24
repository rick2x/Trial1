import requests

BASE_URL = "http://127.0.0.1:5000"

def run_tests():
    print("--- STARTING SELF-EDIT AND PERMISSION HARDENING TESTS ---")

    # 1. Login as default student (student/student123)
    print("\n1. Logging in as 'student'...")
    login_res = requests.post(f"{BASE_URL}/api/auth/login", json={
        "username": "student",
        "password": "student123"
    })
    if login_res.status_code != 200:
        print(f"FAILED to login as student: {login_res.status_code} - {login_res.text}")
        return
    
    student_data = login_res.json()
    student_token = student_data["token"]
    student_user = student_data["user"]
    student_id = student_user["id"]
    print(f"Logged in successfully. User ID: {student_id}, Username: {student_user['username']}, Role: {student_user['role']}")

    # 2. Student self-edit username
    print("\n2. Attempting self-edit of username...")
    headers = {"Authorization": f"Bearer {student_token}"}
    update_res = requests.put(f"{BASE_URL}/api/users/{student_id}", headers=headers, json={
        "username": "student_updated",
        "password": "studentnew123"
    })
    print(f"Response status: {update_res.status_code}")
    if update_res.status_code == 200:
        print("SUCCESS: Student successfully updated their own username and password!")
        updated_user = update_res.json()
        print(f"Updated Username in response: {updated_user['username']}")
    else:
        print(f"FAILED to self-edit: {update_res.text}")
        return

    # 3. Verify login with NEW credentials
    print("\n3. Verifying login with updated credentials...")
    login_res2 = requests.post(f"{BASE_URL}/api/auth/login", json={
        "username": "student_updated",
        "password": "studentnew123"
    })
    print(f"Response status: {login_res2.status_code}")
    if login_res2.status_code == 200:
        print("SUCCESS: Successfully logged in with updated credentials!")
    else:
        print(f"FAILED to login with updated credentials: {login_res2.text}")
        return

    # Restore default student credentials so we don't break other standard behaviors
    print("\nRestoring original student credentials...")
    headers2 = {"Authorization": f"Bearer {login_res2.json()['token']}"}
    restore_res = requests.put(f"{BASE_URL}/api/users/{student_id}", headers=headers2, json={
        "username": "student",
        "password": "student123"
    })
    print(f"Restore response: {restore_res.status_code}")

    # 4. Attempt unauthorized self-edit of ROLE by student
    print("\n4. Attempting self-edit of role to 'admin' (should be ignored/blocked)...")
    login_res3 = requests.post(f"{BASE_URL}/api/auth/login", json={
        "username": "student",
        "password": "student123"
    })
    student_token_restored = login_res3.json()["token"]
    headers3 = {"Authorization": f"Bearer {student_token_restored}"}
    
    # Try to escalate role to admin
    role_escalation_res = requests.put(f"{BASE_URL}/api/users/{student_id}", headers=headers3, json={
        "username": "student",
        "role": "admin"
    })
    print(f"Response status: {role_escalation_res.status_code}")
    if role_escalation_res.status_code == 200:
        res_data = role_escalation_res.json()
        print(f"Role in response: '{res_data['role']}'")
        if res_data['role'] == 'student':
            print("SUCCESS: Escalate role request was ignored and role remained 'student'!")
        else:
            print("CRITICAL SECURITY ERROR: Student successfully escalated their role to admin!")
    else:
        print(f"Failed or rejected with: {role_escalation_res.text}")

    # 5. Attempt self-suspension by student (should be ignored)
    print("\n5. Attempting self-suspension (should be ignored)...")
    self_suspend_res = requests.put(f"{BASE_URL}/api/users/{student_id}", headers=headers3, json={
        "username": "student",
        "is_suspended": True
    })
    print(f"Response status: {self_suspend_res.status_code}")
    if self_suspend_res.status_code == 200:
        res_data = self_suspend_res.json()
        print(f"Suspension status in response: {res_data['is_suspended']}")
        if not res_data['is_suspended']:
            print("SUCCESS: Self-suspension request was ignored!")
        else:
            print("CRITICAL ERROR: Student successfully suspended themselves!")
    else:
        print(f"Failed or rejected with: {self_suspend_res.text}")

    # 6. Attempt editing another user's credentials (should return 403 Forbidden)
    # Default staff user has ID 2
    print("\n6. Attempting to edit staff credentials as a student (should be blocked with 403)...")
    edit_other_res = requests.put(f"{BASE_URL}/api/users/2", headers=headers3, json={
        "username": "staff_hacked"
    })
    print(f"Response status: {edit_other_res.status_code}")
    if edit_other_res.status_code == 403:
        print("SUCCESS: Correctly blocked unauthorized edit of another user with 403 Forbidden!")
    else:
        print(f"FAILED: Expected 403 but got {edit_other_res.status_code} - {edit_other_res.text}")

    print("\n--- ALL TESTS COMPLETED ---")

if __name__ == "__main__":
    run_tests()
