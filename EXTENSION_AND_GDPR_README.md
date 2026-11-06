# JobPilot AI - Browser Extension & GDPR Endpoints

Zero-dependency implementation for JobPilot AI browser extension and GDPR compliance endpoints.

## Browser Extension (Manifest V3)

### Files Created

1. **`extension/manifest.json`** - Extension manifest
2. **`extension/sidepanel.html`** - Side panel UI
3. **`extension/sidepanel.js`** - Side panel logic
4. **`extension/content.js`** - Content script for form filling
5. **`extension/background.js`** - Background service worker

### Features

✅ **Platform Support**: LinkedIn, Indeed, Naukri, Glassdoor  
✅ **Auto-Detection**: Automatically detects job information from pages  
✅ **Form Filling**: Assists with manual form filling  
✅ **Daily Quota Display**: Shows application quota (e.g., 12/15)  
✅ **Zero Dependencies**: Pure vanilla JavaScript, no npm or build tools  

### Installation

1. Open Chrome/Edge and go to `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked"
4. Select the `extension` folder

### Usage

1. Navigate to LinkedIn, Indeed, Naukri, or Glassdoor
2. Click the extension icon to open the side panel
3. Enter your JobPilot API token
4. The extension will auto-detect job information
5. Use "Fill Form Fields" to assist with applications

### Platform Detection

The extension automatically detects which platform you're on and extracts:
- Company name
- Job role/title
- Location

### Form Filling

Click "Fill Form Fields" to auto-populate:
- Name
- Email
- Phone
- Cover letter

### API Configuration

Edit `sidepanel.js` line 5 to change the API URL:
```javascript
const API_BASE = 'http://localhost:8000/api'; // Change to your production URL
```

## PHP Endpoints

### Files Created

1. **`backend/api_analytics.php`** - Daily quota usage endpoint
2. **`backend/api_gdpr_export.php`** - GDPR data export (GET)
3. **`backend/api_gdpr_wipe.php`** - GDPR data wipe (DELETE)
4. **`backend/Dockerfile.minimal`** - Minimal production Dockerfile

### Analytics Endpoint

**Endpoint**: `GET /api_analytics.php`  
**Purpose**: Check daily quota usage for authenticated user  
**Authentication**: Bearer token in Authorization header

**Request**:
```bash
curl -X GET http://localhost:8000/api_analytics.php \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response**:
```json
{
  "success": true,
  "data": {
    "used": 12,
    "total": 15,
    "remaining": 3,
    "percentage": 80.0
  }
}
```

### GDPR Export Endpoint

**Endpoint**: `GET /api_gdpr_export.php`  
**Purpose**: Export all user data (GDPR compliance)  
**Authentication**: Bearer token in Authorization header

**Request**:
```bash
curl -X GET http://localhost:8000/api_gdpr_export.php \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response**:
```json
{
  "success": true,
  "data": {
    "user_id": 1,
    "export_timestamp": "2026-10-20 22:00:00",
    "tables": {
      "users": { ... },
      "user_profiles": { ... },
      "user_skills": [ ... ],
      "applications": [ ... ],
      ...
    }
  }
}
```

**Data Exported**:
- User profile information
- Skills and preferences
- All applications and answers
- Saved jobs
- Resumes
- Portal connections
- Automation rules
- All timestamps and metadata

### GDPR Wipe Endpoint

**Endpoint**: `DELETE /api_gdpr_wipe.php`  
**Purpose**: Complete user data deletion (GDPR right to be forgotten)  
**Authentication**: Bearer token in Authorization header

**Request**:
```bash
curl -X DELETE http://localhost:8000/api_gdpr_wipe.php \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response**:
```json
{
  "success": true,
  "message": "User data successfully deleted",
  "data": {
    "success": true,
    "deleted_tables": {
      "application_answers": 5,
      "application_events": 10,
      "applications": 3,
      "saved_jobs": 7,
      "user_skills": 8,
      "answer_bank": 12,
      "automation_rule_terms": 4,
      "automation_rules": 1,
      "job_preferences": 1,
      "notification_preferences": 1,
      "portal_connections": 2,
      "user_profiles": 1,
      "resumes": 3,
      "login": 5,
      "forgot_password": 2,
      "auth_tokens": 3,
      "users": 1
    },
    "total_records": 69
  }
}
```

**Safety Features**:
- Transaction-based deletion (all or nothing)
- Foreign key order respected
- Complete data removal including user account
- Irreversible operation

## Docker Deployment

### Minimal Production Dockerfile

**File**: `backend/Dockerfile.minimal`

**Build**:
```bash
cd backend
docker build -f Dockerfile.minimal -t jobpilot-backend .
```

**Run**:
```bash
docker run -p 80:80 \
  -e DB_HOST=your-db-host \
  -e DB_PORT=3306 \
  -e DB_NAME=jobpilot \
  -e DB_USER=root \
  -e DB_PASS=your-password \
  jobpilot-backend
```

**Features**:
- PHP 8.2 with Apache
- PDO MySQL extension
- mod_rewrite enabled
- Minimal dependencies
- Production-ready

## Environment Variables

All PHP scripts use these environment variables:

```bash
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=jobpilot
DB_USER=root
DB_PASS=
DB_CHARSET=utf8mb4
```

## Security Notes

✅ **Prepared Statements**: All SQL queries use PDO prepared statements  
✅ **Token Authentication**: SHA-256 hashed tokens with expiration  
✅ **User Scoped**: All operations strictly scoped to user_id  
✅ **Transaction Safety**: GDPR wipe uses transactions for atomicity  
✅ **No External Dependencies**: Pure native PHP and PDO  

## Integration with Existing Codebase

### Add to API Routes

Add these to your existing routing in `public/index.php`:

```php
// Analytics
$router->get('/api/analytics/quota', 'api_analytics.php');

// GDPR
$router->get('/api/gdpr/export', 'api_gdpr_export.php');
$router->delete('/api/gdpr/wipe', 'api_gdpr_wipe.php');
```

### Or Use as Standalone

Place PHP files in your web root and access directly:
- `http://yourdomain.com/api_analytics.php`
- `http://yourdomain.com/api_gdpr_export.php`
- `http://yourdomain.com/api_gdpr_wipe.php`

## Testing

### Test Extension

1. Load extension in Chrome
2. Navigate to a job posting on LinkedIn
3. Open side panel
4. Verify job info is detected
5. Test form filling

### Test Analytics

```bash
curl -X GET http://localhost:8000/api_analytics.php \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### Test GDPR Export

```bash
curl -X GET http://localhost:8000/api_gdpr_export.php \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### Test GDPR Wipe (CAUTION!)

```bash
curl -X DELETE http://localhost:8000/api_gdpr_wipe.php \
  -H "Authorization: Bearer YOUR_TOKEN"
```

## Requirements

- PHP 8.0+ with PDO MySQL extension
- MySQL/MariaDB database
- Chrome/Edge/Firefox (for extension)
- Docker (for containerized deployment)

## Zero Dependency Verification

✅ No npm install required  
✅ No composer packages required  
✅ No third-party frameworks  
✅ No build tools or bundlers  
✅ Pure Manifest V3  
✅ Pure vanilla JavaScript  
✅ Pure native PHP/PDO  
✅ Minimal Dockerfile with only essential extensions  

## File Structure

```
Jobpilot_ai/
├── extension/
│   ├── manifest.json
│   ├── sidepanel.html
│   ├── sidepanel.js
│   ├── content.js
│   └── background.js
├── backend/
│   ├── api_analytics.php
│   ├── api_gdpr_export.php
│   ├── api_gdpr_wipe.php
│   └── Dockerfile.minimal
└── EXTENSION_AND_GDPR_README.md
```
