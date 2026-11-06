<?php

declare(strict_types=1);

require_once __DIR__ . '/src/DatabaseConnection.php';
require_once __DIR__ . '/src/Http/Middleware/AuthMiddleware.php';
require_once __DIR__ . '/src/Services/JdParser.php';
require_once __DIR__ . '/src/Services/AtsAnalyzer.php';

use App\DatabaseConnection;
use App\Http\Middleware\AuthMiddleware;
use App\Services\AtsAnalyzer;
header('Content-Type: application/json');

function atsResumeTextColumnExists(PDO $db): bool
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
    $hasResumeTextColumn = atsResumeTextColumnExists($db);
    $userId = (new AuthMiddleware())->requireUserId();
    if ($userId === 0) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Authentication required']);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $skillsStmt = $db->prepare('SELECT skill_name FROM user_skills WHERE user_id = ? ORDER BY skill_name');
        $skillsStmt->execute([$userId]);
        $resumeTextSelect = $hasResumeTextColumn ? ', resume_text' : '';
        $profileStmt = $db->prepare("
            SELECT professional_summary, experience_years{$resumeTextSelect}
            FROM user_profiles
            WHERE user_id = ?
        ");
        $profileStmt->execute([$userId]);
        $profile = $profileStmt->fetch(PDO::FETCH_ASSOC) ?: [];
        echo json_encode([
            'success' => true,
            'data' => [
                'skills' => array_column($skillsStmt->fetchAll(PDO::FETCH_ASSOC), 'skill_name'),
                'summary' => (string) ($profile['professional_summary'] ?? ''),
                'experience_years' => $profile['experience_years'] ?? null,
                'has_resume_text' => trim((string) ($profile['resume_text'] ?? '')) !== '',
            ],
        ]);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['success' => false, 'error' => 'Method not allowed']);
        exit;
    }

    $input = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($input)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'Invalid JSON input']);
        exit;
    }

    if (($input['action'] ?? null) === 'generate_cover_letter') {
        $candidateSkills = $input['candidate_skills'] ?? [];
        $candidateSummary = $input['candidate_summary'] ?? '';
        $candidateName = $input['candidate_name'] ?? '';
        $jobTitle = $input['job_title'] ?? '';
        $companyName = $input['company_name'] ?? '';
        if (!is_array($candidateSkills)
            || array_filter($candidateSkills, static fn ($skill): bool => !is_string($skill)) !== []
            || !is_string($candidateSummary)
            || !is_string($candidateName)
            || !is_string($jobTitle)
            || !is_string($companyName)
        ) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Invalid resume details for cover letter generation']);
            exit;
        }

        $candidateSkills = array_values(array_unique(array_filter(array_map('trim', $candidateSkills))));
        $coverLetter = (new AtsAnalyzer())->generateCoverLetter(
            trim($candidateName) !== '' ? trim($candidateName) : 'Candidate',
            trim($jobTitle) !== '' ? trim($jobTitle) : 'role described in my resume',
            trim($companyName) !== '' ? trim($companyName) : 'your organization',
            $candidateSkills,
            trim($candidateSummary)
        );
        echo json_encode(['success' => true, 'data' => ['cover_letter' => $coverLetter]]);
        exit;
    }

    $jobDescription = $input['job_description'] ?? null;
    if (!is_string($jobDescription) || trim($jobDescription) === '') {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'Job description is required']);
        exit;
    }
    if (isset($input['candidate_skills']) && (!is_array($input['candidate_skills'])
        || array_filter($input['candidate_skills'], static fn ($skill): bool => !is_string($skill)) !== [])) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'candidate_skills must be an array of strings']);
        exit;
    }
    if (isset($input['candidate_experience']) && !is_string($input['candidate_experience'])) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'candidate_experience must be a string']);
        exit;
    }

    $db->beginTransaction();
    if (isset($input['candidate_skills'])) {
        $deleteSkills = $db->prepare('DELETE FROM user_skills WHERE user_id = ?');
        $deleteSkills->execute([$userId]);
        $insertSkill = $db->prepare('INSERT INTO user_skills (user_id, skill_name) VALUES (?, ?)');
        foreach (array_unique(array_map('trim', $input['candidate_skills'])) as $skill) {
            if ($skill !== '') {
                $insertSkill->execute([$userId, function_exists('mb_substr') ? mb_substr($skill, 0, 100) : substr($skill, 0, 100)]);
            }
        }
    }
    if (isset($input['candidate_summary']) && is_string($input['candidate_summary'])) {
        $updateSummary = $db->prepare("
            INSERT INTO user_profiles (user_id, professional_summary)
            VALUES (?, ?)
            ON DUPLICATE KEY UPDATE professional_summary = VALUES(professional_summary)
        ");
        $summary = trim($input['candidate_summary']);
        $updateSummary->execute([$userId, function_exists('mb_substr') ? mb_substr($summary, 0, 20000) : substr($summary, 0, 20000)]);
    }
    $db->commit();

    $skillsStmt = $db->prepare('SELECT skill_name FROM user_skills WHERE user_id = ? ORDER BY skill_name');
    $skillsStmt->execute([$userId]);
    $candidateSkills = array_column($skillsStmt->fetchAll(PDO::FETCH_ASSOC), 'skill_name');

    $resumeTextSelect = $hasResumeTextColumn ? ', p.resume_text' : '';
    $profileStmt = $db->prepare("
        SELECT u.name, p.professional_summary{$resumeTextSelect}, p.experience_years
        FROM users u
        LEFT JOIN user_profiles p ON p.user_id = u.id
        WHERE u.id = ?
    ");
    $profileStmt->execute([$userId]);
    $profile = $profileStmt->fetch(PDO::FETCH_ASSOC) ?: [];

    $candidateSummary = trim((string) ($profile['professional_summary'] ?? ''));
    $candidateResumeText = (string) ($profile['resume_text'] ?? '');
    $candidateExperience = (string) ($input['candidate_experience'] ?? $profile['experience_years'] ?? '');
    $jobTitle = trim(is_string($input['job_title'] ?? null) ? $input['job_title'] : '');
    $companyName = trim(is_string($input['company_name'] ?? null) ? $input['company_name'] : '');
    if ($jobTitle === '' && preg_match('/(?:job title|position|role)\s*[:\-]\s*([^\r\n]+)/i', $jobDescription, $titleMatch) === 1) {
        $jobTitle = trim($titleMatch[1]);
    }
    if ($jobTitle === '') {
        $jobTitle = 'role described in the job description';
    }
    if ($companyName === '') {
        $companyName = 'your organization';
    }
    $candidateName = trim((string) ($profile['name'] ?? ''));
    if ($candidateName === '') {
        $candidateName = 'Candidate';
    }

    $analyzer = new AtsAnalyzer();
    $analysis = $analyzer->analyzeJobMatch(
        $jobDescription,
        $candidateSkills,
        $candidateSummary,
        $candidateResumeText,
        $candidateExperience
    );

    $tailoredSummary = null;
    if ($analysis['match_score'] >= 40 && $analysis['match_score'] <= 75) {
        $tailoredSummary = $analyzer->tailorResumeSummary($candidateSummary, $analysis['missing_skills']);
    }

    $coverLetter = $analyzer->generateCoverLetter(
        $candidateName,
        $jobTitle,
        $companyName,
        $analysis['matched_skills'],
        $candidateSummary !== '' ? $candidateSummary : $candidateResumeText
    );

    echo json_encode([
        'success' => true,
        'data' => [
            'match_score' => $analysis['match_score'],
            'missing_skills' => $analysis['missing_skills'],
            'matched_skills' => $analysis['matched_skills'],
            'total_required' => $analysis['total_required'],
            'recommendation' => $analysis['recommendation'],
            'reason' => $analysis['reason'],
            'experience_gap' => $analysis['experience_gap'],
            'tailored_summary' => $tailoredSummary,
            'cover_letter' => $coverLetter,
        ],
    ]);
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }
    error_log('ATS analysis request failed: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'ATS analysis failed']);
}
