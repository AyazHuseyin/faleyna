ALTER TABLE app.account ADD COLUMN password_hash text, ADD COLUMN display_name text, ADD COLUMN email_verified_at timestamptz, ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
INSERT INTO app.policy(code,version) VALUES ('age_18',1),('terms',1),('privacy',1) ON CONFLICT DO NOTHING;

CREATE TABLE app.auth_code(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid NOT NULL REFERENCES app.account ON DELETE CASCADE,
    purpose text NOT NULL CHECK(purpose IN ('verify_email','password_reset')),
    code_hash bytea NOT NULL,
    expires_at timestamptz NOT NULL,
    used_at timestamptz,
    attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0)
);
CREATE INDEX auth_code_active ON app.auth_code(account_id,purpose,expires_at DESC) WHERE used_at IS NULL;

CREATE TABLE app.refresh_token(
    token_hash bytea PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES app.account ON DELETE CASCADE,
    session_hash bytea NOT NULL REFERENCES app.session(token_hash) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz
);

CREATE TABLE app.support_ticket(
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid REFERENCES app.account ON DELETE SET NULL,
    subject text NOT NULL CHECK(length(trim(subject)) BETWEEN 2 AND 200),
    message text NOT NULL CHECK(length(trim(message)) BETWEEN 5 AND 4000),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION app.register_email(mail text, pw_hash text, name text, policies text[], code_h bytea, code_ttl interval)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE norm text=lower(trim(mail)); aid uuid; p text;
BEGIN
 IF norm IS NULL OR norm='' OR position('@' IN norm)<2 THEN RAISE EXCEPTION 'invalid_email' USING ERRCODE='P1002'; END IF;
 IF EXISTS(SELECT FROM account WHERE email=norm) THEN RAISE EXCEPTION 'email_exists' USING ERRCODE='P1001'; END IF;
 IF NOT ('age_18'=ANY(policies) AND 'terms'=ANY(policies) AND 'privacy'=ANY(policies)) THEN
    RAISE EXCEPTION 'policy_required' USING ERRCODE='P1002';
 END IF;
 INSERT INTO account(email,password_hash,display_name) VALUES(norm,pw_hash,nullif(trim(coalesce(name,'')),'')) RETURNING id INTO aid;
 INSERT INTO wallet(owner_id) VALUES(aid);
 FOREACH p IN ARRAY policies LOOP
    INSERT INTO consent(account_id,code,version) SELECT aid,code,version FROM policy WHERE code=p ORDER BY version DESC LIMIT 1 ON CONFLICT DO NOTHING;
 END LOOP;
 INSERT INTO auth_code(account_id,purpose,code_hash,expires_at) VALUES(aid,'verify_email',code_h,now()+code_ttl);
 RETURN aid;
END $$;

CREATE FUNCTION app.login_email(mail text)
RETURNS TABLE(account_id uuid, password_hash text, email_verified_at timestamptz, display_name text)
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
 SELECT id,password_hash,email_verified_at,display_name FROM account WHERE email=lower(trim(mail))
$$;

CREATE FUNCTION app.oauth_login(prov text, sub text, mail text, name text, policies text[])
RETURNS TABLE(account_id uuid, is_new boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE aid uuid; norm text=lower(trim(mail)); created boolean=false; p text;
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
       INSERT INTO wallet(owner_id) VALUES(aid);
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

CREATE FUNCTION app.create_session(actor uuid, sess_h bytea, ref_h bytea, sess_ttl interval, ref_ttl interval)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
 INSERT INTO session(token_hash,account_id,expires_at) VALUES(sess_h,actor,now()+sess_ttl);
 INSERT INTO refresh_token(token_hash,account_id,session_hash,expires_at) VALUES(ref_h,actor,sess_h,now()+ref_ttl);
END $$;

CREATE FUNCTION app.refresh_session(old_ref_h bytea, new_sess_h bytea, new_ref_h bytea, sess_ttl interval, ref_ttl interval)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE r app.refresh_token;
BEGIN
 SELECT * INTO r FROM refresh_token WHERE token_hash=old_ref_h FOR UPDATE;
 IF NOT FOUND OR r.revoked_at IS NOT NULL OR r.expires_at<=now() THEN
    IF FOUND AND r.revoked_at IS NOT NULL THEN
       UPDATE session SET revoked_at=coalesce(revoked_at,now()) WHERE account_id=r.account_id;
       UPDATE refresh_token SET revoked_at=coalesce(revoked_at,now()) WHERE account_id=r.account_id;
    END IF;
    RETURN NULL;
 END IF;
 UPDATE refresh_token SET revoked_at=now() WHERE token_hash=old_ref_h;
 UPDATE session SET revoked_at=coalesce(revoked_at,now()) WHERE token_hash=r.session_hash;
 INSERT INTO session(token_hash,account_id,expires_at) VALUES(new_sess_h,r.account_id,now()+sess_ttl);
 INSERT INTO refresh_token(token_hash,account_id,session_hash,expires_at) VALUES(new_ref_h,r.account_id,new_sess_h,now()+ref_ttl);
 RETURN r.account_id;
END $$;

CREATE FUNCTION app.revoke_session(sess_h bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
 UPDATE session SET revoked_at=now() WHERE token_hash=sess_h AND revoked_at IS NULL;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE refresh_token SET revoked_at=coalesce(revoked_at,now()) WHERE session_hash=sess_h;
 RETURN true;
END $$;

CREATE FUNCTION app.create_auth_code(mail text, purp text, code_h bytea, ttl interval)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE aid uuid;
BEGIN
 SELECT id INTO aid FROM account WHERE email=lower(trim(mail));
 IF NOT FOUND THEN RETURN NULL; END IF;
 UPDATE auth_code SET used_at=now() WHERE account_id=aid AND purpose=purp AND used_at IS NULL;
 INSERT INTO auth_code(account_id,purpose,code_hash,expires_at) VALUES(aid,purp,code_h,now()+ttl);
 RETURN aid;
END $$;

CREATE FUNCTION app.consume_auth_code(mail text, purp text, code_h bytea, new_pw text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE aid uuid; c app.auth_code;
BEGIN
 SELECT id INTO aid FROM account WHERE email=lower(trim(mail));
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT * INTO c FROM auth_code WHERE account_id=aid AND purpose=purp AND used_at IS NULL ORDER BY expires_at DESC LIMIT 1 FOR UPDATE;
 IF NOT FOUND OR c.expires_at<=now() OR c.attempts>=5 THEN RETURN false; END IF;
 IF c.code_hash<>code_h THEN
    UPDATE auth_code SET attempts=attempts+1 WHERE id=c.id;
    RETURN false;
 END IF;
 UPDATE auth_code SET used_at=now() WHERE id=c.id;
 IF purp='verify_email' THEN
    UPDATE account SET email_verified_at=coalesce(email_verified_at,now()), updated_at=now() WHERE id=aid;
 ELSE
    UPDATE account SET password_hash=new_pw, updated_at=now() WHERE id=aid;
    UPDATE session SET revoked_at=coalesce(revoked_at,now()) WHERE account_id=aid;
    UPDATE refresh_token SET revoked_at=coalesce(revoked_at,now()) WHERE account_id=aid;
 END IF;
 RETURN true;
END $$;

CREATE FUNCTION app.get_profile(actor uuid)
RETURNS TABLE(email text, display_name text, email_verified boolean, available bigint, held bigint, consents text[])
LANGUAGE sql SECURITY DEFINER SET search_path=app,pg_temp AS $$
 SELECT a.email,a.display_name,(a.email_verified_at IS NOT NULL),coalesce(w.available,0),coalesce(w.held,0),
 ARRAY(SELECT c.code FROM consent c WHERE c.account_id=a.id AND c.withdrawn_at IS NULL ORDER BY c.code)
 FROM account a LEFT JOIN wallet w ON w.owner_id=a.id WHERE a.id=actor
$$;

CREATE FUNCTION app.update_profile(actor uuid, name text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
 UPDATE account SET display_name=nullif(trim(coalesce(name,'')),''), updated_at=now() WHERE id=actor;
 RETURN FOUND;
END $$;

CREATE FUNCTION app.set_consent(actor uuid, p_code text, p_ver integer, granted boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM policy WHERE code=p_code AND version=p_ver) THEN RETURN false; END IF;
 IF granted THEN
    INSERT INTO consent(account_id,code,version,granted_at,withdrawn_at) VALUES(actor,p_code,p_ver,now(),NULL)
    ON CONFLICT(account_id,code,version) DO UPDATE SET granted_at=now(), withdrawn_at=NULL;
 ELSE
    UPDATE consent SET withdrawn_at=now() WHERE account_id=actor AND code=p_code AND version=p_ver;
 END IF;
 RETURN true;
END $$;

CREATE FUNCTION app.create_support_ticket(actor uuid, subj text, msg text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
DECLARE tid uuid;
BEGIN
 IF length(trim(coalesce(subj,''))) NOT BETWEEN 2 AND 200 OR length(trim(coalesce(msg,''))) NOT BETWEEN 5 AND 4000 THEN
    RAISE EXCEPTION 'invalid_input' USING ERRCODE='P1002';
 END IF;
 INSERT INTO support_ticket(account_id,subject,message) VALUES(actor,trim(subj),trim(msg)) RETURNING id INTO tid;
 RETURN tid;
END $$;

CREATE FUNCTION app.delete_account(actor uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=app,pg_temp AS $$
BEGIN
 DELETE FROM account WHERE id=actor;
 RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION
    app.register_email(text,text,text,text[],bytea,interval),
    app.login_email(text),
    app.oauth_login(text,text,text,text,text[]),
    app.create_session(uuid,bytea,bytea,interval,interval),
    app.refresh_session(bytea,bytea,bytea,interval,interval),
    app.revoke_session(bytea),
    app.create_auth_code(text,text,bytea,interval),
    app.consume_auth_code(text,text,bytea,text),
    app.get_profile(uuid),
    app.update_profile(uuid,text),
    app.set_consent(uuid,text,integer,boolean),
    app.create_support_ticket(uuid,text,text),
    app.delete_account(uuid)
FROM PUBLIC;
