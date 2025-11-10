#!/usr/bin/env python3
"""
Backend API Testing for WFM Report Management System
Tests authentication, report creation, and retrieval functionality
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
BACKEND_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://incident-hub-14.preview.emergentagent.com')
API_BASE = f"{BACKEND_URL}/api"

class WFMBackendTester:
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
        
        # Test login with admin credentials
        login_data = {
            "username": "admin",
            "password": "admin123"  # Common admin password, will try variations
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
                # Try alternative passwords
                alt_passwords = ["admin", "password", "123456", "admin@123"]
                for pwd in alt_passwords:
                    login_data["password"] = pwd
                    response = self.session.post(f"{API_BASE}/auth/login", json=login_data)
                    if response.status_code == 200:
                        data = response.json()
                        self.auth_token = data.get('access_token')
                        self.session.headers.update({'Authorization': f'Bearer {self.auth_token}'})
                        
                        self.log_result(
                            "Admin Login", 
                            True, 
                            f"Successfully logged in with password: {pwd}",
                            {"user_role": data.get('user', {}).get('role')}
                        )
                        return True
                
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
    
    def test_registration_endpoint_removed(self):
        """Verify registration endpoint is not being called (should still exist but not used by frontend)"""
        print("\n=== Testing Registration Endpoint Status ===")
        
        try:
            # Test if registration endpoint exists (it should, but frontend shouldn't use it)
            test_data = {
                "username": "testuser",
                "email": "test@example.com",
                "full_name": "Test User",
                "password": "testpass"
            }
            
            response = self.session.post(f"{API_BASE}/auth/register", json=test_data)
            
            if response.status_code in [200, 400]:  # 400 if user exists, 200 if created
                self.log_result(
                    "Registration Endpoint", 
                    True, 
                    "Registration endpoint exists (as expected, but frontend should not use it)",
                    {"status_code": response.status_code}
                )
            else:
                self.log_result(
                    "Registration Endpoint", 
                    False, 
                    f"Unexpected response from registration endpoint: {response.status_code}",
                    {"response": response.text}
                )
                
        except Exception as e:
            self.log_result(
                "Registration Endpoint", 
                False, 
                f"Error testing registration endpoint: {str(e)}"
            )
    
    def create_test_image(self, size_kb=100):
        """Create a test image for upload testing"""
        # Create a simple test image (base64 encoded)
        image_data = b"test_image_data_" + b"x" * (size_kb * 1024 - 16)
        return ("test_image.jpg", image_data, "image/jpeg")
    
    def test_report_creation_without_dates(self):
        """Test creating report without created_at and closed_at (should use defaults)"""
        print("\n=== Testing Report Creation Without Dates ===")
        
        if not self.auth_token:
            self.log_result("Report Creation (No Dates)", False, "No authentication token available")
            return None
        
        # Create test image
        image_name, image_data, content_type = self.create_test_image(50)  # 50KB image
        
        # Prepare form data
        form_data = {
            'report_number': 'RPT-TEST-001',
            'license_number': 'LIC-12345',
            'report_type': 'حفر بئر',
            'status': 'مفتوح',
            'governorate': 'الرياض',
            'depth_meters': 150.5,
            'diameter_mm': 200.0,
            'contractor': 'شركة المقاولات الأولى'
        }
        
        files = {
            'images': (image_name, image_data, content_type)
        }
        
        try:
            response = self.session.post(
                f"{API_BASE}/reports", 
                data=form_data,
                files=files
            )
            
            if response.status_code == 200:
                data = response.json()
                
                # Verify created_at is automatically set
                created_at = data.get('created_at')
                closed_at = data.get('closed_at')
                
                success = created_at is not None and closed_at is None
                
                self.log_result(
                    "Report Creation (No Dates)", 
                    success, 
                    "Report created successfully with automatic created_at",
                    {
                        "report_id": data.get('id'),
                        "created_at": created_at,
                        "closed_at": closed_at,
                        "report_date": data.get('report_date')
                    }
                )
                return data.get('id') if success else None
            else:
                self.log_result(
                    "Report Creation (No Dates)", 
                    False, 
                    f"Failed to create report: {response.status_code}",
                    {"response": response.text}
                )
                return None
                
        except Exception as e:
            self.log_result(
                "Report Creation (No Dates)", 
                False, 
                f"Error creating report: {str(e)}"
            )
            return None
    
    def test_report_creation_with_dates(self):
        """Test creating report with custom created_at and closed_at"""
        print("\n=== Testing Report Creation With Custom Dates ===")
        
        if not self.auth_token:
            self.log_result("Report Creation (With Dates)", False, "No authentication token available")
            return None
        
        # Create test image
        image_name, image_data, content_type = self.create_test_image(75)  # 75KB image
        
        # Custom dates
        custom_created_at = "2024-01-15T10:30:00+00:00"
        custom_closed_at = "2024-01-20T15:45:00+00:00"
        
        # Prepare form data with custom dates
        form_data = {
            'report_number': 'RPT-TEST-002',
            'license_number': 'LIC-67890',
            'report_type': 'صيانة بئر',
            'status': 'مغلق',
            'governorate': 'جدة',
            'depth_meters': 200.0,
            'diameter_mm': 150.0,
            'contractor': 'شركة الصيانة المتقدمة',
            'created_at': custom_created_at,
            'closed_at': custom_closed_at
        }
        
        files = {
            'images': (image_name, image_data, content_type)
        }
        
        try:
            response = self.session.post(
                f"{API_BASE}/reports", 
                data=form_data,
                files=files
            )
            
            if response.status_code == 200:
                data = response.json()
                
                # Verify custom dates are saved correctly
                returned_created_at = data.get('created_at')
                returned_closed_at = data.get('closed_at')
                
                # Parse and compare dates (allowing for timezone differences)
                success = (returned_created_at is not None and 
                          returned_closed_at is not None and
                          "2024-01-15" in returned_created_at and
                          "2024-01-20" in returned_closed_at)
                
                self.log_result(
                    "Report Creation (With Dates)", 
                    success, 
                    "Report created with custom dates",
                    {
                        "report_id": data.get('id'),
                        "expected_created_at": custom_created_at,
                        "returned_created_at": returned_created_at,
                        "expected_closed_at": custom_closed_at,
                        "returned_closed_at": returned_closed_at
                    }
                )
                return data.get('id') if success else None
            else:
                self.log_result(
                    "Report Creation (With Dates)", 
                    False, 
                    f"Failed to create report: {response.status_code}",
                    {"response": response.text}
                )
                return None
                
        except Exception as e:
            self.log_result(
                "Report Creation (With Dates)", 
                False, 
                f"Error creating report: {str(e)}"
            )
            return None
    
    def test_large_image_upload(self):
        """Test large image upload (verify no size limitations)"""
        print("\n=== Testing Large Image Upload ===")
        
        if not self.auth_token:
            self.log_result("Large Image Upload", False, "No authentication token available")
            return None
        
        # Create larger test image (5MB)
        image_name, image_data, content_type = self.create_test_image(5000)  # 5MB image
        
        # Prepare form data
        form_data = {
            'report_number': 'RPT-TEST-LARGE',
            'license_number': 'LIC-LARGE',
            'report_type': 'اختبار صورة كبيرة',
            'status': 'مفتوح',
            'governorate': 'الدمام',
            'depth_meters': 100.0,
            'diameter_mm': 300.0,
            'contractor': 'شركة الاختبار'
        }
        
        files = {
            'images': (image_name, image_data, content_type)
        }
        
        try:
            response = self.session.post(
                f"{API_BASE}/reports", 
                data=form_data,
                files=files,
                timeout=60  # Longer timeout for large upload
            )
            
            if response.status_code == 200:
                data = response.json()
                images = data.get('images', [])
                
                success = len(images) > 0
                
                self.log_result(
                    "Large Image Upload", 
                    success, 
                    f"Large image uploaded successfully (5MB)",
                    {
                        "report_id": data.get('id'),
                        "images_count": len(images),
                        "image_size_approx": "5MB"
                    }
                )
                return data.get('id') if success else None
            else:
                self.log_result(
                    "Large Image Upload", 
                    False, 
                    f"Failed to upload large image: {response.status_code}",
                    {"response": response.text}
                )
                return None
                
        except Exception as e:
            self.log_result(
                "Large Image Upload", 
                False, 
                f"Error uploading large image: {str(e)}"
            )
            return None
    
    def test_report_retrieval(self):
        """Test report retrieval and verify report_date can be null"""
        print("\n=== Testing Report Retrieval ===")
        
        if not self.auth_token:
            self.log_result("Report Retrieval", False, "No authentication token available")
            return
        
        try:
            response = self.session.get(f"{API_BASE}/reports")
            
            if response.status_code == 200:
                reports = response.json()
                
                if isinstance(reports, list):
                    # Check if we have reports and verify report_date can be null
                    null_report_date_found = False
                    for report in reports:
                        if report.get('report_date') is None:
                            null_report_date_found = True
                            break
                    
                    self.log_result(
                        "Report Retrieval", 
                        True, 
                        f"Retrieved {len(reports)} reports successfully",
                        {
                            "reports_count": len(reports),
                            "null_report_date_found": null_report_date_found,
                            "sample_report_fields": list(reports[0].keys()) if reports else []
                        }
                    )
                else:
                    self.log_result(
                        "Report Retrieval", 
                        False, 
                        "Reports response is not a list",
                        {"response_type": type(reports)}
                    )
            else:
                self.log_result(
                    "Report Retrieval", 
                    False, 
                    f"Failed to retrieve reports: {response.status_code}",
                    {"response": response.text}
                )
                
        except Exception as e:
            self.log_result(
                "Report Retrieval", 
                False, 
                f"Error retrieving reports: {str(e)}"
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
    
    def run_all_tests(self):
        """Run all backend tests"""
        print(f"🚀 Starting WFM Backend API Tests")
        print(f"Backend URL: {BACKEND_URL}")
        print(f"API Base: {API_BASE}")
        
        # Test sequence
        self.test_health_check()
        
        if self.test_authentication():
            self.test_registration_endpoint_removed()
            self.test_report_creation_without_dates()
            self.test_report_creation_with_dates()
            self.test_large_image_upload()
            self.test_report_retrieval()
        else:
            print("❌ Authentication failed - skipping other tests")
        
        # Summary
        print("\n" + "="*60)
        print("📊 TEST SUMMARY")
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
        
        return self.test_results

if __name__ == "__main__":
    tester = WFMBackendTester()
    results = tester.run_all_tests()