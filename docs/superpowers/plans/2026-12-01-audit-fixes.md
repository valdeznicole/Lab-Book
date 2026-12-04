# ComLab audit fixes

**Goal:** Fix the seven findings from the audit, including real database regression tests.

**Approach:** Keep the existing repositories and screens. Add migration 0022 for existing databases, mirror its behavior in the demo backend, and run SQL rules in an isolated PostgreSQL test engine. Do not touch live data.

1. Add failing regression tests for account ownership, maintenance approvals, changed-class check-ins, calendar conflicts, and archival of class changes.
2. Restrict identity edits and bind class permissions to instructor account IDs. Preserve instructors without accounts and link them on admin approval.
3. Use effective class sessions for check-ins and conflict checks. Serialize calendar writes per lab; distinguish individual meetings of the same class.
4. Archive and restore class changes atomically, validating the restored calendar before removing the archive entry.
5. Mirror these rules in demo mode, update calendar permissions and installation instructions, and remove the stray test syntax character.
6. Run regression tests, the full suite, production build, and diff review. Report any deployment step still required.

**Review focus:** Duplicate teacher names must not grant access; cancelled slots remain bookable; adjacent times remain valid; failed restores retain the archive; old archives without class changes still restore.

**Execution:** Implement inline as authorized by the user's request. No new runtime dependency; the PostgreSQL engine is test-only.
