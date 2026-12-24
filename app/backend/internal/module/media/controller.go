package media

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"cloudian/cloudian-scale/internal/httpserver/problem"
	"github.com/gin-gonic/gin"
)

const multipartOverheadBytes = 64 << 10

type UploadResponse struct {
	URL         string `json:"url"`
	ObjectKey   string `json:"object_key"`
	ContentType string `json:"content_type"`
	SizeBytes   int    `json:"size_bytes"`
	Width       int    `json:"width"`
	Height      int    `json:"height"`
}

type Controller struct {
	store         ObjectStore
	publicBaseURL string
}

func NewController(store ObjectStore, publicBaseURL string) *Controller {
	base := strings.TrimRight(strings.TrimSpace(publicBaseURL), "/")
	if base == "" {
		base = "/media"
	}
	return &Controller{store: store, publicBaseURL: base}
}

func RegisterRoutes(api *gin.RouterGroup, controller *Controller, requireSession, requireAdmin gin.HandlerFunc) {
	group := api.Group("/admin/media", requireSession, requireAdmin)
	group.POST("/images", controller.UploadImage)
}

func (c *Controller) UploadImage(ctx *gin.Context) {
	if c.store == nil {
		problem.Abort(ctx, http.StatusServiceUnavailable, problem.CodeServiceUnavailable,
			"Image upload storage is not configured on this server.")
		return
	}

	ctx.Request.Body = http.MaxBytesReader(ctx.Writer, ctx.Request.Body, MaxImageBytes+multipartOverheadBytes)
	file, _, err := ctx.Request.FormFile("file")
	if err != nil {
		var maxBytesErr *http.MaxBytesError
		if errors.As(err, &maxBytesErr) {
			problem.Abort(ctx, http.StatusRequestEntityTooLarge, problem.CodeValidation,
				"Image exceeds the maximum allowed size of 5 MiB.")
			return
		}
		problem.AbortValidation(ctx, []problem.Violation{{Field: "file", Reason: "must be a valid multipart image upload"}})
		return
	}
	defer file.Close()

	limited := io.LimitReader(file, MaxImageBytes+1)
	data, err := io.ReadAll(limited)
	if err != nil {
		var maxBytesErr *http.MaxBytesError
		if errors.As(err, &maxBytesErr) {
			problem.Abort(ctx, http.StatusRequestEntityTooLarge, problem.CodeValidation,
				"Image exceeds the maximum allowed size of 5 MiB.")
			return
		}
		problem.AbortValidation(ctx, []problem.Violation{{Field: "file", Reason: "could not be read"}})
		return
	}

	validated, err := ValidateImage(data)
	switch {
	case errors.Is(err, ErrPayloadTooLarge):
		problem.Abort(ctx, http.StatusRequestEntityTooLarge, problem.CodeValidation,
			"Image exceeds the maximum allowed size of 5 MiB.")
		return
	case errors.Is(err, ErrUnsupportedMediaType):
		problem.Abort(ctx, http.StatusUnsupportedMediaType, problem.CodeValidation,
			"Only JPEG, PNG, and WebP images are allowed.")
		return
	case errors.Is(err, ErrInvalidImage):
		problem.AbortValidation(ctx, []problem.Violation{{Field: "file", Reason: "must be a valid JPEG, PNG, or WebP image within 4096x4096 pixels"}})
		return
	case err != nil:
		problem.AbortInternal(ctx, err)
		return
	}

	objectKey, err := newObjectKey(validated.Extension)
	if err != nil {
		problem.AbortInternal(ctx, err)
		return
	}
	if err := c.store.PutObject(ctx.Request.Context(), objectKey, validated.ContentType, data); err != nil {
		problem.Abort(ctx, http.StatusServiceUnavailable, problem.CodeServiceUnavailable,
			"Could not persist uploaded image. Please retry shortly.")
		return
	}

	ctx.JSON(http.StatusCreated, UploadResponse{
		URL:         c.publicBaseURL + "/" + objectKey,
		ObjectKey:   objectKey,
		ContentType: validated.ContentType,
		SizeBytes:   validated.SizeBytes,
		Width:       validated.Width,
		Height:      validated.Height,
	})
}

func newObjectKey(ext string) (string, error) {
	var raw [16]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", fmt.Errorf("generate media key: %w", err)
	}
	now := time.Now().UTC()
	return fmt.Sprintf("uploads/%04d/%02d/%s%s", now.Year(), now.Month(), hex.EncodeToString(raw[:]), ext), nil
}
