"""
Test leads CRUD endpoints:
- GET /api/leads (list with filters)
- GET /api/leads/{lead_id}
- POST /api/leads (create)
- PUT /api/leads/{lead_id} (update)
- DELETE /api/leads/{lead_id}
"""
import pytest

class TestLeads:
    """Leads CRUD operations"""

    @pytest.fixture(scope="class")
    def created_lead_id(self, base_url, api_client, auth_headers):
        """Create a test lead and return its ID for other tests"""
        payload = {
            "first_name": "TEST_John",
            "last_name": "TEST_Doe",
            "email": "test_john.doe@testcompany.com",
            "phone": "+1-555-9999",
            "company": "Test Company Inc",
            "job_title": "Test Manager",
            "source": "manual",
            "score": 50,
            "lifecycle_stage": "lead",
            "status": "new",
            "notes": "Test lead for pytest"
        }
        response = api_client.post(f"{base_url}/api/leads", json=payload, headers=auth_headers)
        assert response.status_code == 200
        lead_id = response.json()["lead_id"]
        yield lead_id
        # Cleanup: delete the test lead
        api_client.delete(f"{base_url}/api/leads/{lead_id}", headers=auth_headers)

    def test_create_lead(self, base_url, api_client, auth_headers):
        """Test creating a new lead"""
        payload = {
            "first_name": "TEST_Sarah",
            "last_name": "TEST_Smith",
            "email": "test_sarah.smith@example.com",
            "phone": "+1-555-1234",
            "company": "Example Corp",
            "job_title": "VP Sales",
            "source": "website",
            "score": 75,
            "lifecycle_stage": "marketing_qualified",
            "status": "contacted"
        }
        response = api_client.post(f"{base_url}/api/leads", json=payload, headers=auth_headers)
        assert response.status_code == 200, f"Create lead failed: {response.text}"
        
        data = response.json()
        assert "lead_id" in data
        assert data["first_name"] == payload["first_name"]
        assert data["email"] == payload["email"]
        assert data["score"] == payload["score"]
        assert data["lifecycle_stage"] == payload["lifecycle_stage"]
        
        # Verify persistence with GET
        lead_id = data["lead_id"]
        get_resp = api_client.get(f"{base_url}/api/leads/{lead_id}", headers=auth_headers)
        assert get_resp.status_code == 200
        get_data = get_resp.json()
        assert get_data["email"] == payload["email"]
        print(f"✓ Lead created and verified: {lead_id}")
        
        # Cleanup
        api_client.delete(f"{base_url}/api/leads/{lead_id}", headers=auth_headers)

    def test_get_leads_list(self, base_url, api_client, auth_headers):
        """Test getting list of leads"""
        response = api_client.get(f"{base_url}/api/leads", headers=auth_headers)
        assert response.status_code == 200, f"Get leads failed: {response.text}"
        
        data = response.json()
        assert "leads" in data
        assert "total" in data
        assert isinstance(data["leads"], list)
        assert data["total"] >= 0
        print(f"✓ Leads list retrieved: {data['total']} total leads")

    def test_get_leads_with_search(self, base_url, api_client, auth_headers, created_lead_id):
        """Test leads search filter"""
        response = api_client.get(
            f"{base_url}/api/leads?search=TEST_John",
            headers=auth_headers
        )
        assert response.status_code == 200
        data = response.json()
        assert len(data["leads"]) > 0
        # Verify search result contains our test lead
        found = any(lead["lead_id"] == created_lead_id for lead in data["leads"])
        assert found, "Created lead not found in search results"
        print("✓ Lead search working")

    def test_get_leads_with_filters(self, base_url, api_client, auth_headers):
        """Test leads with status and lifecycle filters"""
        response = api_client.get(
            f"{base_url}/api/leads?status=new&lifecycle_stage=lead",
            headers=auth_headers
        )
        assert response.status_code == 200
        data = response.json()
        assert "leads" in data
        print(f"✓ Filtered leads: {len(data['leads'])} results")

    def test_get_single_lead(self, base_url, api_client, auth_headers, created_lead_id):
        """Test getting a single lead by ID"""
        response = api_client.get(f"{base_url}/api/leads/{created_lead_id}", headers=auth_headers)
        assert response.status_code == 200, f"Get lead failed: {response.text}"
        
        data = response.json()
        assert data["lead_id"] == created_lead_id
        assert data["first_name"] == "TEST_John"
        assert data["email"] == "test_john.doe@testcompany.com"
        print(f"✓ Single lead retrieved: {created_lead_id}")

    def test_get_nonexistent_lead(self, base_url, api_client, auth_headers):
        """Test getting a lead that doesn't exist returns 404"""
        response = api_client.get(f"{base_url}/api/leads/lead_nonexistent123", headers=auth_headers)
        assert response.status_code == 404
        print("✓ Nonexistent lead returns 404")

    def test_update_lead(self, base_url, api_client, auth_headers, created_lead_id):
        """Test updating a lead"""
        update_payload = {
            "score": 85,
            "status": "qualified",
            "notes": "Updated via pytest"
        }
        response = api_client.put(
            f"{base_url}/api/leads/{created_lead_id}",
            json=update_payload,
            headers=auth_headers
        )
        assert response.status_code == 200, f"Update lead failed: {response.text}"
        
        data = response.json()
        assert data["score"] == 85
        assert data["status"] == "qualified"
        assert data["notes"] == "Updated via pytest"
        
        # Verify persistence
        get_resp = api_client.get(f"{base_url}/api/leads/{created_lead_id}", headers=auth_headers)
        assert get_resp.status_code == 200
        get_data = get_resp.json()
        assert get_data["score"] == 85
        assert get_data["status"] == "qualified"
        print(f"✓ Lead updated and verified: {created_lead_id}")

    def test_delete_lead(self, base_url, api_client, auth_headers):
        """Test deleting a lead"""
        # Create a lead to delete
        payload = {
            "first_name": "TEST_ToDelete",
            "last_name": "TEST_User",
            "email": "test_delete@example.com",
            "score": 10
        }
        create_resp = api_client.post(f"{base_url}/api/leads", json=payload, headers=auth_headers)
        assert create_resp.status_code == 200
        lead_id = create_resp.json()["lead_id"]
        
        # Delete the lead
        delete_resp = api_client.delete(f"{base_url}/api/leads/{lead_id}", headers=auth_headers)
        assert delete_resp.status_code == 200
        
        # Verify deletion
        get_resp = api_client.get(f"{base_url}/api/leads/{lead_id}", headers=auth_headers)
        assert get_resp.status_code == 404
        print(f"✓ Lead deleted and verified: {lead_id}")

    def test_create_lead_without_auth(self, base_url, api_client):
        """Test creating lead without auth returns 401"""
        payload = {"first_name": "Test", "last_name": "User", "email": "test@example.com"}
        response = api_client.post(f"{base_url}/api/leads", json=payload)
        assert response.status_code == 401
        print("✓ Unauthorized lead creation blocked")
