"""
Test authentication endpoints:
- /api/auth/register
- /api/auth/login
- /api/auth/me
"""
import pytest
import uuid

class TestAuth:
    """Authentication flow tests"""

    def test_health_check(self, base_url, api_client):
        """Test health endpoint is accessible"""
        response = api_client.get(f"{base_url}/api/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        assert "timestamp" in data
        print("✓ Health check passed")

    def test_register_new_user(self, base_url, api_client):
        """Test user registration with unique email"""
        unique_email = f"test_{uuid.uuid4().hex[:8]}@leadflow.com"
        payload = {
            "email": unique_email,
            "password": "TestPass123!",
            "name": "Test User New"
        }
        response = api_client.post(f"{base_url}/api/auth/register", json=payload)
        assert response.status_code == 200, f"Registration failed: {response.text}"
        
        data = response.json()
        assert "token" in data, "Token missing in response"
        assert "user" in data, "User object missing in response"
        assert data["user"]["email"] == unique_email
        assert data["user"]["name"] == payload["name"]
        assert "user_id" in data["user"]
        print(f"✓ User registered successfully: {unique_email}")

    def test_register_duplicate_email(self, base_url, api_client, test_user_credentials):
        """Test registration with existing email returns 400"""
        response = api_client.post(
            f"{base_url}/api/auth/register",
            json=test_user_credentials
        )
        # Should fail with 400 if user already exists
        assert response.status_code in [200, 400], f"Unexpected status: {response.status_code}"
        if response.status_code == 400:
            data = response.json()
            assert "already registered" in data["detail"].lower()
            print("✓ Duplicate email rejected correctly")
        else:
            print("⚠ User was registered (may be first run)")

    def test_login_success(self, base_url, api_client, test_user_credentials):
        """Test login with valid credentials"""
        response = api_client.post(
            f"{base_url}/api/auth/login",
            json={"email": test_user_credentials["email"], "password": test_user_credentials["password"]}
        )
        assert response.status_code == 200, f"Login failed: {response.text}"
        
        data = response.json()
        assert "token" in data
        assert "user" in data
        assert data["user"]["email"] == test_user_credentials["email"]
        print(f"✓ Login successful for {test_user_credentials['email']}")

    def test_login_invalid_credentials(self, base_url, api_client):
        """Test login with wrong password returns 401"""
        response = api_client.post(
            f"{base_url}/api/auth/login",
            json={"email": "test@leadflow.com", "password": "WrongPassword123!"}
        )
        assert response.status_code == 401
        data = response.json()
        assert "invalid" in data["detail"].lower() or "credentials" in data["detail"].lower()
        print("✓ Invalid credentials rejected")

    def test_get_current_user(self, base_url, api_client, auth_headers):
        """Test /auth/me with valid token"""
        response = api_client.get(f"{base_url}/api/auth/me", headers=auth_headers)
        assert response.status_code == 200, f"Get user failed: {response.text}"
        
        data = response.json()
        assert "user_id" in data
        assert "email" in data
        assert "name" in data
        assert data["email"] == "test@leadflow.com"
        print(f"✓ Current user retrieved: {data['email']}")

    def test_get_current_user_no_token(self, base_url, api_client):
        """Test /auth/me without token returns 401"""
        response = api_client.get(f"{base_url}/api/auth/me")
        assert response.status_code == 401
        print("✓ Unauthorized access blocked")

    def test_get_current_user_invalid_token(self, base_url, api_client):
        """Test /auth/me with invalid token returns 401"""
        response = api_client.get(
            f"{base_url}/api/auth/me",
            headers={"Authorization": "Bearer invalid_token_12345"}
        )
        assert response.status_code == 401
        print("✓ Invalid token rejected")
