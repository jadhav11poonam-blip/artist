#!/bin/bash
BASE="http://localhost:3000"
PASS=0
FAIL=0
BUGS=""

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

log_pass() { echo -e "${GREEN}✅ PASS${NC} | $1"; PASS=$((PASS+1)); }
log_fail() { echo -e "${RED}❌ FAIL${NC} | $1 | $2"; FAIL=$((FAIL+1)); BUGS="$BUGS\n❌ $1 => $2"; }
log_section() { echo -e "\n${CYAN}══════════════════════════════════════════${NC}"; echo -e "${CYAN}  $1${NC}"; echo -e "${CYAN}══════════════════════════════════════════${NC}"; }

assert_success() {
  local label="$1" resp="$2"
  echo "$resp" | grep -q '"success":true' \
    && log_pass "$label" \
    || log_fail "$label" "success!=true | ${resp:0:180}"
}
assert_error() {
  local label="$1" resp="$2"
  echo "$resp" | grep -qi '"error"' \
    && log_pass "$label (error returned as expected)" \
    || log_fail "$label" "expected error, got: ${resp:0:180}"
}
assert_has() {
  local label="$1" resp="$2" field="$3"
  echo "$resp" | grep -q "\"$field\"" \
    && log_pass "$label (field '$field' exists)" \
    || log_fail "$label" "'$field' missing | ${resp:0:180}"
}
assert_eq() {
  local label="$1" got="$2" expected="$3"
  [ "$got" = "$expected" ] \
    && log_pass "$label (value=$got)" \
    || log_fail "$label" "expected=$expected got=$got"
}

# ══════════════════════════════════════════
log_section "0. SETUP — Get Tokens"
# ══════════════════════════════════════════

ADMIN_TOKEN=$(curl -s -X POST $BASE/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@artisthub.in","password":"Admin@123"}' \
  | grep -o '"token":"[^"]*"' | cut -d'"' -f4)

ARTIST_TOKEN=$(curl -s -X POST $BASE/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"arun.kadam@example.com","password":"Artist@123"}' \
  | grep -o '"token":"[^"]*"' | cut -d'"' -f4)

ARTIST2_TOKEN=$(curl -s -X POST $BASE/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"priya.sharma@example.com","password":"Artist@123"}' \
  | grep -o '"token":"[^"]*"' | cut -d'"' -f4)

ORG_TOKEN=$(curl -s -X POST $BASE/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"event.organizer@example.com","password":"Organizer@123"}' \
  | grep -o '"token":"[^"]*"' | cut -d'"' -f4)

[ -n "$ADMIN_TOKEN" ]   && log_pass "Admin token obtained"   || log_fail "Admin token"   "Login failed"
[ -n "$ARTIST_TOKEN" ]  && log_pass "Artist token obtained"  || log_fail "Artist token"  "Login failed"
[ -n "$ARTIST2_TOKEN" ] && log_pass "Artist2 token obtained" || log_fail "Artist2 token" "Login failed"
[ -n "$ORG_TOKEN" ]     && log_pass "Organizer token obtained" || log_fail "Organizer token" "Login failed"

# ══════════════════════════════════════════
log_section "1. AUTH TESTS"
# ══════════════════════════════════════════

# 1.1 Wrong password
R=$(curl -s -X POST $BASE/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"admin@artisthub.in","password":"wrongpass"}')
assert_error "Wrong password" "$R"

# 1.2 Unknown email
R=$(curl -s -X POST $BASE/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"nobody_xyz@x.com","password":"test123"}')
assert_error "Unknown email" "$R"

# 1.3 Missing password field
R=$(curl -s -X POST $BASE/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"admin@artisthub.in"}')
assert_error "Login without password" "$R"

# 1.4 Missing email field
R=$(curl -s -X POST $BASE/api/auth/login -H 'Content-Type: application/json' \
  -d '{"password":"Admin@123"}')
assert_error "Login without email" "$R"

# 1.5 Register new user
TS=$(date +%s)
R=$(curl -s -X POST $BASE/api/auth/register -H 'Content-Type: application/json' \
  -d "{\"name\":\"New Org $TS\",\"email\":\"neworg$TS@test.com\",\"password\":\"Test@1234\",\"phone\":\"9988776655\",\"role\":\"organizer\"}")
assert_success "Register new organizer" "$R"
NEW_ORG_TOKEN=$(echo "$R" | grep -o '"token":"[^"]*"' | cut -d'"' -f4)

# 1.6 Duplicate email
R=$(curl -s -X POST $BASE/api/auth/register -H 'Content-Type: application/json' \
  -d "{\"name\":\"Dup $TS\",\"email\":\"neworg$TS@test.com\",\"password\":\"Test@1234\",\"phone\":\"9988776655\",\"role\":\"organizer\"}")
assert_error "Duplicate email registration" "$R"

# 1.7 Register with weak password (< 6 chars)
R=$(curl -s -X POST $BASE/api/auth/register -H 'Content-Type: application/json' \
  -d "{\"name\":\"Weak\",\"email\":\"weak$TS@test.com\",\"password\":\"123\",\"role\":\"artist\"}")
assert_error "Register with weak password" "$R"

# 1.8 No token → protected route denied
R=$(curl -s $BASE/api/artists/my/profile)
assert_error "No auth token on protected route" "$R"

# 1.9 Invalid token
R=$(curl -s $BASE/api/artists/my/profile -H "Authorization: Bearer BADTOKEN")
assert_error "Invalid JWT token" "$R"

# 1.10 Registered user can login immediately
R=$(curl -s -X POST $BASE/api/auth/login -H 'Content-Type: application/json' \
  -d "{\"email\":\"neworg$TS@test.com\",\"password\":\"Test@1234\"}")
assert_has "Newly registered user can login" "$R" "token"

# ══════════════════════════════════════════
log_section "2. ARTIST PROFILE TESTS"
# ══════════════════════════════════════════

# 2.1 Get my profile
R=$(curl -s $BASE/api/artists/my/profile -H "Authorization: Bearer $ARTIST_TOKEN")
assert_success "Artist get my profile" "$R"

# 2.2 Update profile
R=$(curl -s -X PUT $BASE/api/artists/my/profile \
  -H "Authorization: Bearer $ARTIST_TOKEN" -H 'Content-Type: application/json' \
  -d '{"bio":"Test bio updated","city":"Mumbai","state":"Maharashtra","experience_years":5}')
assert_success "Artist update profile" "$R"

# 2.3 Organizer cannot access artist profile endpoint
R=$(curl -s $BASE/api/artists/my/profile -H "Authorization: Bearer $ORG_TOKEN")
assert_error "Organizer blocked from artist profile" "$R"

# ══════════════════════════════════════════
log_section "3. ARTIST RATES TESTS"
# ══════════════════════════════════════════

# 3.1 Add rate
R=$(curl -s -X POST $BASE/api/artists/rates \
  -H "Authorization: Bearer $ARTIST_TOKEN" -H 'Content-Type: application/json' \
  -d '{"event_type":"corporate","min_rate":30000,"max_rate":80000,"duration_hours":3}')
assert_success "Artist add rate" "$R"
RATE_ID=$(echo "$R" | grep -o '"id":[0-9]*' | head -1 | cut -d: -f2)

# 3.2 Get rates
R=$(curl -s $BASE/api/artists/rates -H "Authorization: Bearer $ARTIST_TOKEN")
assert_success "Artist get rates" "$R"

# 3.3 Delete rate
if [ -n "$RATE_ID" ]; then
  R=$(curl -s -X DELETE $BASE/api/artists/rates/$RATE_ID -H "Authorization: Bearer $ARTIST_TOKEN")
  assert_success "Artist delete rate" "$R"
fi

# 3.4 Organizer cannot add artist rate
R=$(curl -s -X POST $BASE/api/artists/rates \
  -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' \
  -d '{"event_type":"wedding","min_rate":10000,"max_rate":50000}')
assert_error "Organizer blocked from adding artist rate" "$R"

# ══════════════════════════════════════════
log_section "4. ARTIST WORKS TESTS"
# ══════════════════════════════════════════

# 4.1 Add work
R=$(curl -s -X POST $BASE/api/artists/works \
  -H "Authorization: Bearer $ARTIST_TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Test Film 2026","type":"movie","role":"Lead Actor","year":2026,"status":"released","platform":"netflix"}')
assert_success "Artist add work" "$R"
WORK_ID=$(echo "$R" | grep -o '"id":[0-9]*' | head -1 | cut -d: -f2)

# 4.2 Update work
if [ -n "$WORK_ID" ]; then
  R=$(curl -s -X PUT $BASE/api/artists/works/$WORK_ID \
    -H "Authorization: Bearer $ARTIST_TOKEN" -H 'Content-Type: application/json' \
    -d '{"title":"Test Film 2026 Updated","type":"movie","role":"Director","year":2026,"status":"released","platform":"amazon"}')
  assert_success "Artist update work" "$R"
fi

# 4.3 Delete work
if [ -n "$WORK_ID" ]; then
  R=$(curl -s -X DELETE $BASE/api/artists/works/$WORK_ID -H "Authorization: Bearer $ARTIST_TOKEN")
  assert_success "Artist delete work" "$R"
fi

# 4.4 Delete already-deleted work
if [ -n "$WORK_ID" ]; then
  R=$(curl -s -X DELETE $BASE/api/artists/works/$WORK_ID -H "Authorization: Bearer $ARTIST_TOKEN")
  assert_error "Delete non-existent work returns error" "$R"
fi

# ══════════════════════════════════════════
log_section "5. ARTIST AVAILABILITY TESTS"
# ══════════════════════════════════════════

# 5.1 Set available date
R=$(curl -s -X POST $BASE/api/artists/availability \
  -H "Authorization: Bearer $ARTIST_TOKEN" -H 'Content-Type: application/json' \
  -d '{"date":"2027-11-11","status":"available"}')
assert_success "Artist set availability (available)" "$R"

# 5.2 Set blocked date
R=$(curl -s -X POST $BASE/api/artists/availability \
  -H "Authorization: Bearer $ARTIST_TOKEN" -H 'Content-Type: application/json' \
  -d '{"date":"2027-12-25","status":"blocked","note":"Holiday"}')
assert_success "Artist set availability (blocked)" "$R"

# 5.3 Invalid status
R=$(curl -s -X POST $BASE/api/artists/availability \
  -H "Authorization: Bearer $ARTIST_TOKEN" -H 'Content-Type: application/json' \
  -d '{"date":"2027-11-20","status":"invalid_status"}')
# Should either error or sanitize - check not a 500
echo "$R" | grep -qv '"Internal Server Error"' && log_pass "Invalid availability status handled gracefully" || log_fail "Invalid availability status" "Server 500 error: $R"

# ══════════════════════════════════════════
log_section "6. REFERRAL TESTS"
# ══════════════════════════════════════════

# 6.1 Artist get referral info
R=$(curl -s $BASE/api/artists/referral/info -H "Authorization: Bearer $ARTIST_TOKEN")
assert_success "Artist get referral info" "$R"
assert_has "Referral info has referral_code" "$R" "referral_code"

# 6.2 Referral code should exist
REF_CODE=$(echo "$R" | grep -o '"referral_code":"[^"]*"' | cut -d'"' -f4)
[ -n "$REF_CODE" ] && log_pass "Referral code is non-empty ($REF_CODE)" || log_fail "Referral code" "empty or missing"

# 6.3 Register with referral code
TS3=$(date +%s)
R=$(curl -s -X POST $BASE/api/auth/register -H 'Content-Type: application/json' \
  -d "{\"name\":\"Referred Artist $TS3\",\"email\":\"referred$TS3@test.com\",\"password\":\"Test@1234\",\"role\":\"artist\",\"referral_code\":\"$REF_CODE\"}")
assert_success "Register new artist with referral code" "$R"

# ══════════════════════════════════════════
log_section "7. EVENT TESTS"
# ══════════════════════════════════════════

# 7.1 Create event
R=$(curl -s -X POST $BASE/api/events \
  -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Main Test Event 2027","event_type":"concert","event_date":"2027-11-25","budget_min":70000,"budget_max":180000,"city":"Mumbai","duration_hours":3}')
assert_success "Organizer create event" "$R"
EVENT_ID=$(echo "$R" | grep -o '"event_id":[0-9]*' | cut -d: -f2)
echo -e "  ${YELLOW}→ Event ID: $EVENT_ID${NC}"

# 7.2 Get event list
R=$(curl -s $BASE/api/events -H "Authorization: Bearer $ORG_TOKEN")
assert_success "Organizer list events" "$R"

# 7.3 Get single event detail
R=$(curl -s $BASE/api/events/$EVENT_ID -H "Authorization: Bearer $ORG_TOKEN")
assert_success "Get event detail" "$R"

# 7.4 Artist cannot create event
R=$(curl -s -X POST $BASE/api/events \
  -H "Authorization: Bearer $ARTIST_TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Hack","event_type":"concert","event_date":"2027-11-25","budget_min":1000,"budget_max":5000}')
assert_error "Artist blocked from creating event" "$R"

# 7.5 Missing required fields
R=$(curl -s -X POST $BASE/api/events \
  -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Incomplete"}')
assert_error "Event missing required fields" "$R"

# 7.6 Non-existent event
R=$(curl -s $BASE/api/events/99999 -H "Authorization: Bearer $ORG_TOKEN")
assert_error "Non-existent event returns 404" "$R"

# 7.7 Get artist suggestions
R=$(curl -s "$BASE/api/events/suggestions/artists?event_type=concert&budget_max=180000" \
  -H "Authorization: Bearer $ORG_TOKEN")
assert_success "Get suggested artists for event" "$R"

# 7.8 Send booking request (to artist profile id=1, Arun Kadam)
R=$(curl -s -X POST $BASE/api/events/$EVENT_ID/request \
  -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' \
  -d '{"artist_id":1,"offered_amount":100000,"message":"Please perform!"}')
assert_success "Send booking request to artist" "$R"
BOOKING_ID=$(echo "$R" | grep -o '"booking_id":[0-9]*' | cut -d: -f2)
echo -e "  ${YELLOW}→ Booking ID: $BOOKING_ID${NC}"

# 7.9 Duplicate booking request → error
R=$(curl -s -X POST $BASE/api/events/$EVENT_ID/request \
  -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' \
  -d '{"artist_id":1,"offered_amount":100000,"message":"Duplicate"}')
assert_error "Duplicate booking request blocked" "$R"

# ══════════════════════════════════════════
log_section "8. BOOKING RESPOND TESTS"
# ══════════════════════════════════════════

# 8.1 Artist views own bookings
R=$(curl -s $BASE/api/artists/bookings/my -H "Authorization: Bearer $ARTIST_TOKEN")
assert_success "Artist get own bookings" "$R"

# 8.2 Artist accepts booking
if [ -n "$BOOKING_ID" ]; then
  R=$(curl -s -X PUT $BASE/api/artists/bookings/$BOOKING_ID/respond \
    -H "Authorization: Bearer $ARTIST_TOKEN" -H 'Content-Type: application/json' \
    -d '{"status":"accepted","note":"Happy to perform!"}')
  assert_success "Artist accept booking" "$R"
fi

# 8.3 Artist2 cannot accept another artist's booking
if [ -n "$BOOKING_ID" ]; then
  R=$(curl -s -X PUT $BASE/api/artists/bookings/$BOOKING_ID/respond \
    -H "Authorization: Bearer $ARTIST2_TOKEN" -H 'Content-Type: application/json' \
    -d '{"status":"accepted"}')
  assert_error "Artist2 blocked from responding to Artist1 booking" "$R"
fi

# 8.4 Accept already-accepted booking (idempotent or error)
if [ -n "$BOOKING_ID" ]; then
  R=$(curl -s -X PUT $BASE/api/artists/bookings/$BOOKING_ID/respond \
    -H "Authorization: Bearer $ARTIST_TOKEN" -H 'Content-Type: application/json' \
    -d '{"status":"accepted"}')
  echo "$R" | grep -qE '"success"|"error"' \
    && log_pass "Re-accept already-accepted booking handled (no crash)" \
    || log_fail "Re-accept already-accepted" "no response: $R"
fi

# ══════════════════════════════════════════
log_section "9. CONFIRM & PAYMENT TESTS"
# ══════════════════════════════════════════

# 9.1 Organizer confirms artist
if [ -n "$EVENT_ID" ] && [ -n "$BOOKING_ID" ]; then
  R=$(curl -s -X POST $BASE/api/events/$EVENT_ID/confirm/$BOOKING_ID \
    -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' -d '{}')
  assert_success "Organizer confirm artist" "$R"
  assert_has "Confirm response has payment_info" "$R" "payment_info"
fi

# 9.2 Confirm non-existent booking
R=$(curl -s -X POST $BASE/api/events/$EVENT_ID/confirm/99999 \
  -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' -d '{}')
assert_error "Confirm non-existent booking returns error" "$R"

# 9.3 Process payment
if [ -n "$BOOKING_ID" ]; then
  R=$(curl -s -X POST $BASE/api/payments/process \
    -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' \
    -d "{\"booking_id\":$BOOKING_ID,\"payment_method\":\"upi\",\"upi_id\":\"test@okaxis\"}")
  assert_success "Process payment (UPI)" "$R"
  assert_has "Payment response has transaction_id" "$R" "transaction_id"
  TXN=$(echo "$R" | grep -o '"transaction_id":"[^"]*"' | cut -d'"' -f4)
  echo -e "  ${YELLOW}→ TXN: $TXN${NC}"
fi

# 9.4 Double payment on same booking → error
if [ -n "$BOOKING_ID" ]; then
  R=$(curl -s -X POST $BASE/api/payments/process \
    -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' \
    -d "{\"booking_id\":$BOOKING_ID,\"payment_method\":\"card\"}")
  assert_error "Double payment on same booking blocked" "$R"
fi

# 9.5 Organizer view own payments
R=$(curl -s $BASE/api/payments/my -H "Authorization: Bearer $ORG_TOKEN")
assert_success "Organizer view payments" "$R"

# 9.6 Artist view own payments
R=$(curl -s $BASE/api/payments/my -H "Authorization: Bearer $ARTIST_TOKEN")
assert_success "Artist view payments" "$R"

# 9.7 Payment without auth
R=$(curl -s -X POST $BASE/api/payments/process -H 'Content-Type: application/json' \
  -d '{"booking_id":1,"payment_method":"upi"}')
assert_error "Payment without auth blocked" "$R"

# ══════════════════════════════════════════
log_section "10. CANCEL BOOKING (50% REFUND) TESTS"
# ══════════════════════════════════════════

# Setup: create a new event+booking+accept+confirm+pay  for cancel testing
TS4=$(date +%s)
CEV=$(curl -s -X POST $BASE/api/events \
  -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' \
  -d "{\"title\":\"Cancel Test $TS4\",\"event_type\":\"wedding\",\"event_date\":\"2027-12-20\",\"budget_min\":40000,\"budget_max\":100000,\"city\":\"Nashik\"}")
CEV_ID=$(echo "$CEV" | grep -o '"event_id":[0-9]*' | cut -d: -f2)

CBK=$(curl -s -X POST $BASE/api/events/$CEV_ID/request \
  -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' \
  -d '{"artist_id":1,"offered_amount":60000,"message":"Please sing at our wedding"}')
CBK_ID=$(echo "$CBK" | grep -o '"booking_id":[0-9]*' | cut -d: -f2)
echo -e "  ${YELLOW}→ Cancel-test Event=$CEV_ID Booking=$CBK_ID${NC}"

curl -s -X PUT $BASE/api/artists/bookings/$CBK_ID/respond \
  -H "Authorization: Bearer $ARTIST_TOKEN" -H 'Content-Type: application/json' \
  -d '{"status":"accepted"}' > /dev/null

curl -s -X POST $BASE/api/events/$CEV_ID/confirm/$CBK_ID \
  -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' -d '{}' > /dev/null

PAID_R=$(curl -s -X POST $BASE/api/payments/process \
  -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' \
  -d "{\"booking_id\":$CBK_ID,\"payment_method\":\"upi\",\"upi_id\":\"test@okaxis\"}")
echo -e "  ${YELLOW}→ Payment: $(echo $PAID_R | grep -o '"success":[^,}]*')${NC}"

# 10.1 Cancel paid booking → 50% refund
R=$(curl -s -X POST $BASE/api/payments/cancel/$CBK_ID \
  -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' \
  -d '{"reason":"Venue cancelled suddenly"}')
assert_success "Cancel paid booking (50% refund)" "$R"
REFUND=$(echo "$R" | grep -o '"refund_amount":[0-9]*' | cut -d: -f2)
assert_eq "50% refund = ₹30000 (50% of ₹60000)" "$REFUND" "30000"
echo -e "  ${YELLOW}→ Refund: ₹$REFUND${NC}"

# 10.2 Cancel already-cancelled → error
R=$(curl -s -X POST $BASE/api/payments/cancel/$CBK_ID \
  -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' \
  -d '{"reason":"Re-cancel"}')
assert_error "Re-cancel already-cancelled booking" "$R"

# 10.3 Cancel non-existent booking
R=$(curl -s -X POST $BASE/api/payments/cancel/99999 \
  -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' \
  -d '{"reason":"test"}')
assert_error "Cancel non-existent booking" "$R"

# 10.4 Artist cannot cancel organizer's booking
R=$(curl -s -X POST $BASE/api/payments/cancel/$BOOKING_ID \
  -H "Authorization: Bearer $ARTIST_TOKEN" -H 'Content-Type: application/json' \
  -d '{"reason":"Unauthorized"}')
assert_error "Artist blocked from cancelling organizer booking" "$R"

# 10.5 Cancel booking without payment (no-cost cancel)
FCEV=$(curl -s -X POST $BASE/api/events \
  -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' \
  -d "{\"title\":\"Free Cancel $TS4\",\"event_type\":\"corporate\",\"event_date\":\"2027-12-28\",\"budget_min\":10000,\"budget_max\":50000,\"city\":\"Pune\"}")
FCEV_ID=$(echo "$FCEV" | grep -o '"event_id":[0-9]*' | cut -d: -f2)

FCBK=$(curl -s -X POST $BASE/api/events/$FCEV_ID/request \
  -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' \
  -d '{"artist_id":1,"offered_amount":30000,"message":"Quick gig"}')
FCBK_ID=$(echo "$FCBK" | grep -o '"booking_id":[0-9]*' | cut -d: -f2)

curl -s -X PUT $BASE/api/artists/bookings/$FCBK_ID/respond \
  -H "Authorization: Bearer $ARTIST_TOKEN" -H 'Content-Type: application/json' \
  -d '{"status":"accepted"}' > /dev/null

R=$(curl -s -X POST $BASE/api/payments/cancel/$FCBK_ID \
  -H "Authorization: Bearer $ORG_TOKEN" -H 'Content-Type: application/json' \
  -d '{"reason":"Changed my mind before payment"}')
assert_success "Cancel accepted-but-unpaid booking (free cancel)" "$R"
FREE_REFUND=$(echo "$R" | grep -o '"refund_amount":[0-9]*' | cut -d: -f2)
assert_eq "Free cancel refund = ₹0 (no payment made)" "$FREE_REFUND" "0"

# ══════════════════════════════════════════
log_section "11. ADMIN TESTS"
# ══════════════════════════════════════════

# 11.1 Dashboard
R=$(curl -s $BASE/api/admin/dashboard -H "Authorization: Bearer $ADMIN_TOKEN")
assert_success "Admin dashboard" "$R"
assert_has "Dashboard has stats" "$R" "stats"

# 11.2 All artists
R=$(curl -s $BASE/api/admin/artists -H "Authorization: Bearer $ADMIN_TOKEN")
assert_success "Admin list artists" "$R"
CNT=$(echo "$R" | grep -o '"user_id"' | wc -l | tr -d ' ')
echo -e "  ${YELLOW}→ Artist count: $CNT${NC}"

# 11.3 Artist earnings breakdown
R=$(curl -s $BASE/api/admin/artists/2/earnings -H "Authorization: Bearer $ADMIN_TOKEN")
assert_success "Admin artist earnings (user_id=2)" "$R"
assert_has "Earnings has direct_earnings" "$R" "direct_earnings"
assert_has "Earnings has referral_earnings" "$R" "referral_earnings"
assert_has "Earnings has grand_total" "$R" "grand_total"
assert_has "Earnings has recent_payments" "$R" "recent_payments"

# 11.4 Non-existent artist earnings
R=$(curl -s $BASE/api/admin/artists/99999/earnings -H "Authorization: Bearer $ADMIN_TOKEN")
assert_error "Admin earnings for non-existent artist" "$R"

# 11.5 Filter artists by status
R=$(curl -s "$BASE/api/admin/artists?status=approved" -H "Authorization: Bearer $ADMIN_TOKEN")
assert_success "Admin filter artists: approved" "$R"

R=$(curl -s "$BASE/api/admin/artists?status=pending" -H "Authorization: Bearer $ADMIN_TOKEN")
assert_success "Admin filter artists: pending" "$R"

# 11.6 Search artists
R=$(curl -s "$BASE/api/admin/artists?search=priya" -H "Authorization: Bearer $ADMIN_TOKEN")
assert_success "Admin search artists by name" "$R"

# 11.7 Approve artist
R=$(curl -s -X PUT $BASE/api/admin/artists/2/approve \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' \
  -d '{"note":"Verified and approved"}')
assert_success "Admin approve artist" "$R"

# 11.8 Toggle featured
R=$(curl -s -X PUT $BASE/api/admin/artists/2/feature -H "Authorization: Bearer $ADMIN_TOKEN")
assert_success "Admin toggle artist featured" "$R"

# 11.9 All payments
R=$(curl -s $BASE/api/admin/payments -H "Authorization: Bearer $ADMIN_TOKEN")
assert_success "Admin list all payments" "$R"

# 11.10 Release payment
R=$(curl -s -X PUT $BASE/api/admin/payments/1/release -H "Authorization: Bearer $ADMIN_TOKEN")
echo "$R" | grep -qE '"success"|"error"' \
  && log_pass "Admin release payment (response received)" \
  || log_fail "Admin release payment" "no valid response: $R"

# 11.11 All events
R=$(curl -s $BASE/api/admin/events -H "Authorization: Bearer $ADMIN_TOKEN")
assert_success "Admin list all events" "$R"

# 11.12 Referrals
R=$(curl -s $BASE/api/admin/referrals -H "Authorization: Bearer $ADMIN_TOKEN")
assert_success "Admin list referrals" "$R"
assert_has "Referrals has total_pending" "$R" "total_pending"

# 11.13 All users
R=$(curl -s $BASE/api/admin/users -H "Authorization: Bearer $ADMIN_TOKEN")
assert_success "Admin list all users" "$R"

# 11.14 Create user via admin
ATS=$(date +%s)
R=$(curl -s -X POST $BASE/api/admin/users \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' \
  -d "{\"name\":\"AdminMade $ATS\",\"email\":\"adminmade$ATS@test.com\",\"password\":\"Test@1234\",\"role\":\"artist\"}")
assert_success "Admin create user" "$R"
ADM_NEW_ID=$(echo "$R" | grep -o '"userId":[0-9]*' | cut -d: -f2)

# 11.15 Create duplicate user via admin
R=$(curl -s -X POST $BASE/api/admin/users \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' \
  -d "{\"name\":\"AdminMade $ATS\",\"email\":\"adminmade$ATS@test.com\",\"password\":\"Test@1234\",\"role\":\"artist\"}")
assert_error "Admin create duplicate user blocked" "$R"

# 11.16 Get user detail
if [ -n "$ADM_NEW_ID" ]; then
  R=$(curl -s $BASE/api/admin/users/$ADM_NEW_ID -H "Authorization: Bearer $ADMIN_TOKEN")
  assert_success "Admin get user detail" "$R"
fi

# 11.17 Toggle user status
if [ -n "$ADM_NEW_ID" ]; then
  R=$(curl -s -X PUT $BASE/api/admin/users/$ADM_NEW_ID/toggle -H "Authorization: Bearer $ADMIN_TOKEN")
  assert_success "Admin toggle user status (disable)" "$R"
  R=$(curl -s -X PUT $BASE/api/admin/users/$ADM_NEW_ID/toggle -H "Authorization: Bearer $ADMIN_TOKEN")
  assert_success "Admin toggle user status (re-enable)" "$R"
fi

# 11.18 Reset artist password
if [ -n "$ADM_NEW_ID" ]; then
  R=$(curl -s -X PUT $BASE/api/admin/artists/$ADM_NEW_ID/reset-password \
    -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' \
    -d '{"new_password":"NewPass@123"}')
  assert_success "Admin reset artist password" "$R"
fi

# 11.19 Reset password too short
if [ -n "$ADM_NEW_ID" ]; then
  R=$(curl -s -X PUT $BASE/api/admin/artists/$ADM_NEW_ID/reset-password \
    -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' \
    -d '{"new_password":"abc"}')
  assert_error "Admin reset password too short blocked" "$R"
fi

# 11.20 Delete user
if [ -n "$ADM_NEW_ID" ]; then
  R=$(curl -s -X DELETE $BASE/api/admin/users/$ADM_NEW_ID -H "Authorization: Bearer $ADMIN_TOKEN")
  assert_success "Admin delete user" "$R"
fi

# 11.21 Delete already-deleted user
if [ -n "$ADM_NEW_ID" ]; then
  R=$(curl -s -X DELETE $BASE/api/admin/users/$ADM_NEW_ID -H "Authorization: Bearer $ADMIN_TOKEN")
  assert_error "Delete already-deleted user returns error" "$R"
fi

# 11.22 Admin cannot delete self
R=$(curl -s -X DELETE $BASE/api/admin/users/1 -H "Authorization: Bearer $ADMIN_TOKEN")
assert_error "Admin cannot delete own account" "$R"

# 11.23 Admin notifications
R=$(curl -s $BASE/api/admin/notifications -H "Authorization: Bearer $ADMIN_TOKEN")
assert_success "Admin get notifications" "$R"

# ══════════════════════════════════════════
log_section "12. PERMISSION / SECURITY TESTS"
# ══════════════════════════════════════════

# 12.1 Artist cannot access admin dashboard
R=$(curl -s $BASE/api/admin/dashboard -H "Authorization: Bearer $ARTIST_TOKEN")
assert_error "Artist blocked from admin dashboard" "$R"

# 12.2 Organizer cannot access admin
R=$(curl -s $BASE/api/admin/dashboard -H "Authorization: Bearer $ORG_TOKEN")
assert_error "Organizer blocked from admin dashboard" "$R"

# 12.3 Artist cannot list admin artists
R=$(curl -s $BASE/api/admin/artists -H "Authorization: Bearer $ARTIST_TOKEN")
assert_error "Artist blocked from admin artists list" "$R"

# 12.4 Organizer cannot see admin payments
R=$(curl -s $BASE/api/admin/payments -H "Authorization: Bearer $ORG_TOKEN")
assert_error "Organizer blocked from admin payments" "$R"

# 12.5 Artist cannot access admin events
R=$(curl -s $BASE/api/admin/events -H "Authorization: Bearer $ARTIST_TOKEN")
assert_error "Artist blocked from admin events list" "$R"

# 12.6 Organizer cannot access artist earnings
R=$(curl -s $BASE/api/admin/artists/2/earnings -H "Authorization: Bearer $ORG_TOKEN")
assert_error "Organizer blocked from artist earnings endpoint" "$R"

# ══════════════════════════════════════════
log_section "13. NOTIFICATIONS TESTS"
# ══════════════════════════════════════════

# 13.1 Artist notifications
R=$(curl -s $BASE/api/notifications -H "Authorization: Bearer $ARTIST_TOKEN")
assert_success "Artist get notifications" "$R"
assert_has "Notifications has notifications array" "$R" "notifications"

# 13.2 Organizer notifications
R=$(curl -s $BASE/api/notifications -H "Authorization: Bearer $ORG_TOKEN")
assert_success "Organizer get notifications" "$R"

# 13.3 No auth
R=$(curl -s $BASE/api/notifications)
assert_error "Notifications without auth blocked" "$R"

# ══════════════════════════════════════════
log_section "14. INFRASTRUCTURE TESTS"
# ══════════════════════════════════════════

# 14.1 Health
R=$(curl -s $BASE/api/health)
STATUS=$(echo "$R" | grep -o '"status":"[^"]*"' | cut -d'"' -f4)
assert_eq "Health check status=ok" "$STATUS" "ok"

# 14.2 Static JS served
HTTP=$(curl -s -o /dev/null -w "%{http_code}" $BASE/static/app.js)
assert_eq "Static app.js (HTTP 200)" "$HTTP" "200"

# 14.3 Static CSS served
HTTP=$(curl -s -o /dev/null -w "%{http_code}" $BASE/static/style.css)
assert_eq "Static style.css (HTTP 200)" "$HTTP" "200"

# 14.4 SPA fallback for unknown routes
HTTP=$(curl -s -o /dev/null -w "%{http_code}" $BASE/random/unknown/path)
assert_eq "SPA fallback returns 200" "$HTTP" "200"

# 14.5 Root returns HTML
CT=$(curl -s -o /dev/null -w "%{content_type}" $BASE/)
echo "$CT" | grep -qi "html" \
  && log_pass "Root returns HTML content-type ($CT)" \
  || log_fail "Root content-type" "expected html, got $CT"

# ══════════════════════════════════════════
log_section "FINAL RESULTS"
# ══════════════════════════════════════════

TOTAL=$((PASS+FAIL))
echo ""
echo -e "${GREEN}✅ Passed : $PASS / $TOTAL${NC}"
if [ $FAIL -gt 0 ]; then
  echo -e "${RED}❌ Failed : $FAIL / $TOTAL${NC}"
  echo -e "\n${RED}─── BUGS FOUND ───${NC}$BUGS"
  exit 1
else
  echo -e "${GREEN}🎉 ALL $TOTAL TESTS PASSED!${NC}"
fi
