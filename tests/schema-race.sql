-- Her istemci aynı krediyi yeniden bildirir ve sonra kendi rezervini alır.
SELECT app.post_entry(id,'00000000-0000-0000-0000-000000000001',10,0,'shared-credit') FROM app.wallet;
SELECT app.post_entry(id,gen_random_uuid(),-1,1,'test-hold') FROM app.wallet;
