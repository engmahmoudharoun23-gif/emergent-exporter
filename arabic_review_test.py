#!/usr/bin/env python3
"""
Arabic Review Request Backend Testing
Tests the new improvements as specified in the Arabic review request
"""

import requests
import json
import base64
import io
from datetime import datetime, timezone
import os
from pathlib import Path

# Load environment variables
from dotenv import load_dotenv
load_dotenv(Path(__file__).parent / 'frontend' / '.env')

# Get backend URL from environment
BACKEND_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://project-tracker-233.preview.emergentagent.com')
API_BASE = f"{BACKEND_URL}/api"

class ArabicReviewTester:
    def __init__(self):
        self.session = requests.Session()
        self.auth_token = None
        self.test_results = []
        
    def log_result(self, test_name, success, message, details=None):
        """Log test result"""
        result = {
            'test': test_name,
            'success': success,
            'message': message,
            'details': details or {}
        }
        self.test_results.append(result)
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status}: {test_name} - {message}")
        if details and not success:
            print(f"   Details: {details}")
    
    def test_authentication(self):
        """Test login functionality with admin credentials"""
        print("\n=== Testing Authentication ===")
        
        # Test login with admin credentials using password 123456 as specified
        login_data = {
            "username": "admin",
            "password": "123456"
        }
        
        try:
            response = self.session.post(f"{API_BASE}/auth/login", json=login_data)
            
            if response.status_code == 200:
                data = response.json()
                self.auth_token = data.get('access_token')
                self.session.headers.update({'Authorization': f'Bearer {self.auth_token}'})
                
                self.log_result(
                    "Admin Login", 
                    True, 
                    "Successfully logged in as admin",
                    {"user_role": data.get('user', {}).get('role')}
                )
                return True
            else:
                self.log_result(
                    "Admin Login", 
                    False, 
                    f"Login failed with status {response.status_code}",
                    {"response": response.text}
                )
                return False
                
        except Exception as e:
            self.log_result(
                "Admin Login", 
                False, 
                f"Login request failed: {str(e)}"
            )
            return False

    def test_can_create_subusers_field_in_login(self):
        """Test that can_create_subusers field is present in login response for all user levels"""
        print("\n=== Testing can_create_subusers Field in Login Response ===")
        
        # Test users as specified in Arabic review
        test_users = [
            {"username": "admin", "password": "123456", "expected_can_create": True, "level": "Admin (Level 1)"},
            {"username": "Midahat", "password": "123456", "expected_can_create": True, "level": "Level 2"},
            {"username": "Mohamed Shawqi", "password": "123456", "expected_can_create": False, "level": "Level 3"},
            {"username": "Amr Tawfik", "password": "123456", "expected_can_create": False, "level": "Level 3"}
        ]
        
        for user_info in test_users:
            try:
                login_data = {
                    "username": user_info["username"],
                    "password": user_info["password"]
                }
                
                response = self.session.post(f"{API_BASE}/auth/login", json=login_data)
                
                if response.status_code == 200:
                    data = response.json()
                    user_data = data.get('user', {})
                    can_create_subusers = user_data.get('can_create_subusers')
                    
                    success = can_create_subusers == user_info["expected_can_create"]
                    
                    self.log_result(
                        f"can_create_subusers - {user_info['level']}", 
                        success, 
                        f"can_create_subusers field correct for {user_info['username']}",
                        {
                            "username": user_info["username"],
                            "level": user_info["level"],
                            "expected_can_create": user_info["expected_can_create"],
                            "actual_can_create": can_create_subusers,
                            "field_present": can_create_subusers is not None
                        }
                    )
                else:
                    self.log_result(
                        f"can_create_subusers - {user_info['level']}", 
                        False, 
                        f"Login failed for {user_info['username']}: {response.status_code}",
                        {"response": response.text}
                    )
                    
            except Exception as e:
                self.log_result(
                    f"can_create_subusers - {user_info['level']}", 
                    False, 
                    f"Error testing {user_info['username']}: {str(e)}"
                )

    def test_reports_without_date_filters(self):
        """Test that reports endpoint works without date_from and date_to parameters"""
        print("\n=== Testing Reports Without Date Filters ===")
        
        if not self.auth_token:
            self.log_result("Reports Without Date Filters", False, "No authentication token available")
            return
        
        try:
            # Test 1: GET /api/reports without any date parameters
            response = self.session.get(f"{API_BASE}/reports")
            
            if response.status_code == 200:
                reports = response.json()
                
                if isinstance(reports, list):
                    self.log_result(
                        "Reports Without Date Filters", 
                        True, 
                        f"Reports retrieved successfully without date filters - {len(reports)} reports",
                        {"reports_count": len(reports)}
                    )
                else:
                    self.log_result(
                        "Reports Without Date Filters", 
                        False, 
                        "Reports response is not a list",
                        {"response_type": type(reports)}
                    )
            else:
                self.log_result(
                    "Reports Without Date Filters", 
                    False, 
                    f"Failed to get reports without date filters: {response.status_code}",
                    {"response": response.text}
                )
            
            # Test 2: GET /api/reports with only search parameters (no dates)
            search_params = {
                "report_number": "TEST",
                "license_number": "LIC",
                "project": "مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط",
                "governorate": "الرياض",
                "report_type": "حفر بئر",
                "status": "مفتوح"
            }
            
            response = self.session.get(f"{API_BASE}/reports", params=search_params)
            
            if response.status_code == 200:
                filtered_reports = response.json()
                
                if isinstance(filtered_reports, list):
                    self.log_result(
                        "Reports Search Without Dates", 
                        True, 
                        f"Reports search works without date filters - {len(filtered_reports)} reports",
                        {
                            "search_params": search_params,
                            "filtered_reports_count": len(filtered_reports)
                        }
                    )
                else:
                    self.log_result(
                        "Reports Search Without Dates", 
                        False, 
                        "Filtered reports response is not a list",
                        {"response_type": type(filtered_reports)}
                    )
            else:
                self.log_result(
                    "Reports Search Without Dates", 
                    False, 
                    f"Failed to search reports without date filters: {response.status_code}",
                    {"response": response.text}
                )
                
        except Exception as e:
            self.log_result(
                "Reports Without Date Filters", 
                False, 
                f"Error testing reports without date filters: {str(e)}"
            )

    def test_dashboard_stats_by_user_level(self):
        """Test dashboard stats for different user levels as specified in Arabic review"""
        print("\n=== Testing Dashboard Stats by User Level ===")
        
        # Test users as specified in Arabic review
        test_users = [
            {"username": "admin", "password": "123456", "expected_reports": 82, "level": "Admin"},
            {"username": "Midahat", "password": "123456", "expected_reports": 82, "level": "Level 2"},
            {"username": "Mohamed Shawqi", "password": "123456", "expected_reports": 82, "level": "Level 3"},
            {"username": "Amr Tawfik", "password": "123456", "expected_reports": 0, "level": "Level 3 (different branch)"}
        ]
        
        for user_info in test_users:
            try:
                # Login as the specific user
                login_data = {
                    "username": user_info["username"],
                    "password": user_info["password"]
                }
                
                response = self.session.post(f"{API_BASE}/auth/login", json=login_data)
                
                if response.status_code == 200:
                    login_response = response.json()
                    user_token = login_response.get('access_token')
                    
                    # Update session with user token
                    original_token = self.auth_token
                    self.session.headers.update({'Authorization': f'Bearer {user_token}'})
                    
                    # Test dashboard stats
                    stats_response = self.session.get(f"{API_BASE}/dashboard-stats")
                    
                    if stats_response.status_code == 200:
                        stats_data = stats_response.json()
                        total_reports = stats_data.get('total_reports', 0)
                        
                        success = total_reports == user_info["expected_reports"]
                        
                        self.log_result(
                            f"Dashboard Stats - {user_info['level']}", 
                            success, 
                            f"Dashboard stats correct for {user_info['username']}",
                            {
                                "username": user_info["username"],
                                "level": user_info["level"],
                                "expected_reports": user_info["expected_reports"],
                                "actual_reports": total_reports,
                                "stats_data": stats_data
                            }
                        )
                    else:
                        self.log_result(
                            f"Dashboard Stats - {user_info['level']}", 
                            False, 
                            f"Failed to get dashboard stats for {user_info['username']}: {stats_response.status_code}",
                            {"response": stats_response.text}
                        )
                    
                    # Restore original token
                    self.session.headers.update({'Authorization': f'Bearer {original_token}'})
                    
                else:
                    self.log_result(
                        f"Dashboard Stats - {user_info['level']}", 
                        False, 
                        f"Login failed for {user_info['username']}: {response.status_code}",
                        {"response": response.text}
                    )
                    
            except Exception as e:
                # Restore original token in case of error
                if 'original_token' in locals():
                    self.session.headers.update({'Authorization': f'Bearer {original_token}'})
                
                self.log_result(
                    f"Dashboard Stats - {user_info['level']}", 
                    False, 
                    f"Error testing dashboard stats for {user_info['username']}: {str(e)}"
                )

    def test_profile_update_comprehensive(self):
        """Test profile update functionality as specified in Arabic review"""
        print("\n=== Testing Profile Update Comprehensive ===")
        
        if not self.auth_token:
            self.log_result("Profile Update Comprehensive", False, "No authentication token available")
            return
        
        try:
            # Test 1: Update name only
            name_update_data = {
                "full_name": "Updated Admin Name Test"
            }
            
            response = self.session.put(f"{API_BASE}/auth/update-profile", json=name_update_data)
            
            if response.status_code == 200:
                data = response.json()
                success = "تم تحديث الملف الشخصي بنجاح" in data.get('message', '')
                
                self.log_result(
                    "Profile Update - Name Only", 
                    success, 
                    "Name update works correctly",
                    {
                        "update_data": name_update_data,
                        "response_message": data.get('message')
                    }
                )
            else:
                self.log_result(
                    "Profile Update - Name Only", 
                    False, 
                    f"Name update failed: {response.status_code}",
                    {"response": response.text}
                )
            
            # Test 2: Update password with current_password
            password_update_data = {
                "current_password": "123456",
                "new_password": "newpass123"
            }
            
            response = self.session.put(f"{API_BASE}/auth/update-profile", json=password_update_data)
            
            if response.status_code == 200:
                data = response.json()
                success = "تم تحديث الملف الشخصي بنجاح" in data.get('message', '')
                
                self.log_result(
                    "Profile Update - Password Only", 
                    success, 
                    "Password update with current_password works correctly",
                    {
                        "password_changed": True,
                        "response_message": data.get('message')
                    }
                )
                
                # Change password back for other tests
                if success:
                    revert_data = {
                        "current_password": "newpass123",
                        "new_password": "123456"
                    }
                    self.session.put(f"{API_BASE}/auth/update-profile", json=revert_data)
                    
            else:
                self.log_result(
                    "Profile Update - Password Only", 
                    False, 
                    f"Password update failed: {response.status_code}",
                    {"response": response.text}
                )
                
        except Exception as e:
            self.log_result(
                "Profile Update Comprehensive", 
                False, 
                f"Error testing profile update: {str(e)}"
            )

    def test_health_check(self):
        """Test basic health check endpoint"""
        print("\n=== Testing Health Check ===")
        
        try:
            response = self.session.get(f"{API_BASE}/health")
            
            if response.status_code == 200:
                self.log_result(
                    "Health Check", 
                    True, 
                    "Backend health check passed",
                    {"response": response.json()}
                )
            else:
                self.log_result(
                    "Health Check", 
                    False, 
                    f"Health check failed: {response.status_code}",
                    {"response": response.text}
                )
                
        except Exception as e:
            self.log_result(
                "Health Check", 
                False, 
                f"Health check error: {str(e)}"
            )

    def run_tests(self):
        """Run all Arabic review tests"""
        print("🚀 Starting Arabic Review Testing...")
        print(f"Backend URL: {BACKEND_URL}")
        print(f"API Base: {API_BASE}")
        print("=" * 60)
        
        # Test authentication first
        self.test_health_check()
        
        if self.test_authentication():
            # NEW IMPROVEMENTS TESTS (Arabic Review Request - Current Focus)
            print("\n" + "="*60)
            print("🆕 TESTING NEW IMPROVEMENTS (Arabic Review Request)")
            print("="*60)
            self.test_can_create_subusers_field_in_login()
            self.test_reports_without_date_filters()
            self.test_dashboard_stats_by_user_level()
            self.test_profile_update_comprehensive()
        else:
            print("❌ Authentication failed - skipping other tests")
        
        # Summary
        print("\n" + "="*60)
        print("📊 ARABIC REVIEW TEST SUMMARY")
        print("="*60)
        
        passed = sum(1 for r in self.test_results if r['success'])
        total = len(self.test_results)
        
        print(f"Total Tests: {total}")
        print(f"Passed: {passed}")
        print(f"Failed: {total - passed}")
        print(f"Success Rate: {(passed/total*100):.1f}%" if total > 0 else "0%")
        
        # Failed tests details
        failed_tests = [r for r in self.test_results if not r['success']]
        if failed_tests:
            print(f"\n❌ FAILED TESTS:")
            for test in failed_tests:
                print(f"  - {test['test']}: {test['message']}")
        
        # Successful tests
        successful_tests = [r for r in self.test_results if r['success']]
        if successful_tests:
            print(f"\n✅ SUCCESSFUL TESTS:")
            for test in successful_tests:
                print(f"  - {test['test']}: {test['message']}")

        return self.test_results

if __name__ == "__main__":
    tester = ArabicReviewTester()
    results = tester.run_tests()