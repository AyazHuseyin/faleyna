UPDATE app.offering SET amethyst = CASE advisor WHEN 'astro_leyla' THEN 100 WHEN 'yalvac' THEN 120 END
WHERE kind = 'numerology' AND advisor IN ('astro_leyla', 'yalvac');
