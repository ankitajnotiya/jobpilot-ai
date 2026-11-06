#!/bin/bash

# Run all tests for JobPilot AI

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

echo "=========================================="
echo "JobPilot AI - Test Runner"
echo "=========================================="
echo ""

# Check if PHP API is running
echo "Checking if PHP API is running..."
if curl -s -f "$API_BASE_URL/health" > /dev/null 2>&1; then
  echo -e "${GREEN}✓ API is running${NC}"
else
  echo -e "${RED}✗ API is not running. Please start the backend first.${NC}"
  echo "Run: cd backend && composer run serve"
  exit 1
fi
echo ""

# Run auth tests
echo "Running authentication tests..."
bash "$SCRIPT_DIR/auth_test.sh"
AUTH_EXIT_CODE=$?
echo ""

if [ $AUTH_EXIT_CODE -eq 0 ]; then
  echo -e "${GREEN}All authentication tests passed!${NC}"
else
  echo -e "${RED}Authentication tests failed.${NC}"
fi

exit $AUTH_EXIT_CODE
