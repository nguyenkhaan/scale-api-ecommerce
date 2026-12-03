package notification

import (
	"context"
	"errors"
	"fmt"
	"time"

	"gorm.io/gorm"
)

const (
	DefaultPageLimit = 20
	MaxPageLimit     = 100
)

var (
	ErrInvalidLimit = errors.New("invalid notification page limit")
	ErrNotFound     = errors.New("notification not found")
)

type Service struct {
	database *gorm.DB
}

func NewService(database *gorm.DB) (*Service, error) {
	if database == nil {
		return nil, errors.New("notification service requires a database")
	}
	return &Service{database: database}, nil
}

type ListQuery struct {
	Cursor string
	Limit  int
}

type Notification struct {
	ID         string     `json:"id"`
	OrderID    string     `json:"order_id"`
	Type       string     `json:"type"`
	Body       string     `json:"body"`
	OccurredAt time.Time  `json:"occurred_at"`
	CreatedAt  time.Time  `json:"created_at"`
	ReadAt     *time.Time `json:"read_at"`
}

type NotificationPage struct {
	Items      []Notification `json:"items"`
	NextCursor *string        `json:"next_cursor"`
}

func (service *Service) List(ctx context.Context, userID string, query ListQuery) (NotificationPage, error) {
	if query.Limit < 1 || query.Limit > MaxPageLimit {
		return NotificationPage{}, ErrInvalidLimit
	}
	sqlQuery := `SELECT id::text, order_id::text, type, body, occurred_at, created_at, read_at
		FROM notifications WHERE user_id = ?`
	arguments := []any{userID}
	if query.Cursor != "" {
		cursor, err := decodeCursor(query.Cursor)
		if err != nil {
			return NotificationPage{}, err
		}
		sqlQuery += ` AND (occurred_at, id) < (?, ?)`
		arguments = append(arguments, cursor.OccurredAt, cursor.ID)
	}
	sqlQuery += ` ORDER BY occurred_at DESC, id DESC LIMIT ?`
	arguments = append(arguments, query.Limit+1)

	var items []Notification
	if err := service.database.WithContext(ctx).Raw(sqlQuery, arguments...).Scan(&items).Error; err != nil {
		return NotificationPage{}, fmt.Errorf("list notifications: %w", err)
	}
	page := NotificationPage{Items: []Notification{}}
	if len(items) > query.Limit {
		items = items[:query.Limit]
		last := items[len(items)-1]
		cursor, err := encodeCursor(notificationCursor{OccurredAt: last.OccurredAt, ID: last.ID})
		if err != nil {
			return NotificationPage{}, fmt.Errorf("encode notification cursor: %w", err)
		}
		page.NextCursor = &cursor
	}
	if items != nil {
		page.Items = items
	}
	return page, nil
}

func (service *Service) MarkRead(ctx context.Context, userID, rawID string) error {
	notificationID, ok := normalizeUUID(rawID)
	if !ok {
		return ErrNotFound
	}
	result := service.database.WithContext(ctx).Exec(`
		UPDATE notifications
		SET read_at = COALESCE(read_at, clock_timestamp())
		WHERE id = ? AND user_id = ?`, notificationID, userID)
	if result.Error != nil {
		return fmt.Errorf("mark notification read: %w", result.Error)
	}
	if result.RowsAffected != 1 {
		return ErrNotFound
	}
	return nil
}
