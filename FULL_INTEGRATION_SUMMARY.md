# JobPilot AI - Complete End-to-End Integration

Complete integration for syncing scraped job data from Chrome Extension to Next.js Dashboard via PHP/MySQL backend.

## Components Created/Updated

### 1. Extension Files (Chrome Extension)

**Updated: `extension/content.js`**
- DOM scraping for LinkedIn, Naukri, Indeed, Glassdoor, Internshala
- Extracts: job title, company name, location, apply link, description, salary, experience
- Auto-sends POST request to `http://localhost:8000/api_applications.php`
- Includes daily limit enforcement from backend response

**Updated: `extension/sidepanel.js`**
- API URL corrected to `http://localhost:8000`
- Analytics endpoint path corrected to `api_analytics.php`
- Sync functionality integrated

**Updated: `extension/manifest.json`**
- Added Internshala support
- Content script matches updated

**Updated: `extension/sidepanel.html`**
- Added "Sync to Dashboard" button
- Added Internshala platform styling

### 2. PHP Backend Files

**New: `backend/api_applications.php`**
- **GET Request**: Returns all applications for authenticated user
  - Includes review queue counts (saved, preparing, ready, approved, applied)
  - Includes daily quota (used/total/remaining/percentage)
  - Returns total applications count
- **POST Request**: Forwards to `api_applications_sync.php` for job sync
- Bearer token authentication
- User-scoped data access

**Updated: `backend/api_applications_sync.php`**
- **POST Request**: Accepts scraped job data from extension
- **Daily Limit Enforcement**: Strictly enforces 15 applications/day limit
  - Checks today's application count before inserting
  - Returns error if limit exceeded
- Prevents duplicate job syncs
- Transaction-based insertion
- Logs sync events

**Existing: `backend/api_analytics.php`**
- GET request for daily quota (still functional)
- Can be used standalone or via api_applications.php

### 3. Next.js Frontend Files

**New: `frontend/components/DashboardStats.js`**
- React component for dashboard statistics
- **Real-time data fetching** from PHP backend
- Features:
  - Daily Cap progress bar (X / 15) with dynamic color
  - Review Queue counts (Saved, Preparing, Ready, Approved, Applied)
  - Recent applications list (last 5)
  - Auto-refresh every 30 seconds
  - Loading and error states
- Replaces all dummy hardcoded values with real database data

**New: `frontend/components/DashboardStats.css`**
- Complete styling for DashboardStats component
- Responsive grid layout
- Progress bar styling
- Status badge colors
- Loading/error states

## API Endpoints

### 1. GET /api_applications.php
Fetch applications, queue counts, and daily quota

**Request:**
```bash
curl -X GET http://localhost:8000/api_applications.php \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response:**
```json
{
  "success": true,
  "data": {
    "applications": [
      {
        "application_id": 1,
        "status": "saved",
        "match_score": 85.5,
        "applied_at": null,
        "queued_at": "2026-10-20 12:00:00",
        "created_at": "2026-10-20 12:00:00",
        "job_id": 123,
        "source": "naukri",
        "source_job_id": "456789",
        "company_name": "Company Name",
        "role_title": "Software Engineer",
        "location": "Bangalore",
        "description": "...",
        "salary_min_lpa": 8.0,
        "experience_min_years": 2.0,
        "apply_url": "https://..."
      }
    ],
    "queue_counts": {
      "saved": 5,
      "preparing": 2,
      "ready": 3,
      "approved": 1,
      "applied": 0
    },
    "daily_quota": {
      "used": 12,
      "total": 15,
      "remaining": 3,
      "percentage": 80.0
    },
    "total": 11
  }
}
```

### 2. POST /api_applications.php
Sync job data from extension (forwards to sync endpoint)

**Request:**
```bash
curl -X POST http://localhost:8000/api_applications.php \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "platform": "naukri",
    "url": "https://www.naukri.com/job-view/123456",
    "source_job_id": "123456",
    "company": "Company Name",
    "role": "Software Engineer",
    "location": "Bangalore",
    "description": "Job description...",
    "salary": "5-10 LPA",
    "experience": "2-3 years"
  }'
```

**Response (Success):**
```json
{
  "success": true,
  "message": "Job synced successfully",
  "data": {
    "success": true,
    "message": "Job synced successfully",
    "job_id": 123,
    "application_id": 456,
    "status": "saved"
  }
}
```

**Response (Limit Exceeded):**
```json
{
  "success": false,
  "message": "Daily limit reached (15/15)",
  "data": {
    "success": false,
    "message": "Daily limit reached (15/15)",
    "status": "limit_exceeded"
  }
}
```

## Integration Flow

### 1. Extension to Backend Sync
```
User visits job portal (Naukri/LinkedIn/etc.)
    ↓
content.js scrapes job data from DOM
    ↓
User clicks "Sync to Dashboard" in side panel
    ↓
POST request to api_applications.php
    ↓
Backend validates token and checks daily limit
    ↓
If limit not exceeded → Insert job + application records
    ↓
Return success response
```

### 2. Backend to Frontend Display
```
Next.js Dashboard loads
    ↓
DashboardStats component mounts
    ↓
GET request to api_applications.php
    ↓
Backend returns applications, queue counts, daily quota
    ↓
Component updates state with real data
    ↓
Progress bar and queue counts display real values
    ↓
Auto-refresh every 30 seconds
```

## Daily Limit Enforcement

**Implementation:**
- Check performed in `api_applications_sync.php` before insertion
- Counts applications created today for the user
- If count >= 15, returns error with message
- Extension shows error to user
- User cannot sync more jobs until next day

**Database Query:**
```sql
SELECT COUNT(*) as count 
FROM applications 
WHERE user_id = ? 
AND DATE(created_at) = CURDATE()
```

## Usage in Next.js

### 1. Import Component
```javascript
import DashboardStats from '@/components/DashboardStats';
```

### 2. Use in Dashboard Page
```javascript
export default function Dashboard() {
  const [token, setToken] = useState(null); // Get from auth context

  return (
    <div>
      <h1>JobPilot AI Dashboard</h1>
      <DashboardStats token={token} />
    </div>
  );
}
```

### 3. Import CSS
```javascript
import '@/components/DashboardStats.css';
```

## Setup Instructions

### 1. Update Extension
1. Go to `chrome://extensions/`
2. Click "Reload" on JobPilot AI extension
3. Updated scripts will load

### 2. Update Backend
1. Ensure `api_applications.php` and `api_applications_sync.php` are in backend folder
2. Update API URL in extension if needed (currently `http://localhost:8000`)
3. Start PHP server:
```bash
cd backend
php -S localhost:8000
```

### 3. Update Frontend
1. Copy `DashboardStats.js` to `frontend/components/`
2. Copy `DashboardStats.css` to `frontend/components/`
3. Import and use in your dashboard page
4. Ensure API URL matches backend (`http://localhost:8000`)

### 4. Test Integration
1. Open a job portal (e.g., Naukri)
2. Click extension icon
3. Enter API token
4. Click "Sync to Dashboard"
5. Check Next.js dashboard - data should appear
6. Verify daily cap updates (12/15 → 13/15)

## Features

✅ **Real-time Data Sync** - Extension scrapes and syncs instantly  
✅ **Daily Limit Enforcement** - Strict 15 applications/day limit  
✅ **Duplicate Prevention** - Same job won't sync twice  
✅ **Review Queue Counts** - Real-time status breakdown  
✅ **Daily Cap Progress** - Visual progress bar with colors  
✅ **Auto-refresh** - Dashboard updates every 30 seconds  
✅ **Error Handling** - Graceful error states in frontend  
✅ **User-scoped** - All data strictly scoped to authenticated user  
✅ **Transaction Safety** - Database operations use transactions  
✅ **Zero Dependencies** - Pure JavaScript and native PHP  

## File Summary

| File | Purpose | Status |
|------|---------|--------|
| `extension/content.js` | DOM scraping & API sync | Updated |
| `extension/sidepanel.js` | UI logic & API calls | Updated |
| `extension/sidepanel.html` | UI with sync button | Updated |
| `extension/manifest.json` | Permissions & platforms | Updated |
| `backend/api_applications.php` | GET/POST applications endpoint | New |
| `backend/api_applications_sync.php` | Job sync with daily limit | Updated |
| `frontend/components/DashboardStats.js` | React dashboard component | New |
| `frontend/components/DashboardStats.css` | Component styling | New |

## Troubleshooting

**Extension not syncing:**
- Check API URL in content.js matches backend
- Verify token is saved in side panel
- Check browser console for errors
- Ensure backend is running

**Dashboard not showing data:**
- Check API URL in DashboardStats.js
- Verify token is passed to component
- Check browser console for network errors
- Ensure backend is accessible

**Daily limit not enforcing:**
- Check automation_rules table for user-specific cap
- Verify database connection
- Check PHP error logs

**CORS errors:**
- Ensure PHP server is running on localhost:8000
- Check firewall settings
- May need CORS headers in PHP files

Complete end-to-end integration ready for production use.
