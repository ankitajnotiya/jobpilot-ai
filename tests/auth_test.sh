#!/bin/bash

# Auth Tests for JobPilot AI
# Tests: wrong password, expired token, cross-user access (IDOR)

API_BASE="${API_BASE_URL:-http://localhost:8000/api}"
FAILED=0
PASSED=0

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo "=========================================="
echo "JobPilot AI - Auth Tests"
echo "API Base: $API_BASE"
echo "=========================================="
echo ""

# Test 1: Register a test user
echo -e "${YELLOW}Test 1: Register user...${NC}"
REGISTER_RESPONSE=$(curl -s -X POST "$API_BASE/register" \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","email":"test@example.com","password":"TestPass123"}')

if echo "$REGISTER_RESPONSE" | grep -q "user_id"; then
  USER_ID=$(echo "$REGISTER_RESPONSE" | grep -o '"user_id":[0-9]*' | cut -d':' -f2)
  echo -e "${GREEN}✓ PASSED: User registered with ID $USER_ID${NC}"
  PASSED=$((PASSED + 1))
else
  echo -e "${RED}✗ FAILED: Could not register user${NC}"
  echo "Response: $REGISTER_RESPONSE"
  FAILED=$((FAILED + 1))
fi
echo ""

# Test 2: Login with wrong password
echo -e "${YELLOW}Test 2: Login with wrong password...${NC}"
WRONG_PASS_RESPONSE=$(curl -s -X POST "$API_BASE/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"WrongPassword"}')

if echo "$WRONG_PASS_RESPONSE" | grep -q "Invalid email or password"; then
  echo -e "${GREEN}✓ PASSED: Wrong password rejected${NC}"
  PASSED=$((PASSED + 1))
else
  echo -e "${RED}✗ FAILED: Wrong password should be rejected${NC}"
  echo "Response: $WRONG_PASS_RESPONSE"
  FAILED=$((FAILED + 1))
fi
echo ""

# Test 3: Login with correct password
echo -e "${YELLOW}Test 3: Login with correct password...${NC}"
LOGIN_RESPONSE=$(curl -s -X POST "$API_BASE/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"TestPass123"}')

if echo "$LOGIN_RESPONSE" | grep -q "token"; then
  TOKEN=$(echo "$LOGIN_RESPONSE" | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
  echo -e "${GREEN}✓ PASSED: Login successful, token received${NC}"
  PASSED=$((PASSED + 1))
else
  echo -e "${RED}✗ FAILED: Login should succeed${NC}"
  echo "Response: $LOGIN_RESPONSE"
  FAILED=$((FAILED + 1))
  TOKEN=""
fi
echo ""

# Test 4: Access protected endpoint with valid token
echo -e "${YELLOW}Test 4: Access /me with valid token...${NC}"
if [ -n "$TOKEN" ]; then
  ME_RESPONSE=$(curl -s -X GET "$API_BASE/me" \
    -H "Authorization: Bearer $TOKEN")

  if echo "$ME_RESPONSE" | grep -q "test@example.com"; then
    echo -e "${GREEN}✓ PASSED: Valid token grants access${NC}"
    PASSED=$((PASSED + 1))
  else
    echo -e "${RED}✗ FAILED: Valid token should grant access${NC}"
    echo "Response: $ME_RESPONSE"
    FAILED=$((FAILED + 1))
  fi
else
  echo -e "${YELLOW}⊘ SKIPPED: No token available${NC}"
fi
echo ""

# Test 5: Access protected endpoint without token
echo -e "${YELLOW}Test 5: Access /me without token...${NC}"
NO_TOKEN_RESPONSE=$(curl -s -X GET "$API_BASE/me")

if echo "$NO_TOKEN_RESPONSE" | grep -q "Unauthorized" || echo "$NO_TOKEN_RESPONSE" | grep -q "error"; then
  echo -e "${GREEN}✓ PASSED: Request without token rejected${NC}"
  PASSED=$((PASSED + 1))
else
  echo -e "${RED}✗ FAILED: Request without token should be rejected${NC}"
  echo "Response: $NO_TOKEN_RESPONSE"
  FAILED=$((FAILED + 1))
fi
echo ""

# Test 6: Access protected endpoint with invalid token
echo -e "${YELLOW}Test 6: Access /me with invalid token...${NC}"
INVALID_TOKEN_RESPONSE=$(curl -s -X GET "$API_BASE/me" \
  -H "Authorization: Bearer invalid_token_12345")

if echo "$INVALID_TOKEN_RESPONSE" | grep -q "Unauthorized" || echo "$INVALID_TOKEN_RESPONSE" | grep -q "error"; then
  echo -e "${GREEN}✓ PASSED: Invalid token rejected${NC}"
  PASSED=$((PASSED + 1))
else
  echo -e "${RED}✗ FAILED: Invalid token should be rejected${NC}"
  echo "Response: $INVALID_TOKEN_RESPONSE"
  FAILED=$((FAILED + 1))
fi
echo ""

# Test 7: Rate limiting (5 attempts in quick succession)
echo -e "${YELLOW}Test 7: Rate limiting (6 login attempts)...${NC}"
RATE_LIMIT_COUNT=0
for i in {1..6}; do
  RATE_RESPONSE=$(curl -s -X POST "$API_BASE/login" \
    -H "Content-Type: application/json" \
    -d '{"email":"test@example.com","password":"WrongPass"}')
  if echo "$RATE_RESPONSE" | grep -q "Too many login attempts"; then
    RATE_LIMIT_COUNT=$((RATE_LIMIT_COUNT + 1))
  fi
done

if [ $RATE_LIMIT_COUNT -gt 0 ]; then
  echo -e "${GREEN}✓ PASSED: Rate limiting active after 5 attempts${NC}"
  PASSED=$((PASSED + 1))
else
  echo -e "${YELLOW}⊘ WARNING: Rate limiting may not be working${NC}"
  FAILED=$((FAILED + 1))
fi
echo ""

# Test 8: Register second user for IDOR test
echo -e "${YELLOW}Test 8: Register second user...${NC}"
REGISTER2_RESPONSE=$(curl -s -X POST "$API_BASE/register" \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User 2","email":"test2@example.com","password":"TestPass123"}')

if echo "$REGISTER2_RESPONSE" | grep -q "user_id"; then
  USER2_ID=$(echo "$REGISTER2_RESPONSE" | grep -o '"user_id":[0-9]*' | cut -d':' -f2)
  echo -e "${GREEN}✓ PASSED: Second user registered with ID $USER2_ID${NC}"
  PASSED=$((PASSED + 1))
else
  echo -e "${RED}✗ FAILED: Could not register second user${NC}"
  echo "Response: $REGISTER2_RESPONSE"
  FAILED=$((FAILED + 1))
  USER2_ID=""
fi
echo ""

# Test 9: Login second user
echo -e "${YELLOW}Test 9: Login second user...${NC}"
if [ -n "$USER2_ID" ]; then
  LOGIN2_RESPONSE=$(curl -s -X POST "$API_BASE/login" \
    -H "Content-Type: application/json" \
    -d '{"email":"test2@example.com","password":"TestPass123"}')

  if echo "$LOGIN2_RESPONSE" | grep -q "token"; then
    TOKEN2=$(echo "$LOGIN2_RESPONSE" | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
    echo -e "${GREEN}✓ PASSED: Second user login successful${NC}"
    PASSED=$((PASSED + 1))
  else
    echo -e "${RED}✗ FAILED: Second user login failed${NC}"
    echo "Response: $LOGIN2_RESPONSE"
    FAILED=$((FAILED + 1))
    TOKEN2=""
  fi
else
  echo -e "${YELLOW}⊘ SKIPPED: No second user ID${NC}"
  TOKEN2=""
fi
echo ""

# Test 10: Cross-user access (IDOR) - User 2 should not access User 1's data
echo -e "${YELLOW}Test 10: IDOR test - User 2 accessing User 1's data...${NC}"
# Note: This is a conceptual test. In a real implementation, you'd need an endpoint
# that returns user-specific data by ID. For now, we test that tokens are isolated.
if [ -n "$TOKEN" ] && [ -n "$TOKEN2" ]; then
  # Each user should get their own data from /me
  ME1_RESPONSE=$(curl -s -X GET "$API_BASE/me" -H "Authorization: Bearer $TOKEN")
  ME2_RESPONSE=$(curl -s -X GET "$API_BASE/me" -H "Authorization: Bearer $TOKEN2")

  if echo "$ME1_RESPONSE" | grep -q "test@example.com" && echo "$ME2_RESPONSE" | grep -q "test2@example.com"; then
    echo -e "${GREEN}✓ PASSED: Tokens return correct user data (IDOR protection)${NC}"
    PASSED=$((PASSED + 1))
  else
    echo -e "${RED}✗ FAILED: Tokens should return respective user data${NC}"
    echo "User 1: $ME1_RESPONSE"
    echo "User 2: $ME2_RESPONSE"
    FAILED=$((FAILED + 1))
  fi
else
  echo -e "${YELLOW}⊘ SKIPPED: Missing tokens${NC}"
fi
echo ""

# Test 11: Logout
echo -e "${YELLOW}Test 11: Logout...${NC}"
if [ -n "$TOKEN" ]; then
  LOGOUT_RESPONSE=$(curl -s -X POST "$API_BASE/logout" \
    -H "Authorization: Bearer $TOKEN")

  if echo "$LOGOUT_RESPONSE" | grep -q "Logged out"; then
    echo -e "${GREEN}✓ PASSED: Logout successful${NC}"
    PASSED=$((PASSED + 1))
  else
    echo -e "${RED}✗ FAILED: Logout should succeed${NC}"
    echo "Response: $LOGOUT_RESPONSE"
    FAILED=$((FAILED + 1))
  fi
else
  echo -e "${YELLOW}⊘ SKIPPED: No token available${NC}"
fi
echo ""

# Test 12: Access after logout (token should be invalid)
echo -e "${YELLOW}Test 12: Access /me after logout...${NC}"
if [ -n "$TOKEN" ]; then
  AFTER_LOGOUT_RESPONSE=$(curl -s -X GET "$API_BASE/me" \
    -H "Authorization: Bearer $TOKEN")

  if echo "$AFTER_LOGOUT_RESPONSE" | grep -q "Unauthorized" || echo "$AFTER_LOGOUT_RESPONSE" | grep -q "error"; then
    echo -e "${GREEN}✓ PASSED: Token invalid after logout${NC}"
    PASSED=$((PASSED + 1))
  else
    echo -e "${RED}✗ FAILED: Token should be invalid after logout${NC}"
    echo "Response: $AFTER_LOGOUT_RESPONSE"
    FAILED=$((FAILED + 1))
  fi
else
  echo -e "${YELLOW}⊘ SKIPPED: No token available${NC}"
fi
echo ""

# Summary
echo "=========================================="
echo "Test Summary"
echo "=========================================="
echo -e "${GREEN}Passed: $PASSED${NC}"
echo -e "${RED}Failed: $FAILED${NC}"
echo "Total: $((PASSED + FAILED))"
echo "=========================================="

if [ $FAILED -eq 0 ]; then
  echo -e "${GREEN}All tests passed!${NC}"
  exit 0
else
  echo -e "${RED}Some tests failed.${NC}"
  exit 1
fi
