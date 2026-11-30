# Community hardening

Deployment order:

1. Apply `community-hardening.sql` to the existing EQUAL SURVIVAL database.
2. Deploy the matching JavaScript and admin page to GitHub Pages.
3. Apply `private-gallery.sql` to disable public Storage URLs.

These upgrades were applied through the Supabase migration API. Do not rerun
the first file on an already upgraded project. It expects the existing
Build Points and build-submission schema.

The gallery downloads images through Storage authorization instead of creating
public or signed URLs. Visible gallery posts and published announcement covers
remain readable by guests. Hidden posts are readable by their owner and admins.
Copies downloaded before an image was hidden cannot be withdrawn from a device.

Player limits are enforced in Postgres:

- Five new submissions per rolling 24 hours, at most ten ungraded submissions.
- Thirty seconds between new submissions or immediate revisions.
- Ten gallery uploads and twenty submission-image uploads per rolling 24 hours.
- At most ten unreferenced submission images at once. The submission form removes
  the current user's unreferenced images older than 24 hours before uploading.
  No server-side scheduled deletion job is installed.

Admins can edit event titles, rules and times, or cancel an event with a reason.
Category stays fixed. Cancellation preserves existing submissions and points.
The append-only event history records the actor, reason and before/after state.
Concurrent event edits are rejected if the stored version has changed.

Notification read state is stored per account and exact notification version;
clients refresh when opened, refocused, and every minute while visible.

Validation: 28 database workflow/security checks against a local Postgres engine
loaded from the project's schema, nine DOM event-management checks, JavaScript
syntax checks, and post-deployment checks against the real project.

Leaked-password protection is a Supabase Auth project setting and is not changed
by these SQL files. It requires a supported plan and Dashboard access.
