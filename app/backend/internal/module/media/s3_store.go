package media

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

var ErrStorageUnavailable = errors.New("media object storage is unavailable")

type ObjectStore interface {
	PutObject(ctx context.Context, objectKey, contentType string, data []byte) error
}

// S3Store writes validated media objects to any S3-compatible endpoint (MinIO in lab Compose,
// S3/R2/Blob-S3 in cloud) using AWS Signature Version 4 without external SDK dependencies.
type S3Store struct {
	endpoint   string
	bucket     string
	region     string
	accessKey  string
	secretKey  string
	httpClient *http.Client
	now        func() time.Time
}

type S3Config struct {
	Endpoint      string
	Bucket        string
	Region        string
	AccessKey     string
	SecretKey     string
	PublicBaseURL string
}

func LoadS3ConfigFromEnv() S3Config {
	region := strings.TrimSpace(os.Getenv("MEDIA_S3_REGION"))
	if region == "" {
		region = "us-east-1"
	}
	publicBase := strings.TrimSpace(os.Getenv("MEDIA_PUBLIC_BASE_URL"))
	if publicBase == "" {
		publicBase = "/media"
	}
	return S3Config{
		Endpoint:      strings.TrimRight(strings.TrimSpace(os.Getenv("MEDIA_S3_ENDPOINT")), "/"),
		Bucket:        strings.TrimSpace(os.Getenv("MEDIA_S3_BUCKET")),
		Region:        region,
		AccessKey:     strings.TrimSpace(os.Getenv("MEDIA_S3_ACCESS_KEY")),
		SecretKey:     strings.TrimSpace(os.Getenv("MEDIA_S3_SECRET_KEY")),
		PublicBaseURL: strings.TrimRight(publicBase, "/"),
	}
}

func NewS3Store(cfg S3Config) *S3Store {
	if cfg.Endpoint == "" || cfg.Bucket == "" || cfg.AccessKey == "" || cfg.SecretKey == "" {
		return nil
	}
	return &S3Store{
		endpoint:   cfg.Endpoint,
		bucket:     cfg.Bucket,
		region:     cfg.Region,
		accessKey:  cfg.AccessKey,
		secretKey:  cfg.SecretKey,
		httpClient: &http.Client{Timeout: 10 * time.Second},
		now:        time.Now,
	}
}

func (s *S3Store) PutObject(ctx context.Context, objectKey, contentType string, data []byte) error {
	if s == nil {
		return ErrStorageUnavailable
	}
	canonicalURI := "/" + s.bucket + "/" + strings.TrimLeft(objectKey, "/")
	targetURL := s.endpoint + canonicalURI
	parsed, err := url.Parse(targetURL)
	if err != nil {
		return fmt.Errorf("%w: invalid storage endpoint", ErrStorageUnavailable)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPut, targetURL, bytes.NewReader(data))
	if err != nil {
		return fmt.Errorf("%w: create upload request", ErrStorageUnavailable)
	}

	now := s.now().UTC()
	amzDate := now.Format("20060102T150405Z")
	dateStamp := now.Format("20060102")
	payloadHash := sha256Hex(data)

	req.Header.Set("Host", parsed.Host)
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("X-Amz-Content-Sha256", payloadHash)
	req.Header.Set("X-Amz-Date", amzDate)
	req.Header.Set("Authorization", s.signV4(http.MethodPut, canonicalURI, parsed.Host, contentType, payloadHash, amzDate, dateStamp))

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("%w: upload request failed", ErrStorageUnavailable)
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("%w: storage returned HTTP %d", ErrStorageUnavailable, resp.StatusCode)
	}
	return nil
}

func (s *S3Store) signV4(method, canonicalURI, host, contentType, payloadHash, amzDate, dateStamp string) string {
	canonicalHeaders := fmt.Sprintf("content-type:%s\nhost:%s\nx-amz-content-sha256:%s\nx-amz-date:%s\n",
		contentType, host, payloadHash, amzDate)
	signedHeaders := "content-type;host;x-amz-content-sha256;x-amz-date"
	canonicalRequest := strings.Join([]string{
		method, canonicalURI, "", canonicalHeaders, signedHeaders, payloadHash,
	}, "\n")

	credentialScope := fmt.Sprintf("%s/%s/s3/aws4_request", dateStamp, s.region)
	stringToSign := strings.Join([]string{
		"AWS4-HMAC-SHA256", amzDate, credentialScope, sha256Hex([]byte(canonicalRequest)),
	}, "\n")

	kDate := hmacSHA256([]byte("AWS4"+s.secretKey), dateStamp)
	kRegion := hmacSHA256(kDate, s.region)
	kService := hmacSHA256(kRegion, "s3")
	kSigning := hmacSHA256(kService, "aws4_request")
	signature := hex.EncodeToString(hmacSHA256(kSigning, stringToSign))

	return fmt.Sprintf("AWS4-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s",
		s.accessKey, credentialScope, signedHeaders, signature)
}

func hmacSHA256(key []byte, message string) []byte {
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte(message))
	return mac.Sum(nil)
}

func sha256Hex(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}
