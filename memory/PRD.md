# LeadFlow CRM - Product Requirements Document

## Overview
AI-powered lead generation CRM with native HubSpot integration, AI voice agent orchestration (VAPI + Twilio), and unified activity tracking across calls, emails, and form fills.

## Tech Stack
- **Frontend**: Expo React Native (SDK 54) with expo-router
- **Backend**: FastAPI with MongoDB (motor async driver)
- **AI**: OpenAI GPT-5.2 via emergentintegrations library
- **Auth**: JWT + Emergent Google OAuth (both methods)
- **Integrations**: HubSpot CRM API, VAPI Voice AI, Twilio

## Core Features

### 1. Authentication
- JWT-based email/password registration and login
- Google OAuth via Emergent Auth service
- Session management with 7-day expiry
- Protected routes with token validation

### 2. Dashboard
- Total leads, calls, hot leads, won deals stats
- Pipeline overview (subscriber → evangelist)
- Call outcome distribution
- Recent activity feed
- Seed data for quick start

### 3. Lead Management
- Full CRUD with all HubSpot fields (source, score, lifecycle stage, email opens, meetings, notes, tasks)
- Search and filter by name, email, company, status, score
- Lifecycle stages: subscriber, lead, MQL, SQL, opportunity, customer, evangelist
- Status tracking: new, contacted, qualified, proposal, won, lost

### 4. AI Voice Agent
- Call initiation via VAPI AI Agent or Twilio
- Call outcome tracking: answered, voicemail, interested, not interested, callback scheduled
- Call transcript storage and display
- Recording URL storage with playback UI (waveform visualization)
- AI summary generation for calls

### 5. AI Analysis (OpenAI GPT-5.2)
- Lead quality score recommendation
- Next action suggestions
- Contact approach optimization
- Risk assessment
- Personalized talking points
- Call flow script generation

### 6. HubSpot Two-Way Sync
- Pull contacts from HubSpot into CRM
- Push local leads to HubSpot
- Bidirectional sync support
- Connection status checking
- Configurable via Settings (client provides Private App Access Token)

### 7. Unified Activity Timeline
- Activity types: calls, emails, notes, meetings, tasks, form fills, HubSpot syncs
- Chronological timeline view per lead
- Color-coded activity icons
- Searchable across all records

### 8. Reporting API
- Dashboard stats endpoint
- Call reports with period filtering
- Lead reports with source distribution
- Average score aggregation

### 9. Settings & Integrations
- HubSpot CRM configuration (Private App Access Token)
- VAPI Voice Agent configuration (API Key, Assistant ID)
- Twilio configuration (Account SID, Auth Token, Phone Number)
- Dark/Light mode toggle
- User profile display
- Secure credential storage (masked display)

## API Endpoints
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `GET /api/auth/session` - Google OAuth session exchange
- `GET /api/auth/me` - Current user
- `POST /api/auth/logout` - Logout
- `GET/POST /api/leads` - List/Create leads
- `GET/PUT/DELETE /api/leads/{id}` - Lead CRUD
- `GET/POST /api/calls` - List/Create calls
- `PUT /api/calls/{id}/outcome` - Update call outcome
- `PUT /api/calls/{id}/transcript` - Update transcript/recording
- `GET/POST /api/activities` - List/Create activities
- `GET/POST /api/settings/integrations` - Integration configs
- `POST /api/hubspot/sync` - Trigger HubSpot sync
- `GET /api/hubspot/status` - Check HubSpot connection
- `POST /api/ai/analyze-lead/{id}` - AI lead analysis
- `POST /api/ai/suggest-call-flow/{id}` - AI call flow generation
- `GET /api/reports/dashboard` - Dashboard stats
- `GET /api/reports/calls` - Call reports
- `GET /api/reports/leads` - Lead reports
- `POST /api/seed` - Seed sample data

## Design
- Swiss high-contrast archetype
- Blue (#0055FF) primary, Red (#FF3366) accent, White backgrounds
- Dark mode: #09090B background, #3377FF primary, #FF4D79 accent
- Sharp borders (rounded-sm/md), flat components, structural grids
- 8pt grid spacing system
