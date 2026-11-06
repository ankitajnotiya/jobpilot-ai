<?php

declare(strict_types=1);

require_once __DIR__ . '/src/DatabaseConnection.php';
require_once __DIR__ . '/src/Http/Middleware/AuthMiddleware.php';
if (is_file(__DIR__ . '/vendor/autoload.php')) {
    require_once __DIR__ . '/vendor/autoload.php';
}

use App\DatabaseConnection;
use App\Http\Middleware\AuthMiddleware;

header('Content-Type: application/json');

function parseResumeTextColumnExists(PDO $db): bool
{
    try {
        $db->query('SELECT resume_text FROM user_profiles LIMIT 0');
        return true;
    } catch (PDOException $e) {
        if ($e->getCode() === '42S22' && str_contains(strtolower($e->getMessage()), 'resume_text')) {
            return false;
        }
        throw $e;
    }
}

try {
    $db = DatabaseConnection::create();
    $hasResumeTextColumn = parseResumeTextColumnExists($db);
    $userId = (new AuthMiddleware())->requireUserId();
    if ($userId === 0) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Authentication required']);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['success' => false, 'error' => 'Method not allowed']);
        exit;
    }

    if (!isset($_FILES['resume'])) {
        $requestSize = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
        http_response_code($requestSize > 0 ? 413 : 400);
        echo json_encode([
            'success' => false,
            'error' => $requestSize > 0
                ? 'Resume exceeds the server upload size limit'
                : 'Resume file is required',
        ]);
        exit;
    }

    $file = $_FILES['resume'];
    if ($file['error'] !== UPLOAD_ERR_OK) {
        $uploadErrors = [
            UPLOAD_ERR_INI_SIZE => 'Resume exceeds the server upload size limit',
            UPLOAD_ERR_FORM_SIZE => 'Resume exceeds the upload size limit',
            UPLOAD_ERR_PARTIAL => 'Resume upload was incomplete; please try again',
            UPLOAD_ERR_NO_FILE => 'Resume file is required',
            UPLOAD_ERR_NO_TMP_DIR => 'Server upload directory is unavailable',
            UPLOAD_ERR_CANT_WRITE => 'Server could not save the uploaded resume',
            UPLOAD_ERR_EXTENSION => 'Server blocked the resume upload',
        ];
        http_response_code($file['error'] === UPLOAD_ERR_INI_SIZE || $file['error'] === UPLOAD_ERR_FORM_SIZE ? 413 : 400);
        echo json_encode(['success' => false, 'error' => $uploadErrors[$file['error']] ?? 'Resume upload failed']);
        exit;
    }

    $tmpPath = $file['tmp_name'];
    if (!is_uploaded_file($tmpPath)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'Invalid resume upload']);
        exit;
    }

    $extension = strtolower(pathinfo((string) $file['name'], PATHINFO_EXTENSION));
    if (!in_array($extension, ['pdf', 'docx'], true)) {
        http_response_code(415);
        echo json_encode(['success' => false, 'error' => 'Please upload a PDF or DOCX resume. Legacy DOC files are not supported.']);
        exit;
    }

    try {
        $text = extractResumeText($tmpPath, $extension);
    } catch (RuntimeException $e) {
        $unavailable = str_contains(strtolower($e->getMessage()), 'unavailable');
        http_response_code($unavailable ? 503 : 422);
        echo json_encode(['success' => false, 'error' => $e->getMessage()]);
        exit;
    }
    if (trim($text) === '') {
        http_response_code(422);
        echo json_encode(['success' => false, 'error' => 'No readable text was found. Please upload a text-based PDF or DOCX resume.']);
        exit;
    }

    // Extract information using regex patterns
    $parsedData = extractResumeData($text);

    $db->beginTransaction();
    $experienceYears = null;
    if (preg_match('/(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\b/i', (string) ($parsedData['experience'] ?? ''), $matches) === 1) {
        $experienceYears = (float) $matches[1];
    }
    if ($hasResumeTextColumn) {
        $profileStmt = $db->prepare("
            INSERT INTO user_profiles (user_id, professional_summary, resume_text, experience_years)
            VALUES (?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                professional_summary = COALESCE(NULLIF(VALUES(professional_summary), ''), professional_summary),
                resume_text = VALUES(resume_text),
                experience_years = COALESCE(VALUES(experience_years), experience_years)
        ");
        $profileStmt->execute([$userId, $parsedData['bio'], $text, $experienceYears]);
    } else {
        $profileStmt = $db->prepare("
            INSERT INTO user_profiles (user_id, professional_summary, experience_years)
            VALUES (?, ?, ?)
            ON DUPLICATE KEY UPDATE
                professional_summary = COALESCE(NULLIF(VALUES(professional_summary), ''), professional_summary),
                experience_years = COALESCE(VALUES(experience_years), experience_years)
        ");
        $profileStmt->execute([$userId, $parsedData['bio'], $experienceYears]);
    }

    $deleteSkills = $db->prepare('DELETE FROM user_skills WHERE user_id = ?');
    $deleteSkills->execute([$userId]);
    $insertSkill = $db->prepare('INSERT INTO user_skills (user_id, skill_name) VALUES (?, ?)');
    foreach ($parsedData['skills'] as $skill) {
        $insertSkill->execute([$userId, $skill]);
    }
    $db->commit();

    echo json_encode([
        'success' => true,
        'data' => $parsedData
    ]);
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }
    error_log('Resume parse request failed: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Resume could not be saved. Please try again or contact support if the problem continues.']);
}

function extractResumeText(string $path, string $extension): string
{
    if ($extension === 'docx') {
        if (!class_exists(ZipArchive::class)) {
            throw new RuntimeException('DOCX parsing is unavailable because the server ZIP extension is not enabled. Upload a PDF instead.');
        }

        $archive = new ZipArchive();
        if ($archive->open($path) !== true) {
            throw new RuntimeException('The DOCX file is invalid or damaged.');
        }
        try {
            $document = $archive->getFromName('word/document.xml');
            if ($document === false) {
                throw new RuntimeException('The DOCX file does not contain readable document text.');
            }
            $document = preg_replace('/<\/w:p>/i', "\n", $document);
            $document = preg_replace('/<\/w:t>/i', ' ', $document);
            return html_entity_decode(strip_tags($document), ENT_QUOTES | ENT_XML1, 'UTF-8');
        } finally {
            $archive->close();
        }
    }

    if (class_exists(\Smalot\PdfParser\Parser::class)) {
        try {
            $parser = new \Smalot\PdfParser\Parser();
            $text = $parser->parseFile($path)->getText();
            if (trim($text) !== '') {
                return $text;
            }
        } catch (Throwable $e) {
            error_log('PDF parser could not extract resume text: ' . $e->getMessage());
        }
    }

    if (function_exists('exec')) {
        $output = [];
        $returnCode = 0;
        exec('pdftotext -layout ' . escapeshellarg($path) . ' - 2>&1', $output, $returnCode);
        if ($returnCode === 0) {
            return implode("\n", $output);
        }
    }

    throw new RuntimeException('PDF text extraction is unavailable. Ensure the backend PDF parser dependency or pdftotext is available.');
}

function extractResumeData(string $text): array
{
    $data = [
        'name' => '',
        'email' => '',
        'phone' => '',
        'location' => '',
        'experience' => '',
        'current_ctc' => '',
        'expected_ctc' => '',
        'notice_period' => '',
        'skills' => [],
        'bio' => ''
    ];

    // Extract email
    if (preg_match('/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/', $text, $matches)) {
        $data['email'] = $matches[0];
    }

    // Extract phone (Indian format)
    if (preg_match('/(?:\+91[-\s]?|0)?[6-9]\d{9}/', $text, $matches)) {
        $data['phone'] = $matches[0];
    }

    // Extract location/city (common patterns)
    if (preg_match('/(?:location|city|address|based\s+in)[:\s]*([A-Za-z\s]+(?:,\s*[A-Za-z\s]+)?)/i', $text, $matches)) {
        $data['location'] = trim($matches[1]);
    } else {
        // Try to extract city from common Indian cities list
        $cities = ['Mumbai', 'Delhi', 'Bangalore', 'Bengaluru', 'Chennai', 'Hyderabad', 'Pune', 'Kolkata', 'Ahmedabad', 'Jaipur', 'Lucknow', 'Noida', 'Gurgaon', 'Gurugram', 'Indore', 'Nagpur', 'Patna', 'Kanpur', 'Surat', 'Bhopal'];
        foreach ($cities as $city) {
            if (stripos($text, $city) !== false) {
                $data['location'] = $city;
                break;
            }
        }
    }

    // Extract experience (e.g., "2 years", "3 yrs", "5+ years")
    if (preg_match('/(\d+[\+]?\s*(?:years?|yrs?|months?|mos?))/i', $text, $matches)) {
        $data['experience'] = $matches[1];
    }

    // Extract CTC (e.g., "7.5 LPA", "10 LPA", "8 lakhs")
    if (preg_match('/(?:current\s+)?(?:ctc|salary|package)[:\s]*([0-9.]+)\s*(?:lpa|lakhs?|l)/i', $text, $matches)) {
        $data['current_ctc'] = $matches[1] . ' LPA';
    }

    if (preg_match('/(?:expected\s+)?(?:ctc|salary)[:\s]*([0-9.]+)\s*(?:lpa|lakhs?|l)/i', $text, $matches)) {
        $data['expected_ctc'] = $matches[1] . ' LPA';
    }

    // Extract notice period
    if (preg_match('/notice\s+period[:\s]*([0-9]+)\s*(?:days?|months?)/i', $text, $matches)) {
        $data['notice_period'] = $matches[1] . ' ' . (strpos(strtolower($matches[0]), 'month') !== false ? 'months' : 'days');
    }

    // Extract skills (common tech keywords)
    require_once __DIR__ . '/src/Services/JdParser.php';
    $parser = new \App\Services\JdParser();
    $data['skills'] = array_map('ucfirst', $parser->extractKeywords($text));

    // Extract name (first line that looks like a name - typically uppercase title case)
    $lines = explode("\n", $text);
    foreach ($lines as $line) {
        $line = trim($line);
        if (preg_match('/^[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+$/', $line) && strlen($line) < 50) {
            $data['name'] = $line;
            break;
        }
    }

    // Bio: first paragraph or summary section
    if (preg_match('/(?:summary|about|profile|objective)[:\s]*([^\n]{50,300})/i', $text, $matches)) {
        $data['bio'] = trim($matches[1]);
    } else {
        // Use first substantial paragraph
        foreach ($lines as $line) {
            $line = trim($line);
            if (strlen($line) > 50 && strlen($line) < 300) {
                $data['bio'] = $line;
                break;
            }
        }
    }

    return $data;
}
