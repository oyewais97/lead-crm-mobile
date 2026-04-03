import pytest
import requests
import os

@pytest.fixture(scope="session")
def base_url():
    """Get base URL from environment"""
    url = os.environ.get('EXPO_PUBLIC_BACKEND_URL', '').rstrip('/')
    if not url:
        pytest.fail("EXPO_PUBLIC_BACKEND_URL not set in environment")
    return url

@pytest.fixture(scope="session")
def api_client():
    """Shared requests session"""
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})
    return session

@pytest.fixture(scope="session")
def test_user_credentials():
    """Test user credentials from test_credentials.md"""
    return {
        "email": "test@leadflow.com",
        "password": "Test123!",
        "name": "Test User"
    }

@pytest.fixture(scope="session")
def auth_token(base_url, api_client, test_user_credentials):
    """Get auth token for test user (login or register if needed)"""
    # Try login first
    resp = api_client.post(
        f"{base_url}/api/auth/login",
        json={"email": test_user_credentials["email"], "password": test_user_credentials["password"]}
    )
    if resp.status_code == 200:
        return resp.json()["token"]
    
    # If login fails, try register
    resp = api_client.post(
        f"{base_url}/api/auth/register",
        json=test_user_credentials
    )
    if resp.status_code == 200:
        return resp.json()["token"]
    
    pytest.fail(f"Could not authenticate test user: {resp.status_code} - {resp.text}")

@pytest.fixture(scope="session")
def auth_headers(auth_token):
    """Headers with auth token"""
    return {"Authorization": f"Bearer {auth_token}"}
