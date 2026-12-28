import json, sys, time, uuid, urllib.request, http.cookiejar
B = "http://127.0.0.1:8080"
jar = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
csrf = None
def call(method, path, body=None, extra=None):
    h = {"Content-Type": "application/json"}
    if csrf: h["X-CSRF-Token"] = csrf
    h.update(extra or {})
    req = urllib.request.Request(B + path, data=json.dumps(body).encode() if body is not None else None, method=method, headers=h)
    try:
        with op.open(req) as r: return r.status, json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"null")
s, r = call("POST", "/api/auth/login", {"email": "customer@gmail.com", "password": "cloudian"}); csrf = r["csrf_token"]; print("login", s)
s, prods = call("GET", "/api/products?limit=20"); print("products", s, len(prods["items"]))
sku = None
for p in prods["items"]:
    s, d = call("GET", f"/api/products/{p['id']}")
    for k in d.get("skus", []):
        if (k.get("available") or k.get("available_quantity") or 0) > 0 or k.get("in_stock"): sku = k["id"]; break
    if sku: break
if not sku: sku = d["skus"][0]["id"]
s, r = call("PUT", f"/api/cart/items/{sku}", {"quantity": 1, "price_source": "regular", "flash_sale_item_id": None}); print("cart put", s)
s, cart = call("GET", "/api/cart")
items = [{"cart_item_id": i["id"], "version": i["version"]} for i in cart["items"] if i["sku_id"] == sku]
s, pv = call("POST", "/api/checkout/preview", {"items": items}); print("preview", s)
body = {"lines": pv["lines"], "currency": "VND", "expected_total": pv["total_amount"], "recipient": {"name": "Khach Demo", "phone": "0900000000", "address": "1 Demo Street"}}
key = str(uuid.uuid4())
s, order = call("POST", "/api/orders", body, {"Idempotency-Key": key}); print("order", s, order.get("status"), order.get("id"))
s2, again = call("POST", "/api/orders", body, {"Idempotency-Key": key}); print("replay same key", s2, again.get("id") == order.get("id"))
for _ in range(20):
    s, n = call("GET", "/api/notifications")
    items = n.get("items", []) if isinstance(n, dict) else []
    if any(order.get("id") in json.dumps(x) for x in items): print("notification received", s, len(items)); break
    time.sleep(1)
else: print("notification NOT received", s, n)
