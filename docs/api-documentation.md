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
| `GET /api/reports/:id/screenshots/:screenshotId` | Returns the picture of an opened page as JPEG |
| `GET /api/reports/:id/pdf` | Returns the report as a PDF |
| `DELETE /api/reports/:id` | Deletes the report now |
| `POST /api/reports/:id/share-links` | Takes `{ "days": 1 }` (1 to 7) and returns a `token` that is shown only once |
| `DELETE /api/reports/:id/share-links` | Ends all share links of the report |

One visitor can submit 20 messages an hour.

## Shared reports

The token goes in the request body, so that it never appears in a log.

| Request | Does |
|---|---|
| `POST /api/shared` | Takes `{ token }` and returns the report without its ID |
| `POST /api/shared/screenshot` | Takes `{ token, screenshotId }` and returns the picture |
| `POST /api/shared/pdf` | Takes `{ token }` and returns the PDF |

## Community

| Request | Does |
|---|---|
| `POST /api/community/reports` | Reports `{ type, value, category, description, evidence }`. A moderator looks at it before it has any effect. |
| `POST /api/community/search` | Returns published records about exactly this `{ type, value }` |
| `POST /api/community/corrections` | Asks to correct a published record: `{ type, value, explanation, contact? }` |

`type` is `DOMAIN`, `EMAIL`, `HANDLE` or `NAME`. `category` is `FITNESS`, `SKINCARE`, `FOOD`, `APPAREL` or `ALL`.

## Moderation

These need a signed-in moderator. Create one with `npm run moderator:create -- <username>`.

| Request | Does |
|---|---|
| `POST /api/moderation/sign-in` | Takes `{ username, password }` and sets a cookie |
| `POST /api/moderation/sign-out` | Ends the session |
| `GET /api/moderation/me` | Returns who is signed in |
| `GET /api/moderation/reports?status=&page=` | Lists reports, oldest first |
| `GET /api/moderation/reports/:id` | Shows a report, its decision log and other reports about the same entity |
| `POST /api/moderation/reports/:id/decisions` | Takes `{ decision, note }`; `PUBLISH` also needs `publicSummary` and `isIndependent` |
| `GET /api/moderation/corrections` | Lists open correction requests |
| `POST /api/moderation/corrections/:id/resolve` | Takes `{ resolution }` |

| Decision | From | To |
|---|---|---|
| `START_REVIEW` | Submitted | Under review |
| `PUBLISH` | Under review | Published |
| `REJECT` | Submitted, under review | Rejected |
| `TAKE_DOWN` | Published | Rejected |
| `REOPEN` | Rejected | Under review |
