#!/bin/bash

# WCIA Data Exchange Connectivity Test Script
# Usage: ./test-connectivity.sh <server-url> [api-key]

set -e

SERVER_URL=${1:-"http://localhost:3000"}
API_KEY=${2:-""}

echo "🌿 WCIA Data Exchange Connectivity Test"
echo "Server: $SERVER_URL"
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Test functions
test_endpoint() {
    local method=$1
    local endpoint=$2
    local expected_status=$3
    local auth_header=$4
    local data=$5
    local description=$6
    
    echo -n "Testing $description... "
    
    if [ -n "$data" ]; then
        if [ -n "$auth_header" ]; then
            response=$(curl -s -w "%{http_code}" -X "$method" \
                "$SERVER_URL$endpoint" \
                -H "Content-Type: application/json" \
                -H "$auth_header" \
                -d "$data" \
                -o /tmp/response.json)
        else
            response=$(curl -s -w "%{http_code}" -X "$method" \
                "$SERVER_URL$endpoint" \
                -H "Content-Type: application/json" \
                -d "$data" \
                -o /tmp/response.json)
        fi
    else
        if [ -n "$auth_header" ]; then
            response=$(curl -s -w "%{http_code}" -X "$method" \
                "$SERVER_URL$endpoint" \
                -H "$auth_header" \
                -o /tmp/response.json)
        else
            response=$(curl -s -w "%{http_code}" -X "$method" \
                "$SERVER_URL$endpoint" \
                -o /tmp/response.json)
        fi
    fi
    
    if [ "$response" = "$expected_status" ]; then
        echo -e "${GREEN}✅ PASS${NC} (HTTP $response)"
    else
        echo -e "${RED}❌ FAIL${NC} (Expected HTTP $expected_status, got HTTP $response)"
        echo "Response body:"
        cat /tmp/response.json
        echo ""
    fi
}

# Basic connectivity tests
echo "=== Basic Connectivity Tests ==="
test_endpoint "GET" "/ping" "200" "" "" "ping endpoint"
test_endpoint "GET" "/health" "200" "" "" "public health endpoint"

# Test 404 handling
test_endpoint "GET" "/nonexistent" "404" "" "" "404 handling"

echo ""

# Authentication tests
if [ -n "$API_KEY" ]; then
    echo "=== Authentication Tests ==="
    auth_header="Authorization: Bearer $API_KEY"
    
    test_endpoint "GET" "/api/v1/health" "200" "$auth_header" "" "authenticated health endpoint"
    
    # Test invalid auth
    test_endpoint "GET" "/api/v1/health" "401" "" "" "no auth header (should fail)"
    test_endpoint "GET" "/api/v1/health" "401" "Authorization: Bearer invalid-key" "" "invalid API key (should fail)"
    
    echo ""
    echo "=== Data Endpoint Tests ==="
    
    # Test transfer manifest
    transfer_data='{
        "manifestId": "TEST-MAN-001",
        "fromLicense": "TEST-LICENSE-123", 
        "toLicense": "TEST-LICENSE-456",
        "transferDate": "2024-01-01T10:00:00.000Z",
        "items": [
            {
                "productName": "Test Product",
                "category": "flower",
                "weight": 3.5,
                "unit": "grams"
            }
        ]
    }'
    
    test_endpoint "POST" "/api/v1/transfers/manifest" "201" "$auth_header" "$transfer_data" "transfer manifest submission"
    
    # Test lab results
    lab_data='{
        "labResultId": "TEST-LAB-001",
        "sampleId": "TEST-SAMPLE-001",
        "testingLab": {
            "name": "Test Lab",
            "license": "TEST-LAB-LICENSE"
        },
        "testDate": "2024-01-01T14:30:00.000Z",
        "results": {
            "potency": {
                "thc": 18.5,
                "cbd": 0.8
            }
        }
    }'
    
    test_endpoint "POST" "/api/v1/lab-results" "201" "$auth_header" "$lab_data" "lab results submission"
    
    # Test validation errors
    invalid_transfer='{
        "manifestId": "TEST-MAN-002"
    }'
    
    test_endpoint "POST" "/api/v1/transfers/manifest" "400" "$auth_header" "$invalid_transfer" "transfer validation (should fail)"
    
    echo ""
    echo "=== Rate Limiting Test ==="
    echo "Testing rate limiting (this may take a moment)..."
    
    rate_limit_hit=false
    for i in {1..15}; do
        response=$(curl -s -w "%{http_code}" -X GET \
            "$SERVER_URL/ping" \
            -o /dev/null)
        
        if [ "$response" = "429" ]; then
            rate_limit_hit=true
            break
        fi
        
        # Small delay between requests
        sleep 0.1
    done
    
    if [ "$rate_limit_hit" = true ]; then
        echo -e "${YELLOW}⚠️  Rate limiting is working${NC} (HTTP 429 received)"
    else
        echo -e "${GREEN}✅ Rate limiting not triggered${NC} (normal operation)"
    fi
    
else
    echo "=== Skipping Authentication Tests ==="
    echo "No API key provided. Skipping authenticated endpoint tests."
    echo "Usage: $0 <server-url> <api-key>"
fi

echo ""
echo "=== Test Summary ==="
echo "Connectivity tests completed for: $SERVER_URL"
echo ""
echo "If all tests passed, your WCIA Data Exchange server is working correctly!"
echo "If tests failed, check:"
echo "  - Server is running and accessible"
echo "  - API key is valid (if provided)"
echo "  - Network connectivity"
echo "  - Server logs for errors"

# Cleanup
rm -f /tmp/response.json