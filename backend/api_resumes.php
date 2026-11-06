<?php

declare(strict_types=1);

require_once __DIR__ . '/src/DatabaseConnection.php';
require_once __DIR__ . '/src/Middleware/AuthMiddleware.php';

use App\Database\DatabaseConnection;
use App\Middleware\AuthMiddleware;

header('Content-Type: application/json');

try {
    $db = DatabaseConnection::getInstance()->getConnection();
    $auth = new AuthMiddleware($db);
    $userId = $auth->authenticate();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $stmt = $db->prepare('
            SELECT id, resume_title, original_filename, target_keywords, is_master, created_at
            FROM resumes
            WHERE user_id = ?
            ORDER BY created_at DESC
        ');

        $stmt->execute([$userId]);
        $resumes = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(['success' => true, 'data' => $resumes]);
    } elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
        if (!isset($_FILES['resume']) || $_FILES['resume']['error'] !== UPLOAD_ERR_OK) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Resume file is required']);
            exit;
        }

        $resumeTitle = $_POST['resume_title'] ?? pathinfo($_FILES['resume']['name'], PATHINFO_FILENAME);
        $targetKeywords = $_POST['target_keywords'] ?? '';

        $uploadDir = __DIR__ . '/uploads/resumes/';
        if (!is_dir($uploadDir)) {
            mkdir($uploadDir, 0755, true);
        }

        $filename = uniqid() . '_' . basename($_FILES['resume']['name']);
        $targetPath = $uploadDir . $filename;

        if (!move_uploaded_file($_FILES['resume']['tmp_name'], $targetPath)) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Failed to upload resume']);
            exit;
        }

        $storagePath = '/uploads/resumes/' . $filename;

        $stmt = $db->prepare('
            INSERT INTO resumes (user_id, resume_title, original_filename, storage_path, target_keywords)
            VALUES (?, ?, ?, ?, ?)
        ');

        $stmt->execute([
            $userId,
            $resumeTitle,
            $_FILES['resume']['name'],
            $storagePath,
            $targetKeywords
        ]);

        echo json_encode(['success' => true, 'data' => ['id' => $db->lastInsertId()]]);
    } elseif ($_SERVER['REQUEST_METHOD'] === 'DELETE') {
        $input = json_decode(file_get_contents('php://input'), true);

        if (!isset($input['id'])) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Resume id is required']);
            exit;
        }

        $stmt = $db->prepare('SELECT storage_path FROM resumes WHERE id = ? AND user_id = ?');
        $stmt->execute([$input['id'], $userId]);
        $resume = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$resume) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'Resume not found']);
            exit;
        }

        $filePath = __DIR__ . $resume['storage_path'];
        if (file_exists($filePath)) {
            unlink($filePath);
        }

        $stmt = $db->prepare('DELETE FROM resumes WHERE id = ? AND user_id = ?');
        $stmt->execute([$input['id'], $userId]);

        echo json_encode(['success' => true]);
    } else {
        http_response_code(405);
        echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    }
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => $e->getMessage()]);
}
