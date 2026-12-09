-- Tags were removed from the portal (unused). Drop the join tables first, then Tag itself.
DROP TABLE IF EXISTS "_CustomerToTag";
DROP TABLE IF EXISTS "_JobToTag";
DROP TABLE IF EXISTS "_ServiceToTag";
DROP TABLE IF EXISTS "Tag";
