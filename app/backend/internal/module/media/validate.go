package media

import (
	"bytes"
	"encoding/binary"
	"errors"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"net/http"
)

const (
	MaxImageBytes     = 5 << 20 // 5 MiB
	MaxImageDimension = 4096
)

var (
	ErrPayloadTooLarge      = errors.New("image exceeds maximum size of 5 MiB")
	ErrUnsupportedMediaType = errors.New("only JPEG, PNG, and WebP images are supported")
	ErrInvalidImage         = errors.New("image data is corrupted or exceeds allowed dimensions")
)

type ValidatedImage struct {
	ContentType string
	Extension   string
	Width       int
	Height      int
	SizeBytes   int
}

// ValidateImage inspects raw file bytes (never trusting client filename or Content-Type header),
// verifies the magic signature is JPEG/PNG/WebP, and decodes actual dimensions.
func ValidateImage(data []byte) (ValidatedImage, error) {
	if len(data) == 0 {
		return ValidatedImage{}, ErrInvalidImage
	}
	if len(data) > MaxImageBytes {
		return ValidatedImage{}, ErrPayloadTooLarge
	}

	detected := http.DetectContentType(data)
	switch detected {
	case "image/jpeg":
		cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
		if err != nil || format != "jpeg" || !validDimensions(cfg.Width, cfg.Height) {
			return ValidatedImage{}, ErrInvalidImage
		}
		return ValidatedImage{ContentType: "image/jpeg", Extension: ".jpg", Width: cfg.Width, Height: cfg.Height, SizeBytes: len(data)}, nil

	case "image/png":
		cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
		if err != nil || format != "png" || !validDimensions(cfg.Width, cfg.Height) {
			return ValidatedImage{}, ErrInvalidImage
		}
		return ValidatedImage{ContentType: "image/png", Extension: ".png", Width: cfg.Width, Height: cfg.Height, SizeBytes: len(data)}, nil

	case "image/webp":
		w, h, ok := parseWebPDimensions(data)
		if !ok || !validDimensions(w, h) {
			return ValidatedImage{}, ErrInvalidImage
		}
		return ValidatedImage{ContentType: "image/webp", Extension: ".webp", Width: w, Height: h, SizeBytes: len(data)}, nil

	default:
		return ValidatedImage{}, ErrUnsupportedMediaType
	}
}

func validDimensions(w, h int) bool {
	return w > 0 && h > 0 && w <= MaxImageDimension && h <= MaxImageDimension
}

// parseWebPDimensions reads width and height from RIFF/WEBP VP8, VP8L, or VP8X headers.
func parseWebPDimensions(data []byte) (int, int, bool) {
	if len(data) < 30 || string(data[0:4]) != "RIFF" || string(data[8:12]) != "WEBP" {
		return 0, 0, false
	}
	chunk := string(data[12:16])
	switch chunk {
	case "VP8X":
		if len(data) < 30 {
			return 0, 0, false
		}
		w := 1 + int(data[24]) + (int(data[25]) << 8) + (int(data[26]) << 16)
		h := 1 + int(data[27]) + (int(data[28]) << 8) + (int(data[29]) << 16)
		return w, h, true
	case "VP8L":
		if len(data) < 25 || data[20] != 0x2f {
			return 0, 0, false
		}
		bits := binary.LittleEndian.Uint32(data[21:25])
		w := int(bits&0x3fff) + 1
		h := int((bits>>14)&0x3fff) + 1
		return w, h, true
	case "VP8 ":
		if len(data) < 30 || data[23] != 0x9d || data[24] != 0x01 || data[25] != 0x2a {
			return 0, 0, false
		}
		w := int(binary.LittleEndian.Uint16(data[26:28]) & 0x3fff)
		h := int(binary.LittleEndian.Uint16(data[28:30]) & 0x3fff)
		return w, h, true
	default:
		return 0, 0, false
	}
}
