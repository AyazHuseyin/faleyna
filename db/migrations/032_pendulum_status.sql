CREATE FUNCTION app.pendulum_free_available(p_actor_key text, at_time timestamptz)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=app,pg_temp AS $$
    SELECT NOT EXISTS (
        SELECT FROM pendulum_draw
        WHERE actor_key = p_actor_key AND day = (at_time AT TIME ZONE 'Europe/Istanbul')::date
          AND draw_count > 0
    )
$$;
REVOKE ALL ON FUNCTION app.pendulum_free_available(text,timestamptz) FROM PUBLIC;
