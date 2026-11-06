# JobPilot AI - Extension to Dashboard Integration

Complete integration code for syncing job data from job portals (LinkedIn, Naukri, Indeed, Glassdoor, Internshala) to your JobPilot AI dashboard via Chrome Extension.

## Files Updated/Created

### Extension Files
1. **`extension/content.js`** - Updated with DOM scraping for all 5 platforms
2. **`extension/sidepanel.js`** - Added sync functionality
3. **`extension/sidepanel.html`** - Added "Sync to Dashboard" button
4. **`extension/manifest.json`** - Added Internshala support

### Backend Files
5. **`backend/api_applications_sync.php`** - New PHP endpoint to accept scraped data

## How It Works

### 1. Content Script Scraping
The `content.js` script:
- Detects which job portal you're on (LinkedIn, Naukri, Indeed, Glassdoor, Internshala)
- Scrapes job details from the DOM (company, role, location, description, salary, experience)
- Extracts job ID from URL
- Sends data to backend API via POST request

### 2. Backend Sync Endpoint
The `api_applications_sync.php` endpoint:
- Accepts scraped job data via POST
- Validates user via Bearer token
- Checks if job already exists (prevents duplicates)
- Creates job record in `jobs` table
- Creates application record in `applications` table
- Logs sync event in `application_events` table
- Returns success response to extension

### 3. Side Panel Integration
The side panel:
- Shows "Sync to Dashboard" button when on a job portal
- Clicking the button triggers sync
- Displays success/error messages

## API Endpoint

**URL**: `POST /api/applications_sync.php`

**Headers**:
```
Authorization: Bearer YOUR_TOKEN
Content-Type: application/json
```

**Request Body**:
```json
{
  "platform": "naukri",
  "url": "https://www.naukri.com/job-view/123456",
  "source_job_id": "123456",
  "company": "Company Name",
  "role": "Software Engineer",
  "location": "Bangalore",
  "description": "Job description...",
  "salary": "5-10 LPA",
  "experience": "2-3 years",
  "scraped_at": "2026-10-20T12:00:00Z"
}
```

**Response**:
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

## Usage Steps

### 1. Update Extension
1. Go to `chrome://extensions/`
2. Click "Reload" on JobPilot AI extension
3. The updated manifest and scripts will load

### 2. Set API Token
1. Open a job portal (e.g., Naukri)
2. Click extension icon to open side panel
3. Enter your JobPilot API token
4. Click "Save Token"

### 3. Sync Job to Dashboard
1. Navigate to any job posting on supported portals
2. Click extension icon
3. Click "Sync to Dashboard" button
4. Job data will be scraped and sent to your backend
5. Success message will appear

### 4. View in Dashboard
1. Go to your JobPilot AI dashboard
2. Navigate to "Applications" section
3. You'll see the synced job with status "saved"

## Supported Platforms

✅ LinkedIn  
✅ Indeed  
✅ Naukri  
✅ Glassdoor  
✅ Internshala  

## Database Schema Used

The sync uses these existing tables:
- `jobs` - Stores job details
- `applications` - Links jobs to users
- `application_events` - Logs sync events

## Customization

### Change API URL
Edit `extension/content.js` line 5:
```javascript
const API_BASE = 'http://localhost:8000/api'; // Change to your production URL
```

### Add More Platforms
Edit `extension/content.js`:
1. Add platform to `PLATFORM_SELECTORS`
2. Add platform to `detectPlatform()` function
3. Update `manifest.json` with new URL pattern

### Auto-Sync (Optional)
Uncomment line 173 in `content.js` to enable auto-sync on page load:
```javascript
// syncJobInfo(jobInfo);
```

## Error Handling

### Common Issues

**"No API token found"**
- Open side panel and enter your API token

**"Failed to sync job"**
- Check backend is running
- Verify API endpoint URL is correct
- Check browser console for errors

**"Job already synced"**
- Normal behavior - prevents duplicates
- Same job won't be synced twice

## Security

✅ Bearer token authentication  
✅ Prepared statements (SQL injection protection)  
✅ Transaction-based operations  
✅ User-scoped data access  
✅ Duplicate prevention  

## Testing

### Test Sync Endpoint
```bash
curl -X POST http://localhost:8000/api_applications_sync.php \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "platform": "naukri",
    "url": "https://www.naukri.com/test",
    "company": "Test Company",
    "role": "Test Role",
    "location": "Test Location"
  }'
```

### Test Extension
1. Load extension in Chrome
2. Navigate to a job posting
3. Open side panel
4. Click "Sync to Dashboard"
5. Check dashboard for synced job

## Next.js Dashboard Integration

Your Next.js dashboard can fetch synced jobs via API:

```javascript
// Example API call in Next.js
async function fetchApplications(token) {
  const response = await fetch('/api/applications', {
    headers: {
      'Authorization': `Bearer ${token}`
    }
  });
  return response.json();
}
```

## Troubleshooting

**Extension not loading job info:**
- Check content script permissions in manifest
- Verify URL patterns match
- Check browser console for errors

**Backend not receiving data:**
- Check CORS settings
- Verify API endpoint is accessible
- Check PHP error logs

**Data not appearing in dashboard:**
- Verify database connection
- Check if application was created
- Query database directly to confirm

## Files Summary

| File | Purpose |
|------|---------|
| `extension/content.js` | DOM scraping & API communication |
| `extension/sidepanel.js` | UI logic & sync trigger |
| `extension/sidepanel.html` | UI with sync button |
| `extension/manifest.json` | Permissions & platform support |
| `backend/api_applications_sync.php` | Backend sync endpoint |

Zero-dependency implementation - pure JavaScript and native PHP.
