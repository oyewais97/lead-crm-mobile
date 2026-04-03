"""
Test calls, activities, reports, settings, and seed endpoints
"""
import pytest

class TestCalls:
    """Call management tests"""

    @pytest.fixture(scope="class")
    def test_lead_for_calls(self, base_url, api_client, auth_headers):
        """Create a test lead for call tests"""
        payload = {
            "first_name": "TEST_CallLead",
            "last_name": "TEST_User",
            "email": "test_calllead@example.com",
            "phone": "+1-555-7777",
            "score": 60
        }
        response = api_client.post(f"{base_url}/api/leads", json=payload, headers=auth_headers)
        lead_id = response.json()["lead_id"]
        yield lead_id
        api_client.delete(f"{base_url}/api/leads/{lead_id}", headers=auth_headers)

    def test_create_call(self, base_url, api_client, auth_headers, test_lead_for_calls):
        """Test creating a call"""
        payload = {
            "lead_id": test_lead_for_calls,
            "direction": "outbound",
            "provider": "vapi",
            "phone_number": "+1-555-7777"
        }
        response = api_client.post(f"{base_url}/api/calls", json=payload, headers=auth_headers)
        assert response.status_code == 200, f"Create call failed: {response.text}"
        
        data = response.json()
        assert "call_id" in data
        assert data["lead_id"] == test_lead_for_calls
        assert data["direction"] == "outbound"
        assert data["provider"] == "vapi"
        assert data["status"] == "initiated"
        
        # Verify persistence
        call_id = data["call_id"]
        get_resp = api_client.get(f"{base_url}/api/calls/{call_id}", headers=auth_headers)
        assert get_resp.status_code == 200
        print(f"✓ Call created and verified: {call_id}")

    def test_get_calls_list(self, base_url, api_client, auth_headers):
        """Test getting list of calls"""
        response = api_client.get(f"{base_url}/api/calls", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert "calls" in data
        assert "total" in data
        print(f"✓ Calls list retrieved: {data['total']} total calls")

    def test_update_call_outcome(self, base_url, api_client, auth_headers, test_lead_for_calls):
        """Test updating call outcome"""
        # Create call
        create_payload = {
            "lead_id": test_lead_for_calls,
            "direction": "outbound",
            "provider": "twilio"
        }
        create_resp = api_client.post(f"{base_url}/api/calls", json=create_payload, headers=auth_headers)
        call_id = create_resp.json()["call_id"]
        
        # Update outcome
        outcome_payload = {
            "outcome": "interested",
            "notes": "Lead showed strong interest in product"
        }
        update_resp = api_client.put(
            f"{base_url}/api/calls/{call_id}/outcome",
            json=outcome_payload,
            headers=auth_headers
        )
        assert update_resp.status_code == 200
        
        data = update_resp.json()
        assert data["outcome"] == "interested"
        assert data["status"] == "completed"
        assert data["notes"] == outcome_payload["notes"]
        print(f"✓ Call outcome updated: {call_id}")


class TestActivities:
    """Activity tracking tests"""

    @pytest.fixture(scope="class")
    def test_lead_for_activities(self, base_url, api_client, auth_headers):
        """Create a test lead for activity tests"""
        payload = {
            "first_name": "TEST_ActivityLead",
            "last_name": "TEST_User",
            "email": "test_activitylead@example.com",
            "score": 40
        }
        response = api_client.post(f"{base_url}/api/leads", json=payload, headers=auth_headers)
        lead_id = response.json()["lead_id"]
        yield lead_id
        api_client.delete(f"{base_url}/api/leads/{lead_id}", headers=auth_headers)

    def test_create_activity(self, base_url, api_client, auth_headers, test_lead_for_activities):
        """Test creating an activity"""
        payload = {
            "lead_id": test_lead_for_activities,
            "activity_type": "email",
            "title": "Follow-up Email Sent",
            "description": "Sent product demo follow-up",
            "metadata": {"campaign": "demo_followup"}
        }
        response = api_client.post(f"{base_url}/api/activities", json=payload, headers=auth_headers)
        assert response.status_code == 200, f"Create activity failed: {response.text}"
        
        data = response.json()
        assert "activity_id" in data
        assert data["lead_id"] == test_lead_for_activities
        assert data["activity_type"] == "email"
        assert data["title"] == payload["title"]
        print(f"✓ Activity created: {data['activity_id']}")

    def test_get_activities_list(self, base_url, api_client, auth_headers):
        """Test getting list of activities"""
        response = api_client.get(f"{base_url}/api/activities", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert "activities" in data
        assert "total" in data
        print(f"✓ Activities list retrieved: {data['total']} total activities")

    def test_get_activities_by_lead(self, base_url, api_client, auth_headers, test_lead_for_activities):
        """Test filtering activities by lead_id"""
        response = api_client.get(
            f"{base_url}/api/activities?lead_id={test_lead_for_activities}",
            headers=auth_headers
        )
        assert response.status_code == 200
        data = response.json()
        # Should have at least the "Lead Created" activity
        assert len(data["activities"]) > 0
        print(f"✓ Activities filtered by lead: {len(data['activities'])} activities")


class TestReports:
    """Reporting endpoints tests"""

    def test_dashboard_stats(self, base_url, api_client, auth_headers):
        """Test dashboard statistics endpoint"""
        response = api_client.get(f"{base_url}/api/reports/dashboard", headers=auth_headers)
        assert response.status_code == 200, f"Dashboard stats failed: {response.text}"
        
        data = response.json()
        assert "total_leads" in data
        assert "pipeline_stages" in data
        assert "status_distribution" in data
        assert "total_calls" in data
        assert "call_outcomes" in data
        assert "recent_activities" in data
        assert "score_distribution" in data
        
        # Verify data types
        assert isinstance(data["total_leads"], int)
        assert isinstance(data["pipeline_stages"], dict)
        assert isinstance(data["recent_activities"], list)
        print(f"✓ Dashboard stats retrieved: {data['total_leads']} leads, {data['total_calls']} calls")

    def test_call_reports(self, base_url, api_client, auth_headers):
        """Test call reports endpoint"""
        response = api_client.get(f"{base_url}/api/reports/calls?period=30d", headers=auth_headers)
        assert response.status_code == 200
        
        data = response.json()
        assert "period" in data
        assert "total_calls" in data
        assert "outcomes" in data
        assert "avg_duration_seconds" in data
        print(f"✓ Call reports retrieved: {data['total_calls']} calls in {data['period']}")

    def test_lead_reports(self, base_url, api_client, auth_headers):
        """Test lead reports endpoint"""
        response = api_client.get(f"{base_url}/api/reports/leads", headers=auth_headers)
        assert response.status_code == 200
        
        data = response.json()
        assert "total_leads" in data
        assert "sources" in data
        assert "average_score" in data
        print(f"✓ Lead reports retrieved: {data['total_leads']} leads, avg score {data['average_score']}")


class TestSettings:
    """Settings and integrations tests"""

    def test_get_integrations(self, base_url, api_client, auth_headers):
        """Test getting integration configurations"""
        response = api_client.get(f"{base_url}/api/settings/integrations", headers=auth_headers)
        assert response.status_code == 200
        
        data = response.json()
        # Should have hubspot, vapi, twilio keys
        assert "hubspot" in data
        assert "vapi" in data
        assert "twilio" in data
        
        for provider in ["hubspot", "vapi", "twilio"]:
            assert "configured" in data[provider]
            assert "config" in data[provider]
        print("✓ Integration settings retrieved")

    def test_save_integration_config(self, base_url, api_client, auth_headers):
        """Test saving integration configuration"""
        payload = {
            "provider": "vapi",
            "config": {
                "api_key": "test_vapi_key_12345",
                "phone_number": "+1-555-0000"
            }
        }
        response = api_client.post(
            f"{base_url}/api/settings/integrations",
            json=payload,
            headers=auth_headers
        )
        assert response.status_code == 200
        
        data = response.json()
        assert data["provider"] == "vapi"
        assert "saved" in data["message"].lower()
        
        # Verify it was saved (keys should be masked)
        get_resp = api_client.get(f"{base_url}/api/settings/integrations", headers=auth_headers)
        get_data = get_resp.json()
        assert get_data["vapi"]["configured"] == True
        print("✓ Integration config saved and verified")


class TestSeedData:
    """Seed data endpoint test"""

    def test_seed_endpoint(self, base_url, api_client, auth_headers):
        """Test seed data endpoint (idempotent check)"""
        response = api_client.post(f"{base_url}/api/seed", headers=auth_headers)
        assert response.status_code == 200
        
        data = response.json()
        assert "message" in data
        # Should either create data or report existing data
        if "already exists" in data["message"]:
            assert "leads_count" in data
            print(f"✓ Seed data already exists: {data['leads_count']} leads")
        else:
            assert "leads_count" in data
            assert data["leads_count"] == 8
            print(f"✓ Seed data created: {data['leads_count']} leads")
