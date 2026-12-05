BEGIN;
UPDATE app.kind SET enabled=true,min_client=1 WHERE code='dream';
INSERT INTO app.advisor(code,display_name) VALUES('mobile-acceptance','Deneme yorumcusu');
INSERT INTO app.offering(kind,advisor,amethyst,enabled) VALUES('dream','mobile-acceptance',5,true);
COMMIT;
