package media

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"image"
	"image/color"
	"image/png"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

type memoryStore struct {
	err     error
	objects map[string][]byte
}

func (m *memoryStore) PutObject(_ context.Context, key, _ string, data []byte) error {
	if m.err != nil {
		return m.err
	}
	if m.objects == nil {
		m.objects = make(map[string][]byte)
	}
	m.objects[key] = append([]byte(nil), data...)
	return nil
}

func makePNG(t *testing.T, w, h int) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	img.Set(0, 0, color.RGBA{R: 255, G: 0, B: 0, A: 255})
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatalf("encode png: %v", err)
	}
	return buf.Bytes()
}

func performUpload(router *gin.Engine, filename string, payload []byte) *httptest.ResponseRecorder {
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	part, _ := writer.CreateFormFile("file", filename)
	_, _ = part.Write(payload)
	_ = writer.Close()

	req := httptest.NewRequest(http.MethodPost, "/api/admin/media/images", &body)
	req.Header.Set("Content-Type", writer.FormDataContentType())
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	return rec
}

func TestMediaUploadValidatesContentAndPersistsOpaqueKey(t *testing.T) {
	gin.SetMode(gin.TestMode)
	store := &memoryStore{}
	router := gin.New()
	RegisterRoutes(router.Group("/api"), NewController(store, "/media"), func(c *gin.Context) { c.Next() }, func(c *gin.Context) { c.Next() })

	// 1. Valid PNG upload succeeds and uses a server-generated opaque key (ignores client filename).
	pngBytes := makePNG(t, 16, 12)
	rec := performUpload(router, "../../evil-secret-user.png", pngBytes)
	if rec.Code != http.StatusCreated {
		t.Fatalf("valid PNG status = %d, want 201; body = %s", rec.Code, rec.Body.String())
	}
	var resp UploadResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if strings.Contains(resp.ObjectKey, "evil") || !strings.HasPrefix(resp.URL, "/media/uploads/") {
		t.Fatalf("unexpected url/key: %+v", resp)
	}
	if resp.Width != 16 || resp.Height != 12 || resp.ContentType != "image/png" {
		t.Fatalf("unexpected metadata: %+v", resp)
	}
	if _, ok := store.objects[resp.ObjectKey]; !ok {
		t.Fatalf("object %q not written to store", resp.ObjectKey)
	}

	// 2. Spoofed SVG/HTML with .png extension is rejected with 415.
	svgRec := performUpload(router, "fake.png", []byte("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"))
	if svgRec.Code != http.StatusUnsupportedMediaType {
		t.Fatalf("SVG status = %d, want 415", svgRec.Code)
	}

	// 3. Corrupted PNG header is rejected with 422.
	corruptRec := performUpload(router, "broken.png", []byte("\x89PNG\r\n\x1a\nnot-real-chunks"))
	if corruptRec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("corrupt PNG status = %d, want 422; body = %s", corruptRec.Code, corruptRec.Body.String())
	}

	// 4. Oversized file (> 5 MiB) is rejected with 413.
	oversized := make([]byte, MaxImageBytes+10)
	copy(oversized, pngBytes)
	bigRec := performUpload(router, "huge.png", oversized)
	if bigRec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("oversized status = %d, want 413", bigRec.Code)
	}

	// 5. Storage error returns 503.
	store.err = errors.New("minio down")
	errRec := performUpload(router, "ok.png", pngBytes)
	if errRec.Code != http.StatusServiceUnavailable {
		t.Fatalf("storage error status = %d, want 503", errRec.Code)
	}
}
