-- Restoring a backup runs with no schema to look names up in, so the trigger that keeps cover pictures did not find
-- "courses" there and the restore stopped. The function now says where to look.
-- safe because: the function does the same as before for both versions of the site
ALTER FUNCTION keep_cover_pictures() SET search_path = public;
