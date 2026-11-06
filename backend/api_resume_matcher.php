<?php

declare(strict_types=1);

require_once __DIR__ . '/src/DatabaseConnection.php';
require_once __DIR__ . '/src/Middleware/AuthMiddleware.php';
require_once __DIR__ . '/src/Services/JdParser.php';
require_once __DIR__ . '/src/Services/ResumeMatcher.php';

use App\Database\DatabaseConnection;
use App\Middleware\AuthMiddleware;
use App\Services\ResumeMatcher;

header('Content-Type: application/json');

try {
    $db = DatabaseConnection::getInstance()->getConnection();
    $auth = new AuthMiddleware($db);
    $userId = $auth->authenticate();

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['success' => false, 'error' => 'Method not allowed']);
        exit;
    }

    $input = json_decode(file_get_contents('php://input'), true);

    if (!isset($input['job_description'])) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'job_description is required']);
        exit;
    }

    $stmt = $db->prepare('
        SELECT id, resume_title, original_filename, storage_path, target_keywords
        FROM resumes
        WHERE user_id = ?
    ');

    $stmt->execute([$userId]);
    $resumes = $stmt->fetchAll(PDO::FETCH_ASSOC);

    if (empty($resumes)) {
        echo json_encode(['success' => true, 'data' => ['resume_id' => null, 'message' => 'No resumes found']]);
        exit;
    }

    $matcher = new ResumeMatcher();
    $matchedResumeId = $matcher->matchResume($input['job_description'], $resumes);

    if ($matchedResumeId === null) {
        $matchedResume = $resumes[0];
        $matchedResumeId = (int) $matchedResume['id'];
    }

    $matchedResume = null;
    foreach ($resumes as $resume) {
        if ((int) $resume['id'] === $matchedResumeId) {
            $matchedResume = $resume;
            break;
        }
    }

    echo json_encode([
        'success' => true,
        'data' => [
            'resume_id' => $matchedResumeId,
            'resume_title' => $matchedResume['resume_title'],
            'storage_path' => $matchedResume['storage_path'],
            'original_filename' => $matchedResume['original_filename']
        ]
    ]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => $e->getMessage()]);
}
