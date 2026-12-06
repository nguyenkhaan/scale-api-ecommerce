package ratelimit

import (
	"crypto/sha256"
	"encoding/hex"
	"net/http"

	"cloudian/cloudian-scale/internal/module/auth"

	"github.com/gin-gonic/gin"
)

// Group is a set of routes sharing one budget. Gateway callbacks (POST /payment-callbacks/simulator) are in no group
// on purpose: the sender does not retry a 429, so limiting them would drop confirmed payments; they are signed and
// their rate is bounded by the gateway. The simulator's control API has its own budget.
type Group string

const (
	GroupAuth     Group = "auth"
	GroupCheckout Group = "checkout"
	GroupCart     Group = "cart"
	GroupCatalog  Group = "catalog"
	GroupPayment  Group = "payment"
)

var routes = map[string]Group{
	http.MethodPost + " /api/auth/login":               GroupAuth,
	http.MethodPost + " /api/auth/register":            GroupAuth,
	http.MethodPost + " /api/orders":                   GroupCheckout,
	http.MethodGet + " /api/cart":                      GroupCart,
	http.MethodPut + " /api/cart/items/:skuId":         GroupCart,
	http.MethodDelete + " /api/cart/items/:skuId":      GroupCart,
	http.MethodPost + " /api/checkout/preview":         GroupCart,
	http.MethodGet + " /api/products":                  GroupCatalog,
	http.MethodGet + " /api/products/:productId":       GroupCatalog,
	http.MethodGet + " /api/categories":                GroupCatalog,
	http.MethodGet + " /api/flash-sales":               GroupCatalog,
	http.MethodGet + " /api/flash-sales/:flashSaleId":  GroupCatalog,
	http.MethodGet + " /api/store":                     GroupCatalog,
	http.MethodPost + " /api/payment-simulator/events": GroupPayment,
}

// groupOf matches the route template, never the raw path, so IDs cannot create new budgets.
func groupOf(ctx *gin.Context) (Group, bool) {
	group, ok := routes[ctx.Request.Method+" "+ctx.FullPath()]
	return group, ok
}

// subjectOf is the client IP (through trusted proxies only) for groups open to anonymous callers, where a cookie
// value proves nothing and a random one would mint a fresh budget. Checkout and cart require a session, so there the
// hashed session token (never the token itself) keeps users behind one NAT apart; a forged cookie still meets the
// group's total budget and is refused by the session check.
func subjectOf(ctx *gin.Context, group Group) string {
	if group != GroupCheckout && group != GroupCart {
		return "ip:" + ctx.ClientIP()
	}
	if token, err := ctx.Cookie(auth.SessionCookieName); err == nil && token != "" {
		sum := sha256.Sum256([]byte(token))
		return "s:" + hex.EncodeToString(sum[:16])
	}
	return "ip:" + ctx.ClientIP()
}
