package catalog

import (
	"errors"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"
	"uuid"

	"cloudian/cloudian-scale/internal/httpserver/problem"
	"cloudian/cloudian-scale/internal/model"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type categoryInput struct {
	Name        string `json:"name"`
	Slug        string `json:"slug"`
	Description string `json:"description"`
	IsVisible   *bool  `json:"is_visible"`
}

func RegisterCategoryAdminRoutes(api *gin.RouterGroup, service *Service, session, admin gin.HandlerFunc) {
	group := api.Group("/admin/categories", session, admin)
	group.GET("", func(c *gin.Context) {
		limit, offset := 20, 0
		if raw := c.Query("limit"); raw != "" {
			n, err := strconv.Atoi(raw)
			if err != nil || n < 1 || n > 100 {
				problem.AbortValidation(c, []problem.Violation{{Field: "limit", Reason: "must be between 1 and 100"}})
				return
			}
			limit = n
		}
		if raw := c.Query("offset"); raw != "" {
			n, err := strconv.Atoi(raw)
			if err != nil || n < 0 || n > 100000 {
				problem.AbortValidation(c, []problem.Violation{{Field: "offset", Reason: "must be between 0 and 100000"}})
				return
			}
			offset = n
		}
		var categories []model.Category
		if err := service.database.WithContext(c.Request.Context()).Order("name, id").Limit(limit + 1).Offset(offset).Find(&categories).Error; err != nil {
			problem.AbortInternal(c, err)
			return
		}
		more := len(categories) > limit
		if more {
			categories = categories[:limit]
		}
		c.JSON(http.StatusOK, gin.H{"items": categories, "has_more": more})
	})
	group.POST("", func(c *gin.Context) { saveCategory(c, service.database, false) })
	group.PUT("/:categoryId", func(c *gin.Context) { saveCategory(c, service.database, true) })
}

func saveCategory(c *gin.Context, db *gorm.DB, update bool) {
	var input categoryInput
	if c.ShouldBindJSON(&input) != nil {
		problem.AbortValidation(c, []problem.Violation{{Field: "body", Reason: "malformed JSON"}})
		return
	}
	input.Name = strings.TrimSpace(input.Name)
	input.Slug = strings.TrimSpace(input.Slug)
	if n := utf8.RuneCountInString(input.Name); n < 1 || n > 200 {
		problem.AbortValidation(c, []problem.Violation{{Field: "name", Reason: "must contain 1 to 200 characters"}})
		return
	}
	if n := utf8.RuneCountInString(input.Slug); n < 1 || n > 100 {
		problem.AbortValidation(c, []problem.Violation{{Field: "slug", Reason: "must contain 1 to 100 characters"}})
		return
	}
	if utf8.RuneCountInString(input.Description) > 5000 || input.IsVisible == nil {
		problem.AbortValidation(c, []problem.Violation{{Field: "body", Reason: "description too long or is_visible missing"}})
		return
	}
	category := model.Category{Name: input.Name, Slug: input.Slug, Description: input.Description, IsVisible: input.IsVisible}
	if update {
		id, err := uuid.Parse(c.Param("categoryId"))
		if err != nil {
			problem.AbortValidation(c, []problem.Violation{{Field: "categoryId", Reason: "must be a valid UUID"}})
			return
		}
		result := db.WithContext(c.Request.Context()).Model(&model.Category{}).Where("id = ?", id.String()).Updates(map[string]any{"name": input.Name, "slug": input.Slug, "description": input.Description, "is_visible": *input.IsVisible})
		if result.Error != nil {
			if errors.Is(result.Error, gorm.ErrDuplicatedKey) {
				problem.Abort(c, http.StatusConflict, "CATEGORY_SLUG_EXISTS", "Category slug already exists.")
				return
			}
			problem.AbortInternal(c, result.Error)
			return
		}
		if result.RowsAffected == 0 {
			problem.Abort(c, http.StatusNotFound, problem.CodeNotFound, "Category not found.")
			return
		}
		if err := db.WithContext(c.Request.Context()).First(&category, "id = ?", id.String()).Error; err != nil {
			problem.AbortInternal(c, err)
			return
		}
		c.JSON(http.StatusOK, category)
		return
	}
	if err := db.WithContext(c.Request.Context()).Create(&category).Error; err != nil {
		if errors.Is(err, gorm.ErrDuplicatedKey) {
			problem.Abort(c, http.StatusConflict, "CATEGORY_SLUG_EXISTS", "Category slug already exists.")
			return
		}
		problem.AbortInternal(c, err)
		return
	}
	c.JSON(http.StatusCreated, category)
}
