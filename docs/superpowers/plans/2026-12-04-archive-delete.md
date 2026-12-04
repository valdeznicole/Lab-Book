# Archive permanent deletion

Add the missing Accounts delete action and verify individual, selected and delete-all actions across the six existing Archive tabs. Reuse confirmations and repositories. Archive is admin-only.

1. Test database permission, archived-only/self guards, atomic batch validation, auth/profile deletion, existing FK cascades and retained student records/classes.
2. Add `deleteArchivedAccounts(ids)` to Api, archive repository and live/demo implementations. Add migration 0023 with an admin-only, fixed-search-path RPC. Lock targets before validating and deleting; no client service key.
3. Enable existing destructive actions on Accounts and explain cascading data loss. Keep tabs/selection stable while mutations run and reload affected counts. Test all tabs, cancellation, selected/all IDs and error handling.
4. Run all tests/build, review, commit/push and verify deployment. Apply the database migration only through authenticated project access; otherwise deliver the exact SQL for the owner to run. Do not delete any real records as a test.

Account deletion leaves independent student records and class schedules intact. Related messages, bookings, personal events, reports and check-ins cascade with the account. Android bundled assets require a new APK for these changes.

Verified: 211 tests passed with two workers, TypeScript/Vite build passed, review completed. A same-name teacher ownership regression was reproduced and fixed in migration 0023; retained classes stay unassigned after account deletion. The transaction-wrapped migration also passed 27 database tests. A past class-change author cleanup failure was also reproduced and fixed while preserving the original author name. The full default parallel run timed out once in App.test.tsx; that file passed alone and the full suite passed with two workers.

Live setup remains pending: the database returns PGRST202 for the new RPC and the available Supabase dashboard is signed out. The owner must run `0023_delete_archived_accounts.sql` once. An identical copy is in Downloads as `ComLab-Archive-Permanent-Delete.sql`. Applying it creates/replaces functions only; it deletes no records.
