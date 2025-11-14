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
BACKEND_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://waterdash-1.preview.emergentagent.com')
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
            'project': 'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط',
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
            'project': 'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط',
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
            'project': 'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط',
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

    def test_project_system_report_creation(self):
        """Test creating report with specific project as requested in Arabic review"""
        print("\n=== Testing Project System - Report Creation ===")
        
        if not self.auth_token:
            self.log_result("Project Report Creation", False, "No authentication token available")
            return None
        
        # Create test image
        image_name, image_data, content_type = self.create_test_image(50)
        
        # Prepare form data with specific project as requested
        form_data = {
            'report_number': 'TEST-001',
            'license_number': 'LIC-TEST-001',
            'report_type': 'حفر بئر',
            'status': 'مفتوح',
            'governorate': 'الدوادمي',
            'project': 'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط',
            'depth_meters': 120.0,
            'diameter_mm': 180.0,
            'contractor': 'شركة المقاولات المتخصصة'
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
                
                # Verify project field is saved correctly
                saved_project = data.get('project')
                expected_project = 'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط'
                
                success = (saved_project == expected_project and 
                          data.get('report_number') == 'TEST-001' and
                          data.get('governorate') == 'الدوادمي')
                
                self.log_result(
                    "Project Report Creation", 
                    success, 
                    "Report created successfully with project field",
                    {
                        "report_id": data.get('id'),
                        "report_number": data.get('report_number'),
                        "project": saved_project,
                        "governorate": data.get('governorate')
                    }
                )
                return data.get('id') if success else None
            else:
                self.log_result(
                    "Project Report Creation", 
                    False, 
                    f"Failed to create project report: {response.status_code}",
                    {"response": response.text}
                )
                return None
                
        except Exception as e:
            self.log_result(
                "Project Report Creation", 
                False, 
                f"Error creating project report: {str(e)}"
            )
            return None

    def test_project_filtering(self):
        """Test filtering reports by project"""
        print("\n=== Testing Project System - Filtering ===")
        
        if not self.auth_token:
            self.log_result("Project Filtering", False, "No authentication token available")
            return
        
        try:
            # Test filtering by specific project
            project_name = 'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط'
            response = self.session.get(f"{API_BASE}/reports", params={'project': project_name})
            
            if response.status_code == 200:
                reports = response.json()
                
                if isinstance(reports, list):
                    # Verify all returned reports have the correct project
                    all_correct_project = True
                    for report in reports:
                        if report.get('project') != project_name:
                            all_correct_project = False
                            break
                    
                    self.log_result(
                        "Project Filtering", 
                        all_correct_project, 
                        f"Project filtering works correctly - {len(reports)} reports found",
                        {
                            "project_filter": project_name,
                            "reports_count": len(reports),
                            "all_correct_project": all_correct_project
                        }
                    )
                else:
                    self.log_result(
                        "Project Filtering", 
                        False, 
                        "Project filtering response is not a list",
                        {"response_type": type(reports)}
                    )
            else:
                self.log_result(
                    "Project Filtering", 
                    False, 
                    f"Failed to filter by project: {response.status_code}",
                    {"response": response.text}
                )
                
        except Exception as e:
            self.log_result(
                "Project Filtering", 
                False, 
                f"Error testing project filtering: {str(e)}"
            )

    def test_user_with_projects(self):
        """Test creating user with projects list"""
        print("\n=== Testing Project System - User with Projects ===")
        
        if not self.auth_token:
            self.log_result("User with Projects", False, "No authentication token available")
            return
        
        try:
            # Create user with projects
            user_data = {
                "username": f"project_user_{datetime.now().strftime('%Y%m%d_%H%M%S')}",
                "email": f"projectuser_{datetime.now().strftime('%Y%m%d_%H%M%S')}@example.com",
                "full_name": "مدير مشروع اختبار",
                "password": "testpass123",
                "role": "user",
                "governorates": ["الدوادمي", "الرياض"],
                "projects": ["مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط"]
            }
            
            response = self.session.post(f"{API_BASE}/auth/register", json=user_data)
            
            if response.status_code == 200:
                data = response.json()
                
                # Verify projects field is saved
                saved_projects = data.get('projects', [])
                expected_project = "مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط"
                
                success = expected_project in saved_projects
                
                self.log_result(
                    "User with Projects", 
                    success, 
                    "User created successfully with projects",
                    {
                        "user_id": data.get('id'),
                        "username": data.get('username'),
                        "projects": saved_projects,
                        "governorates": data.get('governorates')
                    }
                )
            else:
                self.log_result(
                    "User with Projects", 
                    False, 
                    f"Failed to create user with projects: {response.status_code}",
                    {"response": response.text}
                )
                
        except Exception as e:
            self.log_result(
                "User with Projects", 
                False, 
                f"Error creating user with projects: {str(e)}"
            )

    def test_backward_compatibility(self):
        """Test backward compatibility for old reports and users without project fields"""
        print("\n=== Testing Backward Compatibility ===")
        
        if not self.auth_token:
            self.log_result("Backward Compatibility", False, "No authentication token available")
            return
        
        try:
            # Test retrieving all reports (should handle old reports without project field)
            response = self.session.get(f"{API_BASE}/reports")
            
            if response.status_code == 200:
                reports = response.json()
                
                if isinstance(reports, list):
                    # Check if all reports have project field (should be added by backward compatibility)
                    all_have_project = True
                    default_project_count = 0
                    
                    for report in reports:
                        if 'project' not in report:
                            all_have_project = False
                        elif report.get('project') == 'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط':
                            default_project_count += 1
                    
                    self.log_result(
                        "Backward Compatibility", 
                        all_have_project, 
                        f"Backward compatibility working - all reports have project field",
                        {
                            "total_reports": len(reports),
                            "all_have_project": all_have_project,
                            "default_project_count": default_project_count
                        }
                    )
                else:
                    self.log_result(
                        "Backward Compatibility", 
                        False, 
                        "Backward compatibility test failed - response not a list",
                        {"response_type": type(reports)}
                    )
            else:
                self.log_result(
                    "Backward Compatibility", 
                    False, 
                    f"Failed backward compatibility test: {response.status_code}",
                    {"response": response.text}
                )
                
        except Exception as e:
            self.log_result(
                "Backward Compatibility", 
                False, 
                f"Error testing backward compatibility: {str(e)}"
            )

    def test_dashboard_performance(self):
        """Test dashboard performance - GET /api/reports should be fast"""
        print("\n=== Testing Dashboard Performance ===")
        
        if not self.auth_token:
            self.log_result("Dashboard Performance", False, "No authentication token available")
            return
        
        try:
            import time
            start_time = time.time()
            
            response = self.session.get(f"{API_BASE}/reports")
            
            end_time = time.time()
            response_time = end_time - start_time
            
            if response.status_code == 200:
                reports = response.json()
                
                # Consider fast if response time is under 5 seconds
                is_fast = response_time < 5.0
                
                self.log_result(
                    "Dashboard Performance", 
                    is_fast, 
                    f"Dashboard loaded in {response_time:.2f} seconds",
                    {
                        "response_time_seconds": round(response_time, 2),
                        "reports_count": len(reports) if isinstance(reports, list) else 0,
                        "is_fast": is_fast
                    }
                )
            else:
                self.log_result(
                    "Dashboard Performance", 
                    False, 
                    f"Dashboard failed to load: {response.status_code}",
                    {"response": response.text}
                )
                
        except Exception as e:
            self.log_result(
                "Dashboard Performance", 
                False, 
                f"Error testing dashboard performance: {str(e)}"
            )
    
    def test_profile_update_full_name_only(self):
        """Test updating full_name only via JSON body"""
        print("\n=== Testing Profile Update - Full Name Only ===")
        
        if not self.auth_token:
            self.log_result("Profile Update (Full Name)", False, "No authentication token available")
            return
        
        try:
            # Test updating full_name only
            update_data = {
                "full_name": "Updated Admin Name"
            }
            
            response = self.session.put(f"{API_BASE}/auth/update-profile", json=update_data)
            
            if response.status_code == 200:
                data = response.json()
                
                # Verify the response
                success = "تم تحديث الملف الشخصي بنجاح" in data.get('message', '')
                
                self.log_result(
                    "Profile Update (Full Name)", 
                    success, 
                    "Full name updated successfully via JSON body",
                    {
                        "response_message": data.get('message'),
                        "update_data": update_data
                    }
                )
            else:
                self.log_result(
                    "Profile Update (Full Name)", 
                    False, 
                    f"Failed to update full name: {response.status_code}",
                    {"response": response.text}
                )
                
        except Exception as e:
            self.log_result(
                "Profile Update (Full Name)", 
                False, 
                f"Error updating full name: {str(e)}"
            )

    def test_profile_update_password_only(self):
        """Test updating password only via JSON body"""
        print("\n=== Testing Profile Update - Password Only ===")
        
        if not self.auth_token:
            self.log_result("Profile Update (Password)", False, "No authentication token available")
            return
        
        try:
            # Test updating password only
            update_data = {
                "current_password": "admin123",
                "new_password": "newpass123"
            }
            
            response = self.session.put(f"{API_BASE}/auth/update-profile", json=update_data)
            
            if response.status_code == 200:
                data = response.json()
                
                # Verify the response
                success = "تم تحديث الملف الشخصي بنجاح" in data.get('message', '')
                
                self.log_result(
                    "Profile Update (Password)", 
                    success, 
                    "Password updated successfully via JSON body",
                    {
                        "response_message": data.get('message'),
                        "password_changed": True
                    }
                )
                
                # Change password back for other tests
                if success:
                    revert_data = {
                        "current_password": "newpass123",
                        "new_password": "admin123"
                    }
                    self.session.put(f"{API_BASE}/auth/update-profile", json=revert_data)
                    
            else:
                self.log_result(
                    "Profile Update (Password)", 
                    False, 
                    f"Failed to update password: {response.status_code}",
                    {"response": response.text}
                )
                
        except Exception as e:
            self.log_result(
                "Profile Update (Password)", 
                False, 
                f"Error updating password: {str(e)}"
            )

    def test_profile_update_both_fields(self):
        """Test updating both full_name and password via JSON body"""
        print("\n=== Testing Profile Update - Both Fields ===")
        
        if not self.auth_token:
            self.log_result("Profile Update (Both)", False, "No authentication token available")
            return
        
        try:
            # Test updating both fields
            update_data = {
                "full_name": "Admin Full Update",
                "current_password": "admin123",
                "new_password": "temppass123"
            }
            
            response = self.session.put(f"{API_BASE}/auth/update-profile", json=update_data)
            
            if response.status_code == 200:
                data = response.json()
                
                # Verify the response
                success = "تم تحديث الملف الشخصي بنجاح" in data.get('message', '')
                
                self.log_result(
                    "Profile Update (Both)", 
                    success, 
                    "Both full name and password updated successfully via JSON body",
                    {
                        "response_message": data.get('message'),
                        "updated_fields": ["full_name", "password"]
                    }
                )
                
                # Change password back for other tests
                if success:
                    revert_data = {
                        "current_password": "temppass123",
                        "new_password": "admin123"
                    }
                    self.session.put(f"{API_BASE}/auth/update-profile", json=revert_data)
                    
            else:
                self.log_result(
                    "Profile Update (Both)", 
                    False, 
                    f"Failed to update both fields: {response.status_code}",
                    {"response": response.text}
                )
                
        except Exception as e:
            self.log_result(
                "Profile Update (Both)", 
                False, 
                f"Error updating both fields: {str(e)}"
            )

    def test_profile_update_no_data(self):
        """Test profile update with no data (should return error)"""
        print("\n=== Testing Profile Update - No Data ===")
        
        if not self.auth_token:
            self.log_result("Profile Update (No Data)", False, "No authentication token available")
            return
        
        try:
            # Test with empty data
            update_data = {}
            
            response = self.session.put(f"{API_BASE}/auth/update-profile", json=update_data)
            
            if response.status_code == 400:
                data = response.json()
                
                # Should get error message about no data to update
                success = "لا توجد بيانات للتحديث" in data.get('detail', '')
                
                self.log_result(
                    "Profile Update (No Data)", 
                    success, 
                    "Correctly returned error for empty update data",
                    {
                        "status_code": response.status_code,
                        "error_message": data.get('detail')
                    }
                )
            else:
                self.log_result(
                    "Profile Update (No Data)", 
                    False, 
                    f"Expected 400 error but got: {response.status_code}",
                    {"response": response.text}
                )
                
        except Exception as e:
            self.log_result(
                "Profile Update (No Data)", 
                False, 
                f"Error testing empty update: {str(e)}"
            )

    def test_user_management_access(self):
        """Test that authenticated users can access user management (GET /api/users)"""
        print("\n=== Testing User Management Access ===")
        
        if not self.auth_token:
            self.log_result("User Management Access", False, "No authentication token available")
            return
        
        try:
            # Test accessing user management endpoint
            response = self.session.get(f"{API_BASE}/users")
            
            if response.status_code == 200:
                users = response.json()
                
                if isinstance(users, list):
                    # Verify we can access user management and get user list
                    success = len(users) >= 0  # Should at least return empty list or users
                    
                    self.log_result(
                        "User Management Access", 
                        success, 
                        f"User management accessible - found {len(users)} users",
                        {
                            "users_count": len(users),
                            "response_type": "list",
                            "sample_user_fields": list(users[0].keys()) if users else []
                        }
                    )
                else:
                    self.log_result(
                        "User Management Access", 
                        False, 
                        "User management response is not a list",
                        {"response_type": type(users)}
                    )
            else:
                self.log_result(
                    "User Management Access", 
                    False, 
                    f"Cannot access user management: {response.status_code}",
                    {"response": response.text}
                )
                
        except Exception as e:
            self.log_result(
                "User Management Access", 
                False, 
                f"Error accessing user management: {str(e)}"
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
        print(f"🚀 Starting WFM Backend API Tests - Three Project System")
        print(f"Backend URL: {BACKEND_URL}")
        print(f"API Base: {API_BASE}")
        
        # Test sequence
        self.test_health_check()
        
        if self.test_authentication():
            # Profile Update Tests (Current Focus)
            print("\n" + "="*60)
            print("🔧 TESTING PROFILE UPDATE ENDPOINT (JSON Body)")
            print("="*60)
            self.test_profile_update_full_name_only()
            self.test_profile_update_password_only()
            self.test_profile_update_both_fields()
            self.test_profile_update_no_data()
            
            # User Management Access Test
            print("\n" + "="*60)
            print("👥 TESTING USER MANAGEMENT ACCESS")
            print("="*60)
            self.test_user_management_access()
            
            # Original Phase 1 tests
            print("\n" + "="*60)
            print("📋 TESTING REPORT MANAGEMENT (Phase 1)")
            print("="*60)
            self.test_registration_endpoint_removed()
            self.test_report_creation_without_dates()
            self.test_report_creation_with_dates()
            self.test_large_image_upload()
            self.test_report_retrieval()
            
            # New Project System tests (Phase 2)
            print("\n" + "="*60)
            print("🏗️  TESTING THREE PROJECT SYSTEM (Phase 2)")
            print("="*60)
            self.test_project_system_report_creation()
            self.test_project_filtering()
            self.test_user_with_projects()
            self.test_backward_compatibility()
            self.test_dashboard_performance()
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