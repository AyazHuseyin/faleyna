CREATE OR REPLACE FUNCTION app.register_email(mail text, pw_hash text, name text, policies text[], code_h bytea, code_ttl interval)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE norm text=lower(trim(mail)); aid uuid; wid uuid; p text;
BEGIN
 IF norm IS NULL OR norm='' OR position('@' IN norm)<2 THEN RAISE EXCEPTION 'invalid_email' USING ERRCODE='P1002'; END IF;
 IF EXISTS(SELECT FROM account WHERE email=norm) THEN RAISE EXCEPTION 'email_exists' USING ERRCODE='P1001'; END IF;
 IF NOT ('age_18'=ANY(policies) AND 'terms'=ANY(policies) AND 'privacy'=ANY(policies)) THEN
    RAISE EXCEPTION 'policy_required' USING ERRCODE='P1002';
 END IF;
 INSERT INTO account(email,password_hash,display_name) VALUES(norm,pw_hash,nullif(trim(coalesce(name,'')),'')) RETURNING id INTO aid;
 INSERT INTO wallet(owner_id) VALUES(aid) RETURNING id INTO wid;
 PERFORM post_entry(wid, gen_random_uuid(), 50, 0, 'welcome_bonus');
 FOREACH p IN ARRAY policies LOOP
    INSERT INTO consent(account_id,code,version) SELECT aid,code,version FROM policy WHERE code=p ORDER BY version DESC LIMIT 1 ON CONFLICT DO NOTHING;
 END LOOP;
 INSERT INTO auth_code(account_id,purpose,code_hash,expires_at) VALUES(aid,'verify_email',code_h,now()+code_ttl);
 RETURN aid;
END $$;

CREATE OR REPLACE FUNCTION app.oauth_login(prov text, sub text, mail text, name text, policies text[])
RETURNS TABLE(account_id uuid, is_new boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE aid uuid; wid uuid; norm text=lower(trim(mail)); created boolean=false; p text;
BEGIN
 IF prov NOT IN ('google','apple') OR nullif(trim(sub),'') IS NULL THEN RAISE EXCEPTION 'invalid_provider' USING ERRCODE='P1002'; END IF;
 SELECT i.account_id INTO aid FROM identity i WHERE i.provider=prov AND i.subject=sub;
 IF NOT FOUND THEN
    IF norm IS NULL OR norm='' OR position('@' IN norm)<2 THEN RAISE EXCEPTION 'invalid_email' USING ERRCODE='P1002'; END IF;
    SELECT id INTO aid FROM account WHERE email=norm;
    IF NOT FOUND THEN
       IF NOT ('age_18'=ANY(policies) AND 'terms'=ANY(policies) AND 'privacy'=ANY(policies)) THEN
          RAISE EXCEPTION 'policy_required' USING ERRCODE='P1002';
       END IF;
       INSERT INTO account(email,display_name,email_verified_at) VALUES(norm,nullif(trim(coalesce(name,'')),''),now()) RETURNING id INTO aid;
       INSERT INTO wallet(owner_id) VALUES(aid) RETURNING id INTO wid;
       PERFORM post_entry(wid, gen_random_uuid(), 50, 0, 'welcome_bonus');
       FOREACH p IN ARRAY policies LOOP
          INSERT INTO consent(account_id,code,version) SELECT aid,code,version FROM policy WHERE code=p ORDER BY version DESC LIMIT 1 ON CONFLICT DO NOTHING;
       END LOOP;
       created:=true;
    ELSE
       UPDATE account SET email_verified_at=coalesce(email_verified_at,now()), updated_at=now() WHERE id=aid;
    END IF;
    INSERT INTO identity(provider,subject,account_id) VALUES(prov,sub,aid) ON CONFLICT DO NOTHING;
 END IF;
 RETURN QUERY SELECT aid,created;
END $$;

DO $$
DECLARE r record;
BEGIN
    FOR r IN
        SELECT w.id
        FROM app.wallet w
        JOIN app.account a ON a.id = w.owner_id
        WHERE NOT EXISTS (
            SELECT 1 FROM app.ledger l
            WHERE l.wallet_id = w.id AND l.reason = 'welcome_bonus'
        )
    LOOP
        PERFORM app.post_entry(r.id, gen_random_uuid(), 50, 0, 'welcome_bonus');
    END LOOP;
END $$;
