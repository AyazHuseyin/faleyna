BEGIN;
DO $$
DECLARE actor uuid; test_wallet uuid; free_id uuid = gen_random_uuid(); paid_id uuid = gen_random_uuid(); result record;
BEGIN
    INSERT INTO app.account(email) VALUES('pendulum-test@example.invalid') RETURNING id INTO actor;
    INSERT INTO app.wallet(owner_id, available) VALUES(actor, 20) RETURNING id INTO test_wallet;
    IF NOT app.pendulum_free_available('test-actor', now()) THEN RAISE EXCEPTION 'new actor quota'; END IF;
    SELECT * INTO result FROM app.settle_pendulum('test-actor', actor, free_id, false);
    IF result.status <> 'ok' THEN RAISE EXCEPTION 'first free request failed'; END IF;
    IF app.pendulum_free_available('test-actor', now()) THEN RAISE EXCEPTION 'used quota'; END IF;
    IF NOT app.pendulum_free_available('test-actor', now() + interval '24 hours') THEN RAISE EXCEPTION 'new day quota'; END IF;
    SELECT * INTO result FROM app.settle_pendulum('test-actor', actor, free_id, false);
    IF result.status <> 'ok' THEN RAISE EXCEPTION 'free retry failed'; END IF;
    SELECT * INTO result FROM app.settle_pendulum('test-actor', actor, gen_random_uuid(), false);
    IF result.status <> 'payment_required' THEN RAISE EXCEPTION 'daily limit failed'; END IF;
    SELECT * INTO result FROM app.settle_pendulum('test-actor', actor, paid_id, true);
    IF result.status <> 'ok' OR result.available <> 15 THEN RAISE EXCEPTION 'paid request failed'; END IF;
    SELECT * INTO result FROM app.settle_pendulum('test-actor', actor, paid_id, true);
    IF result.status <> 'ok' OR result.available <> 15 THEN RAISE EXCEPTION 'paid retry charged twice'; END IF;
    IF (SELECT count(*) FROM app.ledger WHERE app.ledger.wallet_id=test_wallet AND reason='pendulum') <> 1 THEN
        RAISE EXCEPTION 'ledger mismatch';
    END IF;
    SELECT * INTO result FROM app.settle_pendulum('test-no-user', NULL, gen_random_uuid(), true);
    IF result.status <> 'unauthorized' THEN RAISE EXCEPTION 'unauthorized charge'; END IF;
END $$;
ROLLBACK;
