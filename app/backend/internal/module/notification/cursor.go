package notification

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"strings"
	"time"
)

var ErrInvalidCursor = errors.New("invalid notification cursor")

type notificationCursor struct {
	OccurredAt time.Time `json:"o"`
	ID         string    `json:"i"`
}

func encodeCursor(cursor notificationCursor) (string, error) {
	cursor.OccurredAt = cursor.OccurredAt.UTC()
	payload, err := json.Marshal(cursor)
	if err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(payload), nil
}

func decodeCursor(raw string) (notificationCursor, error) {
	if raw == "" || len(raw) > 500 {
		return notificationCursor{}, ErrInvalidCursor
	}
	payload, err := base64.RawURLEncoding.DecodeString(raw)
	if err != nil {
		return notificationCursor{}, ErrInvalidCursor
	}
	var cursor notificationCursor
	if err := json.Unmarshal(payload, &cursor); err != nil || cursor.OccurredAt.IsZero() {
		return notificationCursor{}, ErrInvalidCursor
	}
	id, ok := normalizeUUID(cursor.ID)
	if !ok {
		return notificationCursor{}, ErrInvalidCursor
	}
	cursor.ID = id
	return cursor, nil
}

func normalizeUUID(value string) (string, bool) {
	if len(value) != 36 {
		return "", false
	}
	for index, character := range value {
		switch index {
		case 8, 13, 18, 23:
			if character != '-' {
				return "", false
			}
		default:
			if !('0' <= character && character <= '9') && !('a' <= character && character <= 'f') && !('A' <= character && character <= 'F') {
				return "", false
			}
		}
	}
	return strings.ToLower(value), true
}
