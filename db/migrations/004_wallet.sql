CREATE TABLE app.wallet(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid UNIQUE REFERENCES app.account ON DELETE SET NULL, available bigint NOT NULL DEFAULT 0 CHECK(available>=0), held bigint NOT NULL DEFAULT 0 CHECK(held>=0));
CREATE TABLE app.ledger(wallet_id uuid REFERENCES app.wallet, operation uuid, available_delta bigint NOT NULL, held_delta bigint NOT NULL, reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(wallet_id,operation), CHECK(available_delta<>0 OR held_delta<>0));
CREATE FUNCTION app.post_entry(w uuid, op uuid, a bigint, h bigint, why text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO app.ledger VALUES(w,op,a,h,why,now()) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN
   IF NOT EXISTS(SELECT FROM app.ledger WHERE wallet_id=w AND operation=op AND available_delta=a AND held_delta=h AND reason=why) THEN RAISE EXCEPTION 'conflicting operation'; END IF;
   RETURN false;
 END IF;
 UPDATE app.wallet SET available=available+a, held=held+h WHERE id=w;
 RETURN true;
END $$;
CREATE TABLE app.quote(id uuid PRIMARY KEY, wallet_id uuid NOT NULL REFERENCES app.wallet, kind text NOT NULL, advisor text NOT NULL, amount bigint NOT NULL CHECK(amount>=0), expires_at timestamptz NOT NULL, FOREIGN KEY(kind,advisor) REFERENCES app.offering);
CREATE TABLE app.reservation(quote_id uuid PRIMARY KEY REFERENCES app.quote, reading_id uuid UNIQUE REFERENCES app.reading ON DELETE SET NULL, state text NOT NULL CHECK(state IN ('held','captured','released')));
CREATE TABLE app.free_use(wallet_id uuid REFERENCES app.wallet, quota text, day date, slot integer CHECK(slot>0), PRIMARY KEY(wallet_id,quota,day,slot));
CREATE TABLE app.purchase(store text, transaction_id text, wallet_id uuid NOT NULL REFERENCES app.wallet, operation uuid NOT NULL, PRIMARY KEY(store,transaction_id), UNIQUE(store,transaction_id,wallet_id), UNIQUE(wallet_id,operation), FOREIGN KEY(wallet_id,operation) REFERENCES app.ledger);
CREATE TABLE app.ad_reward(network text, event_id text, wallet_id uuid NOT NULL REFERENCES app.wallet, operation uuid NOT NULL, PRIMARY KEY(network,event_id), UNIQUE(wallet_id,operation), FOREIGN KEY(wallet_id,operation) REFERENCES app.ledger);
CREATE TABLE app.refund(store text, transaction_id text, refund_key text, wallet_id uuid NOT NULL REFERENCES app.wallet, operation uuid NOT NULL, PRIMARY KEY(store,transaction_id,refund_key), FOREIGN KEY(store,transaction_id,wallet_id) REFERENCES app.purchase(store,transaction_id,wallet_id), FOREIGN KEY(wallet_id,operation) REFERENCES app.ledger);
