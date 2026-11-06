<?php

declare(strict_types=1);

use App\AdapterFactory;
use App\DatabaseConnection;
use App\Services\AuditLogger;
use App\Services\PiiMasker;
use App\Http\Middleware\AuthMiddleware;
use App\WebhookEngine;
use App\Controllers\AnswerBankController;
use App\Controllers\ApplicationController;
use App\Controllers\AiController;
use App\Controllers\AutomationRulesController;
use App\Controllers\AuthController;
use App\Controllers\DashboardController;
use App\Controllers\JobController;
use App\Controllers\JobPreferencesController;
use App\Controllers\NotificationController;
use App\Controllers\PortalConnectionsController;
use App\Controllers\ProfileController;
use App\Controllers\ResumeController;

require dirname(__DIR__) . '/vendor/autoload.php';
require_once dirname(__DIR__) . '/config.php'; // loads backend/.env and shared limits

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

// Extension endpoints (backend/api_*.php) are served through this router too, so `composer serve` is enough.
if (is_string($path) && preg_match('#^/(api_[a-z_]+\.php)$#', $path, $jpMatch) && is_file(dirname(__DIR__) . '/' . $jpMatch[1])) {
    require dirname(__DIR__) . '/' . $jpMatch[1];
    exit;
}

if ($path === '/api/health' && $method === 'GET') {
    try {
        DatabaseConnection::create()->query('SELECT 1');
        echo json_encode(['status' => 'ok', 'database' => 'connected']);
    } catch (Throwable) {
        http_response_code(503);
        echo json_encode(['status' => 'error', 'database' => 'unavailable']);
    }
    exit;
}

$authController = new AuthController();
$dashboardController = new DashboardController();
$jobController = new JobController();
$profileController = new ProfileController();
$applicationController = new ApplicationController();
$aiController = new AiController();
$resumeController = new ResumeController();
$answerBankController = new AnswerBankController();
$jobPreferencesController = new JobPreferencesController();
$automationRulesController = new AutomationRulesController();
$portalConnectionsController = new PortalConnectionsController();
$notificationController = new NotificationController();
$auditLogger = new AuditLogger();
$webhookEngine = new WebhookEngine();
$authMiddleware = new AuthMiddleware();

if ($path === '/api/signup' && $method === 'POST') {
    $authController->register();
    exit;
}

if ($path === '/api/forgot-password' && $method === 'POST') {
    $authController->forgotPassword();
    exit;
}

if ($path === '/api/reset-password' && $method === 'POST') {
    $authController->resetPassword();
    exit;
}

if ($path === '/api/login' && $method === 'POST') {
    $authController->login();
    exit;
}

if ($path === '/api/register' && $method === 'POST') {
    $authController->register();
    exit;
}

if ($path === '/api/logout' && $method === 'POST') {
    $authController->logout();
    exit;
}

if ($path === '/api/me' && $method === 'GET') {
    $authController->me();
    exit;
}

if (in_array($path, ['/api/dashboard/stats', '/api/v1/dashboard/stats'], true) && $method === 'GET') {
    $dashboardController->stats();
    exit;
}

if ($path === '/api/dashboard/matches' && $method === 'GET') {
    $dashboardController->matches();
    exit;
}

if ($path === '/api/dashboard/portals' && $method === 'GET') {
    $dashboardController->portals();
    exit;
}

if ($path === '/api/dashboard/portals' && $method === 'POST') {
    $dashboardController->updatePortalConnection();
    exit;
}

if (in_array($path, ['/api/jobs', '/api/v1/jobs'], true) && $method === 'GET') {
    $jobController->index();
    exit;
}

if (preg_match('#^/api/(?:v1/)?jobs/(\d+)/save$#', $path, $matches) === 1 && in_array($method, ['POST', 'DELETE'], true)) {
    $jobController->saveJob((int) $matches[1]);
    exit;
}

if (preg_match('#^/api/(?:v1/)?jobs/(\d+)/queue$#', $path, $matches) === 1 && $method === 'POST') {
    $jobController->queueJob((int) $matches[1]);
    exit;
}

if (preg_match('#^/api/(?:v1/)?jobs/(\d+)/match$#', $path, $matches) === 1 && $method === 'GET') {
    $jobController->scoreMatch((int) $matches[1]);
    exit;
}

if (in_array($path, ['/api/jobs/discover', '/api/v1/jobs/discover'], true) && $method === 'POST') {
    $jobController->discover();
    exit;
}

if ($path === '/api/profile' && $method === 'GET') {
    $profileController->getProfile();
    exit;
}

if ($path === '/api/profile' && $method === 'PUT') {
    $profileController->updateProfile();
    exit;
}

if ($path === '/api/profile/skills' && $method === 'GET') {
    $profileController->skills();
    exit;
}

if ($path === '/api/applications' && $method === 'GET') {
    $applicationController->index();
    exit;
}

if (preg_match('#^/api/applications/(\d+)/status$#', $path, $matches) === 1 && $method === 'PATCH') {
    $applicationController->updateStatus((int) $matches[1]);
    exit;
}

if ($path === '/api/resume/upload' && $method === 'POST') {
    $resumeController->upload();
    exit;
}

if ($path === '/api/answer-bank' && $method === 'GET') {
    $answerBankController->index();
    exit;
}

if ($path === '/api/answer-bank' && $method === 'POST') {
    $answerBankController->store();
    exit;
}

if (preg_match('#^/api/answer-bank/(\d+)$#', $path, $matches) === 1 && $method === 'PUT') {
    $answerBankController->update((int) $matches[1]);
    exit;
}

if (preg_match('#^/api/answer-bank/(\d+)$#', $path, $matches) === 1 && $method === 'DELETE') {
    $answerBankController->delete((int) $matches[1]);
    exit;
}

if ($path === '/api/preferences' && $method === 'GET') {
    $jobPreferencesController->get();
    exit;
}

if ($path === '/api/preferences' && $method === 'PUT') {
    $jobPreferencesController->update();
    exit;
}

if ($path === '/api/automation-rules' && $method === 'GET') {
    $automationRulesController->get();
    exit;
}

if ($path === '/api/automation-rules' && $method === 'PUT') {
    $automationRulesController->update();
    exit;
}

if ($path === '/api/portal-connections' && $method === 'GET') {
    $portalConnectionsController->index();
    exit;
}

if (preg_match('#^/api/portal-connections/([^/]+)$#', $path, $matches) === 1 && $method === 'PATCH') {
    $portalConnectionsController->update((string) $matches[1]);
    exit;
}

if ($path === '/api/notifications' && $method === 'GET') {
    $notificationController->index();
    exit;
}

if ($path === '/api/notifications/preferences' && $method === 'GET') {
    $notificationController->preferences();
    exit;
}

if ($path === '/api/audit/log' && $method === 'POST') {
    $payload = json_decode(file_get_contents('php://input') ?: '[]', true) ?? [];
    echo json_encode($auditLogger->log($payload['event'] ?? 'api_request', $payload));
    exit;
}

if ($path === '/api/pii/mask' && $method === 'POST') {
    $payload = json_decode(file_get_contents('php://input') ?: '[]', true) ?? [];
    echo json_encode([
        'email' => PiiMasker::maskEmail((string) ($payload['email'] ?? '')),
        'phone' => PiiMasker::maskPhone((string) ($payload['phone'] ?? '')),
    ]);
    exit;
}

if ($path === '/api/ai/parse-job' && $method === 'POST') {
    $aiController->parseJobDescription();
    exit;
}

if ($path === '/api/ai/screening-answers' && $method === 'POST') {
    $aiController->answerScreeningQuestions();
    exit;
}

if ($path === '/api/ai/tailor' && $method === 'POST') {
    $aiController->tailorResume();
    exit;
}

if ($path === '/api/adapters' && $method === 'GET') {
    echo json_encode(['adapters' => AdapterFactory::listSupported()]);
    exit;
}

if ($path === '/api/webhooks' && $method === 'POST') {
    $payload = json_decode(file_get_contents('php://input') ?: '[]', true) ?? [];
    echo json_encode($webhookEngine->handle($payload));
    exit;
}

if (in_array($path, ['/api/protected', '/api/me'], true) && $method === 'GET') {
    $userId = $authMiddleware->requireUserId();
    if ($userId === 0) {
        http_response_code(401);
        echo json_encode(['error' => 'Unauthorized']);
        exit;
    }

    echo json_encode(['user_id' => $userId, 'message' => 'Access granted']);
    exit;
}

http_response_code(404);
echo json_encode(['error' => 'Route not found']);