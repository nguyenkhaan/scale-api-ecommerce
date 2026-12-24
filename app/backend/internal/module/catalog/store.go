package catalog

import (
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"

	"cloudian/cloudian-scale/internal/httpserver/problem"
	"github.com/gin-gonic/gin"
)

type storeSettings struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	LogoURL     string `json:"logo_url" gorm:"column:logo_url"`
	Contact     string `json:"contact"`
	Timezone    string `json:"timezone"`
}

func RegisterStoreRoutes(api *gin.RouterGroup, service *Service, session, admin gin.HandlerFunc) {
	api.GET("/store", func(c *gin.Context) {
		var settings storeSettings
		result := service.database.WithContext(c.Request.Context()).Table("store_settings").Where("singleton = true").Limit(1).Find(&settings)
		if result.Error != nil {
			problem.AbortInternal(c, result.Error)
			return
		}
		if result.RowsAffected == 0 {
			problem.Abort(c, http.StatusNotFound, problem.CodeNotFound, "Store settings have not been configured.")
			return
		}
		c.JSON(http.StatusOK, settings)
	})
	api.PUT("/admin/store", session, admin, func(c *gin.Context) {
		var settings storeSettings
		if c.ShouldBindJSON(&settings) != nil {
			problem.AbortValidation(c, []problem.Violation{{Field: "body", Reason: "malformed JSON"}})
			return
		}
		settings.Name = strings.TrimSpace(settings.Name)
		settings.LogoURL = strings.TrimSpace(settings.LogoURL)
		settings.Timezone = strings.TrimSpace(settings.Timezone)
		if n := utf8.RuneCountInString(settings.Name); n < 1 || n > 200 {
			problem.AbortValidation(c, []problem.Violation{{Field: "name", Reason: "must contain 1 to 200 characters"}})
			return
		}
		if utf8.RuneCountInString(settings.Description) > 5000 || utf8.RuneCountInString(settings.Contact) > 2000 {
			problem.AbortValidation(c, []problem.Violation{{Field: "body", Reason: "description or contact exceeds the maximum length"}})
			return
		}
		if _, err := time.LoadLocation(settings.Timezone); err != nil || len(settings.Timezone) > 100 {
			problem.AbortValidation(c, []problem.Violation{{Field: "timezone", Reason: "must be a valid IANA time zone"}})
			return
		}
		if settings.LogoURL != "" {
			parsed, err := url.ParseRequestURI(settings.LogoURL)
			httpURL := err == nil && (parsed.Scheme == "http" || parsed.Scheme == "https") && parsed.Host != ""
			rootRelative := err == nil && parsed.Scheme == "" && strings.HasPrefix(settings.LogoURL, "/") && !strings.HasPrefix(settings.LogoURL, "//") && parsed.Host == ""
			if (!httpURL && !rootRelative) || len(settings.LogoURL) > 2048 {
				problem.AbortValidation(c, []problem.Violation{{Field: "logo_url", Reason: "must be an HTTP/HTTPS URL or a root-relative path"}})
				return
			}
		}
		err := service.database.WithContext(c.Request.Context()).Exec(`INSERT INTO store_settings (singleton,name,description,logo_url,contact,timezone) VALUES (true,?,?,?,?,?) ON CONFLICT (singleton) DO UPDATE SET name=EXCLUDED.name,description=EXCLUDED.description,logo_url=EXCLUDED.logo_url,contact=EXCLUDED.contact,timezone=EXCLUDED.timezone,updated_at=now()`, settings.Name, settings.Description, settings.LogoURL, settings.Contact, settings.Timezone).Error
		if err != nil {
			problem.AbortInternal(c, err)
			return
		}
		c.JSON(http.StatusOK, settings)
	})
}
