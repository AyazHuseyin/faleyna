CREATE TABLE app.account(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL CHECK (email = lower(trim(email)) AND email <> ''), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(email));
CREATE TABLE app.identity(provider text NOT NULL, subject text NOT NULL, account_id uuid NOT NULL REFERENCES app.account ON DELETE CASCADE, PRIMARY KEY(provider,subject), UNIQUE(account_id,provider));
CREATE TABLE app.session(token_hash bytea PRIMARY KEY, account_id uuid NOT NULL REFERENCES app.account ON DELETE CASCADE, expires_at timestamptz NOT NULL, revoked_at timestamptz);
CREATE TABLE app.device(id uuid PRIMARY KEY, account_id uuid NOT NULL REFERENCES app.account ON DELETE CASCADE, platform text NOT NULL CHECK(platform IN ('android','ios')), push_token text UNIQUE);
CREATE TABLE app.policy(code text, version integer CHECK(version>0), PRIMARY KEY(code,version));
CREATE TABLE app.consent(account_id uuid REFERENCES app.account ON DELETE CASCADE, code text, version integer, granted_at timestamptz NOT NULL DEFAULT now(), withdrawn_at timestamptz, PRIMARY KEY(account_id,code,version), FOREIGN KEY(code,version) REFERENCES app.policy);
