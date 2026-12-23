-- Made-up content for trying migrations on a database that isn't empty.
-- It fits the tables of the current version. Add to it when a table is added.
UPDATE "topics" SET "name" = 'UI design' WHERE "name" = 'Design';
UPDATE "topics" SET "hidden" = true WHERE "name" = 'Mobile';
INSERT INTO "topics" ("name", "position") VALUES ('Data', 60), ('Bahasa Indonesia', 70);
