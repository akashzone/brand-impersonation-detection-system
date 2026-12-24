# API documentation

All addresses start with `/api`. Requests and responses are JSON unless noted. Errors look like this:

```json
{ "error": { "code": "INVALID_INPUT", "message": "message: must not be empty" } }
```

| Code | Status | Meaning |
|---|---|---|
| `INVALID_INPUT` | 400 | A field is missing or wrong |
| `REPORT_NOT_FOUND` | 404 | Unknown, expired or unfinished report |
| `INVALID_UPLOAD` | 400 | No image, or more than one |
| `FILE_TOO_LARGE` | 413 | The screenshot is above 5 MB |
| `UNSUPPORTED_IMAGE` | 415 | Not a PNG, JPEG or WebP |
| `PAYLOAD_TOO_LARGE` | 413 | The request is too big |
| `TOO_MANY_REQUESTS` | 429 | Wait and try again |
| `QUEUE_UNAVAILABLE` | 503 | The analysis can't start now |
| `INTERNAL_ERROR` | 500 | Something unexpected failed |

## Health

`GET /api/health` returns 200 if PostgreSQL and Redis work, otherwise 503.

## Analysis

| Request | Does |
|---|---|
| `POST /api/analysis` | Submits `{ "message": "...", "senderEmail": "optional" }` and returns 202 with an `id`. At most 20,000 characters. |
| `POST /api/analysis/screenshot` | Submits a form with an image in `screenshot` and optionally `senderEmail`. PNG, JPEG or WebP, at most 5 MB. |
| `GET /api/analysis/:id` | Returns `status` (`QUEUED`, `PROCESSING`, `COMPLETED`, `FAILED`) and `stage` (`EXTRACTING`, `CHECKING`, `SCORING`) |
| `GET /api/reports/:id` | Returns the finished report |

One visitor can submit 20 messages an hour.
